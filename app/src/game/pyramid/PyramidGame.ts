import type { CardData, Modal, Settings, SolitairePile, SolitaireSpot } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame, clock } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { DEFAULT_PYRAMID_CONFIG, type PyramidConfig } from './config';
import { PYRAMID_TABLE, PyramidFactory, type PyramidComponents } from './PyramidFactory';
import type { PyramidLogic } from './PyramidLogic';
import { PLACES, ROWS, SUM, canDraw, freeCard, isFree, left, rankName, rowOf, type PCard, type Spot, type Table } from './rules';
import type { PyramidContext, PyramidEmitted, PyramidPhase } from './types';

export interface PyramidCommands {
    restart: void;
}

export interface PyramidOutput {
    phase: PyramidPhase;
    drawn: void;
    chosen: void;
    removed: void;
    refused: void;
    won: void;
    stuck: void;
}

type Emitted<T extends PyramidEmitted['type']> = Extract<PyramidEmitted, { type: T }>;

const { width: W, cardWidth: CW, gap: GAP } = PYRAMID_TABLE;
const CH = Math.round(CW * 1.4);
/** Each row lies this much lower than the one above it; the stock row under the pyramid, px. */
const ROW_STEP = Math.round(CH * 0.5);
const STOCK_Y = (ROWS - 1) * ROW_STEP + CH + 22;
/** Places across the bottom row (the stock, the waste and the taken cards stand on them). */
const SLOT_X = (i: number) => (W - (ROWS * CW + (ROWS - 1) * GAP)) / 2 + i * (CW + GAP);
const HINT_TEXT_MS = 2600;
/** The levels: how many times the waste may go back into the stock. */
const PASSES: Record<string, number> = { easy: 99, medium: 2, hard: 0 };

const bestKey = (passes: number) => `pyramid.best.${passes}`;

function readBest(passes: number): number {
    try {
        return Number(globalThis.localStorage?.getItem(bestKey(passes))) || 0;
    } catch {
        return 0;
    }
}

function writeBest(passes: number, ms: number): void {
    try {
        globalThis.localStorage?.setItem(bestKey(passes), String(ms));
    } catch {
        // no storage: it lasts this visit
    }
}

const newSeed = () => Math.floor(Math.random() * 2 ** 31);

/** Top-left corner of pyramid place n. */
function placeXY(n: number): { x: number; y: number } {
    const { row, col } = rowOf(n);
    const width = (row + 1) * CW + row * GAP;
    return { x: (W - width) / 2 + col * (CW + GAP), y: row * ROW_STEP };
}

/**
 * „Пирамида“ (pyramid patience): take the 28 cards of the pyramid away in pairs that make 13 (a king alone).
 * Only free cards count (no card of the row below on them) and the top of the waste; the stock turns one card at a
 * time and goes round as often as the level allows. Tap two cards (the first keeps a ring) or drag one onto the
 * other; a king goes with one tap. ↶ ВЪРНИ undoes, ПОДСКАЗКА shows a pair, ОБЪРНИ (or a tap on the stock) turns a card.
 */
export class PyramidGame extends PuzzleGame<PyramidConfig, PyramidCommands, PyramidOutput> {
    private readonly factory: PyramidFactory;
    private logic!: PyramidLogic;
    private shownDeal = 0;
    private hintText = '';
    private hintUntil = 0;
    /** The first card of a pair, chosen by a tap. */
    private chosen: Spot | null = null;

    constructor(settings: Settings<PyramidConfig> | undefined, host: GameHost) {
        super('Pyramid', DEFAULT_PYRAMID_CONFIG, settings, host);
        this.factory = new PyramidFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): PyramidComponents {
        return this.parts as PyramidComponents;
    }

    private get ctx(): PyramidContext | null {
        return this.logic?.snapshot?.context ?? null;
    }

    private get phase(): PyramidPhase {
        const s = this.logic.snapshot;
        return s?.hasTag('won') ? 'won' : s?.hasTag('stuck') ? 'stuck' : 'playing';
    }

    protected screen(): PyramidComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.shownDeal = 0;
        this.logic.start({ maxPasses: PASSES[level] ?? 2, seed: newSeed() });
    }

    protected newGame(level: string): void {
        this.logic.send({ type: 'NEW', maxPasses: PASSES[level] ?? 2, seed: newSeed() });
    }

    protected stopLogic(): void {
        this.logic?.destroy();
    }

    protected tick(): void {
        this.showTime();
        if (this.hintText && Date.now() > this.hintUntil) {
            this.hintText = '';
            this.showHintLine();
        }
    }

    protected wire(): void {
        const p = this.p;
        this.logic = this.factory.createLogic();
        this.listen(p.table.output.on('tap'), (spot) => this.tap(spot));
        this.listen(p.table.output.on('drop'), (d) => {
            this.choose(null);
            if (d.to && (d.to[0] === 'p' || d.to === 'waste')) this.logic.send({ type: 'REMOVE', spots: [d.pile, d.to] });
            else this.notify('refused');
        });
        this.listen(p.tools.output.on('action'), (id) => {
            this.choose(null);
            if (id === 'UNDO') this.logic.send({ type: 'UNDO' });
            if (id === 'HINT') this.logic.send({ type: 'HINT' });
            if (id === 'DRAW') this.logic.send({ type: 'DRAW' });
        });
        const on = <T extends PyramidEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('drawn', () => this.notify('drawn'));
        on('removed', () => this.notify('removed'));
        on('refused', () => this.notify('refused'));
        on('hint', (e) => this.showHint(e.move));
        on('stuck', () => {
            const t = this.config.texts;
            this.showBanner({ title: t.stuck, subtitle: t.stuckDetails, tone: 'warning' });
            this.notify('stuck');
        });
        on('won', (e) => this.won(e.moves, e.time));
        this.listen(this.logic.state$, () => this.showState());
    }

    // ---------------------------------------------------------------- input

    /** A tap: the stock turns; a free king goes; a free card is chosen, or makes 13 with the chosen one. */
    private tap(spot: SolitaireSpot): void {
        const ctx = this.ctx;
        if (!ctx || this.phase !== 'playing') return;
        if (spot.pile === 'stock') {
            this.choose(null);
            this.logic.send({ type: 'DRAW' });
            return;
        }
        if (spot.index < 0 || (spot.pile[0] !== 'p' && spot.pile !== 'waste')) return;
        const card = freeCard(ctx.table, spot.pile);
        if (!card) {
            this.p.table.commands.emit('shake', spot);
            this.notify('refused');
            return;
        }
        if (card.rank === SUM) {
            this.choose(null);
            this.logic.send({ type: 'REMOVE', spots: [spot.pile] });
            return;
        }
        const first = this.chosen ? freeCard(ctx.table, this.chosen) : null;
        if (this.chosen && this.chosen !== spot.pile && first && first.rank + card.rank === SUM) {
            const spots = [this.chosen, spot.pile];
            this.choose(null);
            this.logic.send({ type: 'REMOVE', spots });
            return;
        }
        this.choose(this.chosen === spot.pile ? null : spot.pile);
        if (this.chosen) {
            this.setHintText(this.config.texts.chosen.replace('{n}', rankName(SUM - card.rank)));
            this.notify('chosen');
        }
    }

    private choose(spot: Spot | null): void {
        this.chosen = spot;
        this.p.table.commands.emit('setSelected', spot ? { pile: spot, index: 0 } : null);
        if (!spot && this.hintText && this.hintText !== this.config.texts.noPasses) {
            this.hintText = '';
            this.showHintLine();
        }
    }

    // ---------------------------------------------------------------- logic → screen

    private showState(): void {
        const ctx = this.ctx;
        if (!ctx) return;
        const p = this.p;
        const t = this.config.texts;
        const piles = this.piles(ctx.table, ctx.maxPasses);
        if (ctx.deal !== this.shownDeal) {
            this.shownDeal = ctx.deal;
            this.hideBanner();
            this.hintText = '';
            this.choose(null);
            p.table.commands.emit('deal', piles);
        } else {
            p.table.commands.emit('setPiles', piles);
        }
        if (this.chosen && !freeCard(ctx.table, this.chosen)) this.choose(null);
        p.left.commands.emit('setText', t.left.replace('{n}', String(left(ctx.table))));
        p.stock.commands.emit('setText', t.stock.replace('{n}', String(ctx.table.stock.length)));
        this.showTime();
        const phase = this.phase;
        this.notify('phase', phase);
        this.showReplay(phase === 'won' || phase === 'stuck');
        if (phase === 'playing') this.hideBanner();
        p.tools.commands.emit('setEnabled', { id: 'UNDO', enabled: ctx.history.length > 0 });
        p.tools.commands.emit('setEnabled', { id: 'HINT', enabled: phase === 'playing' });
        p.tools.commands.emit('setEnabled', { id: 'DRAW', enabled: phase === 'playing' && canDraw(ctx.table, ctx.maxPasses) });
        this.showHintLine();
    }

    /**
     * The table as piles: the stock first (a deal flies out of it), the waste, the cards taken, then the pyramid
     * row by row – a lower row lies over the upper one; covered cards are darker.
     */
    private piles(table: Table, maxPasses: number): SolitairePile[] {
        const cards = (list: PCard[], dim = false) => list.map((c) => ({ id: c.id, card: { rank: rankName(c.rank) as CardData['rank'], suit: c.suit }, faceUp: true, dim }));
        const recycle = table.waste.length > 0 && table.passes < maxPasses;
        const piles: SolitairePile[] = [
            { id: 'stock', x: SLOT_X(0), y: STOCK_Y, mark: recycle ? '↻' : '', cards: table.stock.map((c) => ({ id: c.id, card: { rank: rankName(c.rank) as CardData['rank'], suit: c.suit }, faceUp: false })) },
            { id: 'waste', x: SLOT_X(1), y: STOCK_Y, mark: '', topOnly: true, cards: cards(table.waste) },
            { id: 'removed', x: SLOT_X(ROWS - 1), y: STOCK_Y, mark: null, topOnly: true, cards: cards(table.removed) },
        ];
        for (let n = 0; n < PLACES; n++) {
            const card = table.pyramid[n];
            piles.push({ id: `p${n}`, ...placeXY(n), mark: null, cards: card ? cards([card], !isFree(table, n)) : [] });
        }
        return piles;
    }

    private showTime(): void {
        const ctx = this.ctx;
        if (!ctx) return;
        this.p.time.commands.emit('setText', this.config.texts.time.replace('{time}', clock((ctx.finishedAt ?? Date.now()) - ctx.startedAt)));
    }

    private showHint(move: Spot[] | 'draw' | null): void {
        const t = this.config.texts;
        const ctx = this.ctx;
        if (move === 'draw') {
            this.p.table.commands.emit('setHint', { from: { pile: 'stock', index: Math.max(0, (ctx?.table.stock.length ?? 1) - 1) }, to: 'waste' });
            this.setHintText(t.drawHint);
        } else if (move) {
            const index = (spot: Spot) => (spot === 'waste' ? (ctx?.table.waste.length ?? 1) - 1 : 0);
            this.p.table.commands.emit('setHint', { from: { pile: move[0], index: index(move[0]) }, to: move[1] ?? move[0] });
            this.setHintText('');
        } else {
            this.setHintText(t.noPasses);
        }
    }

    private setHintText(text: string): void {
        this.hintText = text;
        this.hintUntil = Date.now() + HINT_TEXT_MS;
        this.showHintLine();
    }

    private showHintLine(): void {
        this.p.hint.commands.emit('setText', this.hintText || this.config.texts.hint);
    }

    private won(moves: number, time: number): void {
        const passes = this.ctx?.maxPasses ?? 2;
        const old = readBest(passes);
        const best = old ? Math.min(old, time) : time;
        writeBest(passes, best);
        const t = this.config.texts;
        this.p.table.commands.emit('celebrate');
        this.showBanner({ title: t.won, subtitle: t.wonDetails.replace('{moves}', String(moves)).replace('{time}', clock(time)).replace('{best}', clock(best)), tone: 'success' });
        this.notify('won');
    }
}
