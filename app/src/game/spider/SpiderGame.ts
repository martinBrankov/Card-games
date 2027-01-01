import { readNumber } from '../base/GameStorage';
import type { CardData, Modal, Settings, SolitairePile, SolitaireSpot } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame, clock } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { DEFAULT_SPIDER_CONFIG, type SpiderConfig } from './config';
import { SPIDER_TABLE, SpiderFactory, type SpiderComponents } from './SpiderFactory';
import type { SpiderLogic } from './SpiderLogic';
import { COLUMNS, DEAL, RUNS, canDeal, rankName, type SCard, type SuitCount, type Table } from './rules';
import type { SpiderContext, SpiderEmitted, SpiderPhase } from './types';

export interface SpiderCommands {
    restart: void;
}

export interface SpiderOutput {
    phase: SpiderPhase;
    dealt: void;
    moved: void;
    /** A full run went off the table. */
    run: void;
    refused: void;
    won: void;
}

type Emitted<T extends SpiderEmitted['type']> = Extract<SpiderEmitted, { type: T }>;

const { width: W, cardWidth: CW, gap: GAP } = SPIDER_TABLE;
/** The columns' places across the table, the second row's top, px. */
const COLUMN_X = Array.from({ length: COLUMNS }, (_, i) => (W - (COLUMNS * CW + (COLUMNS - 1) * GAP)) / 2 + i * (CW + GAP));
const ROW_2 = Math.round(CW * 1.4) + 12;
/** The runs taken off lie at the top right, each a step apart; the stock's deals left fan out by this much. */
const DONE_STEP = (COLUMN_X[COLUMNS - 1] - COLUMN_X[3]) / (RUNS - 1);
const STOCK_STEP = 6;
/** A hint's text stays this long, ms. */
const HINT_TEXT_MS = 2600;

const bestKey = (suits: number) => `spider.best.${suits}`;

function newSeed(): number {
    return Math.floor(Math.random() * 2 ** 31);
}

const suitsOf = (level: string): SuitCount => (level === 'four' ? 4 : level === 'two' ? 2 : 1);
const column = (pile: string) => (pile[0] === 'c' ? Number(pile.slice(1)) : -1);

/**
 * „Паяк“ (spider patience): two decks in ten columns; build runs from king to ace in one suit – a full run leaves
 * the table, eight of them win. Any card lies on one a rank higher, but only a run of one suit moves together.
 * The stock deals ten cards, one on each column (not while a column is empty). Drag a card or a run, or tap it and
 * it goes where it fits best; ↶ ВЪРНИ undoes, ПОДСКАЗКА shows a move, РАЗДАЙ (or a tap on the stock) deals.
 * The table is a `SolitaireTable`; the rules are `rules.ts`, the machine `SpiderLogic`.
 */
export class SpiderGame extends PuzzleGame<SpiderConfig, SpiderCommands, SpiderOutput> {
    private readonly factory: SpiderFactory;
    private logic!: SpiderLogic;
    /** The deal shown (a new one flies out of the stock). */
    private shownDeal = 0;
    private shownPhase: SpiderPhase | null = null;
    private hintText = '';
    private hintUntil = 0;
    /** The last card was tapped (not dragged). */
    private tapped = false;

    constructor(settings: Settings<SpiderConfig> | undefined, host: GameHost) {
        super('Spider', DEFAULT_SPIDER_CONFIG, settings, host);
        this.factory = new SpiderFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): SpiderComponents {
        return this.parts as SpiderComponents;
    }

    private get ctx(): SpiderContext | null {
        return this.logic?.snapshot?.context ?? null;
    }

    private get phase(): SpiderPhase {
        const s = this.logic.snapshot;
        return s?.hasTag('won') ? 'won' : s?.hasTag('stuck') ? 'stuck' : 'playing';
    }

    protected screen(): SpiderComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.shownDeal = 0;
        this.logic.start({ suits: suitsOf(level), seed: newSeed() });
    }

    protected newGame(level: string): void {
        this.logic.send({ type: 'NEW', suits: suitsOf(level), seed: newSeed() });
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
            const to = d.to ? column(d.to) : -1;
            if (to >= 0 && column(d.pile) >= 0) this.logic.send({ type: 'MOVE', from: column(d.pile), index: d.index, to });
            else this.notify('refused');
        });
        this.listen(p.tools.output.on('action'), (id) => {
            if (id === 'UNDO') this.logic.send({ type: 'UNDO' });
            if (id === 'HINT') this.logic.send({ type: 'HINT' });
            if (id === 'DEAL') this.logic.send({ type: 'DEAL' });
        });
        const t = this.config.texts;
        const on = <T extends SpiderEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('rowDealt', (e) => {
            this.notify('dealt');
            if (e.runs) this.ranRun();
        });
        on('noDeal', (e) => {
            this.setHintText(e.empty ? t.fillFirst : t.stockEmpty);
            this.notify('refused');
        });
        on('moved', (e) => (e.runs ? this.ranRun() : this.notify('moved')));
        on('refused', (e) => {
            // a tapped card that has nowhere to go shakes; a dragged one just slides back
            if (this.tapped) this.p.table.commands.emit('shake', { pile: `c${e.from}`, index: e.index });
            this.notify('refused');
        });
        on('hint', (e) => this.showHint(e.move));
        on('won', (e) => this.won(e.moves, e.score, e.time));
        this.listen(this.logic.state$, () => this.showState());
    }

    // ---------------------------------------------------------------- input

    private tap(spot: SolitaireSpot): void {
        if (this.phase !== 'playing') return;
        this.tapped = true;
        if (spot.pile === 'stock') this.logic.send({ type: 'DEAL' });
        else if (column(spot.pile) >= 0 && spot.index >= 0) this.logic.send({ type: 'AUTO', from: column(spot.pile), index: spot.index });
    }

    private ranRun(): void {
        this.setHintText(this.config.texts.run);
        this.notify('run');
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
        p.score.commands.emit('setText', t.score.replace('{n}', String(ctx.score)));
        p.moves.commands.emit('setText', t.moves.replace('{n}', String(ctx.moves)));
        this.showTime();
        const phase = this.phase;
        this.notify('phase', phase);
        this.showReplay(phase !== 'playing');
        if (phase === 'playing') this.hideBanner();
        if (phase === 'stuck' && this.shownPhase !== phase) this.showBanner({ title: t.stuck, subtitle: t.stuckDetails, tone: 'warning' });
        this.shownPhase = phase;
        const deals = Math.floor(ctx.table.stock.length / DEAL);
        p.tools.commands.emit('setLabel', { id: 'DEAL', label: t.deal.replace('{n}', String(deals)) });
        p.tools.commands.emit('setEnabled', { id: 'UNDO', enabled: ctx.history.length > 0 });
        p.tools.commands.emit('setEnabled', { id: 'HINT', enabled: phase === 'playing' });
        p.tools.commands.emit('setEnabled', { id: 'DEAL', enabled: phase === 'playing' && deals > 0 });
        this.showHintLine();
    }

    /** The table as piles: the stock (a back per deal left), the runs taken off (their kings on top), the columns. */
    private piles(table: Table): SolitairePile[] {
        const cards = (list: SCard[]) => list.map((c) => ({ id: c.id, card: { rank: rankName(c.rank) as CardData['rank'], suit: c.suit }, faceUp: c.up }));
        const deals = Math.ceil(table.stock.length / DEAL);
        const piles: SolitairePile[] = [{ id: 'stock', x: COLUMN_X[0], y: 0, mark: '', fan: 'right', spread: Math.max(1, deals), step: STOCK_STEP, cards: cards(table.stock) }];
        for (let i = 0; i < RUNS; i++) {
            const run = table.done[i] ?? [];
            piles.push({ id: `d${i}`, x: COLUMN_X[3] + i * DONE_STEP, y: 0, mark: null, cards: cards([...run].reverse()) });
        }
        table.columns.forEach((col, i) => piles.push({ id: `c${i}`, x: COLUMN_X[i], y: ROW_2, fan: 'down', mark: '', bottom: SPIDER_TABLE.height, cards: cards(col) }));
        return piles;
    }

    private showTime(): void {
        const ctx = this.ctx;
        if (!ctx) return;
        this.p.time.commands.emit('setText', this.config.texts.time.replace('{time}', clock((ctx.finishedAt ?? Date.now()) - ctx.startedAt)));
    }

    private showHint(move: Emitted<'hint'>['move']): void {
        const t = this.config.texts;
        const ctx = this.ctx;
        if (move === 'deal') {
            const top = ctx ? ctx.table.stock.length - 1 : -1;
            this.p.table.commands.emit('setHint', { from: { pile: 'stock', index: top }, to: 'stock' });
            this.setHintText(ctx && canDeal(ctx.table) ? t.dealHint : t.fillFirst);
        } else if (move) {
            this.p.table.commands.emit('setHint', { from: { pile: `c${move.from}`, index: move.index }, to: `c${move.to}` });
            this.setHintText('');
        } else {
            this.setHintText(t.noMoves);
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

    private won(moves: number, score: number, time: number): void {
        const suits = this.ctx?.suits ?? 1;
        const old = readNumber(this.host.storage, bestKey(suits));
        const best = old ? Math.min(old, time) : time;
        this.host.storage.set(bestKey(suits), String(best));
        const t = this.config.texts;
        this.p.table.commands.emit('celebrate');
        this.showBanner({
            title: t.won,
            subtitle: t.wonDetails.replace('{moves}', String(moves)).replace('{time}', clock(time)).replace('{score}', String(score)).replace('{best}', clock(best)),
            tone: 'success',
        });
        this.notify('won');
    }
}
