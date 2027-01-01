import { readNumber } from '../base/GameStorage';
import type { CardData, Modal, Settings, SolitairePile, SolitaireSpot } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame, clock } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { DEFAULT_FREECELL_CONFIG, type FreecellConfig } from './config';
import { FREECELL_TABLE, FreecellFactory, type FreecellComponents } from './FreecellFactory';
import type { FreecellLogic } from './FreecellLogic';
import { COLUMNS, canStack, maxMove, movable, rankName, type FCard, type Move, type Table } from './rules';
import type { FreecellContext, FreecellEmitted, FreecellPhase } from './types';

export interface FreecellCommands {
    restart: void;
}

export interface FreecellOutput {
    phase: FreecellPhase;
    moved: void;
    /** A card went up onto a foundation. */
    founded: void;
    refused: void;
    won: void;
}

type Emitted<T extends FreecellEmitted['type']> = Extract<FreecellEmitted, { type: T }>;

const { width: W, cardWidth: CW, gap: GAP } = FREECELL_TABLE;
/** The columns' places across the table (the cells over the first four, the foundations over the last four), the second row's top, px. */
const COLUMN_X = Array.from({ length: COLUMNS }, (_, i) => (W - (COLUMNS * CW + (COLUMNS - 1) * GAP)) / 2 + i * (CW + GAP));
const ROW_2 = Math.round(CW * 1.4) + 14;
/** A hint's text stays this long, ms. */
const HINT_TEXT_MS = 2600;
/** The deals are numbered 1 … this. */
const DEALS = 1_000_000;

const bestKey = (cells: number) => `freecell.best.${cells}`;

const newSeed = () => 1 + Math.floor(Math.random() * DEALS);
const cellsOf = (level: string) => (level === 'two' ? 2 : level === 'three' ? 3 : 4);

/**
 * „Свободна клетка“ (FreeCell): all cards open in eight columns; move them through up to four free cells to the
 * foundations, each suit from ace to king. Columns go down in alternating colours, an empty column takes any card,
 * a run moves as far as the free cells and empty columns allow. Drag a card or a run, or tap it and it goes where
 * it fits best; safe cards go up by themselves. ↶ ВЪРНИ undoes, ПОДСКАЗКА shows a move, ОТНАЧАЛО plays the same
 * deal again (each deal has a number). The table is a `SolitaireTable`; the rules are `rules.ts`.
 */
export class FreecellGame extends PuzzleGame<FreecellConfig, FreecellCommands, FreecellOutput> {
    private readonly factory: FreecellFactory;
    private logic!: FreecellLogic;
    private shownDeal = 0;
    private shownPhase: FreecellPhase | null = null;
    private hintText = '';
    private hintUntil = 0;
    /** The last card was tapped (not dragged); the last drop. */
    private tapped = false;
    private lastDrop: Move | null = null;

    constructor(settings: Settings<FreecellConfig> | undefined, host: GameHost) {
        super('Freecell', DEFAULT_FREECELL_CONFIG, settings, host);
        this.factory = new FreecellFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): FreecellComponents {
        return this.parts as FreecellComponents;
    }

    private get ctx(): FreecellContext | null {
        return this.logic?.snapshot?.context ?? null;
    }

    private get phase(): FreecellPhase {
        const s = this.logic.snapshot;
        return s?.hasTag('won') ? 'won' : s?.hasTag('stuck') ? 'stuck' : 'playing';
    }

    protected screen(): FreecellComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.shownDeal = 0;
        this.logic.start({ cells: cellsOf(level), seed: newSeed() });
    }

    protected newGame(level: string): void {
        this.logic.send({ type: 'NEW', cells: cellsOf(level), seed: newSeed() });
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
            this.tapped = false;
            this.lastDrop = d.to ? { from: d.pile, index: d.index, to: d.to } : null;
            if (this.lastDrop) this.logic.send({ type: 'MOVE', ...this.lastDrop });
            else this.notify('refused');
        });
        this.listen(p.tools.output.on('action'), (id) => {
            if (id === 'UNDO') this.logic.send({ type: 'UNDO' });
            if (id === 'HINT') this.logic.send({ type: 'HINT' });
            if (id === 'RESTART') this.logic.send({ type: 'RESTART' });
        });
        const on = <T extends FreecellEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('moved', (e) => this.notify(e.toFoundation || e.up ? 'founded' : 'moved'));
        on('refused', (e) => this.refused(e.from, e.index));
        on('hint', (e) => this.showHint(e.move));
        on('won', (e) => this.won(e.moves, e.time));
        this.listen(this.logic.state$, () => this.showState());
    }

    // ---------------------------------------------------------------- input

    private tap(spot: SolitaireSpot): void {
        if (this.phase !== 'playing' || spot.index < 0 || spot.pile[0] === 'f') return;
        this.tapped = true;
        this.logic.send({ type: 'AUTO', from: spot.pile, index: spot.index });
    }

    /** A tapped card shakes; a dragged run that was too long says how many may move. */
    private refused(from: string, index: number): void {
        const ctx = this.ctx;
        if (this.tapped) this.p.table.commands.emit('shake', { pile: from, index });
        else if (ctx && this.lastDrop?.to[0] === 't') {
            const cards = movable(ctx.table, from, index);
            const col = ctx.table.columns[Number(this.lastDrop.to.slice(1))];
            const limit = maxMove(ctx.table, !col.length);
            if (cards && cards.length > limit && canStack(cards[0], col[col.length - 1])) this.setHintText(this.config.texts.tooMany.replace('{n}', String(limit)));
        }
        this.notify('refused');
    }

    // ---------------------------------------------------------------- logic → screen

    private showState(): void {
        const ctx = this.ctx;
        if (!ctx) return;
        const p = this.p;
        const t = this.config.texts;
        const piles = this.piles(ctx.table);
        if (ctx.deal !== this.shownDeal) {
            this.shownDeal = ctx.deal;
            this.hideBanner();
            this.hintText = '';
            p.table.commands.emit('deal', piles);
        } else {
            p.table.commands.emit('setPiles', piles);
        }
        p.deal.commands.emit('setText', t.deal.replace('{n}', String(ctx.seed)));
        p.moves.commands.emit('setText', t.moves.replace('{n}', String(ctx.moves)));
        this.showTime();
        const phase = this.phase;
        this.notify('phase', phase);
        if (phase === 'playing') this.hideBanner();
        if (phase === 'stuck' && this.shownPhase !== phase) this.showBanner({ title: t.stuck, subtitle: t.stuckDetails, tone: 'warning' });
        this.shownPhase = phase;
        p.tools.commands.emit('setEnabled', { id: 'UNDO', enabled: ctx.history.length > 0 });
        p.tools.commands.emit('setEnabled', { id: 'HINT', enabled: phase === 'playing' });
        p.tools.commands.emit('setEnabled', { id: 'RESTART', enabled: ctx.moves > 0 || phase === 'won' });
        this.showHintLine();
    }

    /**
     * The table as piles. A new deal flies out of the middle of the top row (a hidden pile first, so `deal` starts
     * there); the cells over the first columns (only the level's), the foundations over the last four, the columns.
     */
    private piles(table: Table): SolitairePile[] {
        const cards = (list: FCard[]) => list.map((c) => ({ id: c.id, card: { rank: rankName(c.rank) as CardData['rank'], suit: c.suit }, faceUp: true }));
        const piles: SolitairePile[] = [{ id: 'deck', x: (W - CW) / 2, y: 0, mark: null, cards: [] }];
        for (let i = 0; i < 4; i++) {
            const card = table.cells[i];
            piles.push({ id: `x${i}`, x: COLUMN_X[i], y: 0, mark: i < table.cells.length ? '' : null, cards: card ? cards([card]) : [] });
        }
        table.foundations.forEach((f, i) => piles.push({ id: `f${i}`, x: COLUMN_X[4 + i], y: 0, mark: 'A', topOnly: true, cards: cards(f) }));
        table.columns.forEach((col, i) => piles.push({ id: `t${i}`, x: COLUMN_X[i], y: ROW_2, fan: 'down', mark: '', bottom: FREECELL_TABLE.height, cards: cards(col) }));
        return piles;
    }

    private showTime(): void {
        const ctx = this.ctx;
        if (!ctx) return;
        this.p.time.commands.emit('setText', this.config.texts.time.replace('{time}', clock((ctx.finishedAt ?? Date.now()) - ctx.startedAt)));
    }

    private showHint(move: Move | null): void {
        if (move) {
            this.p.table.commands.emit('setHint', { from: { pile: move.from, index: move.index }, to: move.to });
            this.setHintText('');
        } else {
            this.setHintText(this.config.texts.noMoves);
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
        const cells = this.ctx?.cells ?? 4;
        const old = readNumber(this.host.storage, bestKey(cells));
        const best = old ? Math.min(old, time) : time;
        this.host.storage.set(bestKey(cells), String(best));
        const t = this.config.texts;
        this.p.table.commands.emit('celebrate');
        this.showBanner({ title: t.won, subtitle: t.wonDetails.replace('{moves}', String(moves)).replace('{time}', clock(time)).replace('{best}', clock(best)), tone: 'success' });
        this.notify('won');
    }
}
