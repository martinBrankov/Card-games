import { readNumber } from '../base/GameStorage';
import type { CardData, Modal, Settings, SolitairePile, SolitaireSpot } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame, clock } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { DEFAULT_KLONDIKE_CONFIG, type KlondikeConfig } from './config';
import { KLONDIKE_TABLE, KlondikeFactory, type KlondikeComponents } from './KlondikeFactory';
import type { KlondikeLogic } from './KlondikeLogic';
import { COLUMNS, finishable, rankName, type KCard, type Table } from './rules';
import type { KlondikeContext, KlondikeEmitted, KlondikeMode, KlondikePhase } from './types';

export interface KlondikeCommands {
    restart: void;
}

export interface KlondikeOutput {
    phase: KlondikePhase;
    drawn: void;
    moved: void;
    /** A card went up onto a foundation. */
    founded: void;
    refused: void;
    won: void;
}

type Emitted<T extends KlondikeEmitted['type']> = Extract<KlondikeEmitted, { type: T }>;

/** The columns' places across the table, the second row's top, px. */
const COLUMN_X = Array.from({ length: COLUMNS }, (_, i) => (KLONDIKE_TABLE.width - (COLUMNS * KLONDIKE_TABLE.cardWidth + (COLUMNS - 1) * KLONDIKE_TABLE.gap)) / 2 + i * (KLONDIKE_TABLE.cardWidth + KLONDIKE_TABLE.gap));
const ROW_2 = Math.round(KLONDIKE_TABLE.cardWidth * 1.4) + 14;
/** A hint's text stays this long, ms. */
const HINT_TEXT_MS = 2600;

const bestKey = (mode: string) => `klondike.best.${mode}`;

function newSeed(): number {
    return Math.floor(Math.random() * 2 ** 31);
}

const modeOf = (level: string): KlondikeMode => (level === 'three' ? 'three' : 'one');

/**
 * „Клондайк“ (patience): build the four suits from ace to king. Seven columns, down by one in alternating
 * colours; the stock turns one card (or three) onto the waste. Drag a card or a run onto a pile, or tap it and it
 * goes where it fits best; ↶ ВЪРНИ undoes, ПОДСКАЗКА shows a move, ДОВЪРШИ sends the rest up once all is open.
 * The table is a `SolitaireTable`; the rules are `rules.ts`, the machine `KlondikeLogic`.
 */
export class KlondikeGame extends PuzzleGame<KlondikeConfig, KlondikeCommands, KlondikeOutput> {
    private readonly factory: KlondikeFactory;
    private logic!: KlondikeLogic;
    /** The deal shown (a new one flies out of the stock). */
    private shownDeal = 0;
    private finishing: ReturnType<typeof setInterval> | null = null;
    private shownPhase: KlondikePhase | null = null;
    private hintText = '';
    private hintUntil = 0;
    /** The last card was tapped (not dragged). */
    private tapped = false;

    constructor(settings: Settings<KlondikeConfig> | undefined, host: GameHost) {
        super('Klondike', DEFAULT_KLONDIKE_CONFIG, settings, host);
        this.factory = new KlondikeFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): KlondikeComponents {
        return this.parts as KlondikeComponents;
    }

    private get ctx(): KlondikeContext | null {
        return this.logic?.snapshot?.context ?? null;
    }

    private get phase(): KlondikePhase {
        const s = this.logic.snapshot;
        return s?.hasTag('won') ? 'won' : s?.hasTag('stuck') ? 'stuck' : 'playing';
    }

    protected screen(): KlondikeComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.shownDeal = 0;
        this.logic.start({ mode: modeOf(level), seed: newSeed() });
    }

    protected newGame(level: string): void {
        this.stopFinishing();
        this.logic.send({ type: 'NEW', mode: modeOf(level), seed: newSeed() });
    }

    protected stopLogic(): void {
        this.stopFinishing();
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
            if (d.to) this.logic.send({ type: 'MOVE', from: d.pile, index: d.index, to: d.to });
            else this.notify('refused');
        });
        this.listen(p.tools.output.on('action'), (id) => {
            if (id === 'UNDO') {
                this.stopFinishing();
                this.logic.send({ type: 'UNDO' });
            }
            if (id === 'HINT') this.logic.send({ type: 'HINT' });
            if (id === 'FINISH') this.startFinishing();
        });
        const on = <T extends KlondikeEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('drawn', () => this.notify('drawn'));
        on('moved', (e) => this.notify(e.toFoundation ? 'founded' : 'moved'));
        on('refused', (e) => {
            // a tapped card that has nowhere to go shakes; a dragged one just slides back
            if (this.tapped) this.p.table.commands.emit('shake', { pile: e.from, index: e.index });
            this.notify('refused');
        });
        on('hint', (e) => this.showHint(e.move));
        on('won', (e) => this.won(e.moves, e.score, e.time));
        this.listen(this.logic.state$, () => this.showState());
    }

    // ---------------------------------------------------------------- input

    private tap(spot: SolitaireSpot): void {
        if (this.phase !== 'playing' || this.finishing) return;
        this.tapped = true;
        if (spot.pile === 'stock') this.logic.send({ type: 'DRAW' });
        else if (spot.index >= 0) this.logic.send({ type: 'AUTO', from: spot.pile, index: spot.index });
    }

    /** ДОВЪРШИ: one card up a little at a time until the table is done. */
    private startFinishing(): void {
        if (this.finishing || !this.ctx || !finishable(this.ctx.table)) return;
        this.finishing = setInterval(() => {
            const ctx = this.ctx;
            if (!ctx || this.phase !== 'playing' || !finishable(ctx.table)) return this.stopFinishing();
            this.logic.send({ type: 'FINISH' });
        }, this.config.finishMs);
    }

    private stopFinishing(): void {
        if (this.finishing) clearInterval(this.finishing);
        this.finishing = null;
    }

    // ---------------------------------------------------------------- logic → screen

    private showState(): void {
        const ctx = this.ctx;
        if (!ctx) return;
        const p = this.p;
        const t = this.config.texts;
        const piles = this.piles(ctx.table, ctx.mode);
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
        const done = finishable(ctx.table);
        p.tools.commands.emit('showOnly', done ? ['UNDO', 'FINISH'] : ['UNDO', 'HINT']);
        p.tools.commands.emit('setEnabled', { id: 'UNDO', enabled: ctx.history.length > 0 && !this.finishing });
        p.tools.commands.emit('setEnabled', { id: 'HINT', enabled: phase === 'playing' });
        p.tools.commands.emit('setEnabled', { id: 'FINISH', enabled: done && !this.finishing });
        this.showHintLine();
        this.relayout();
    }

    /** The table as piles: the stock, the waste (three fanned when drawing three), the foundations, the columns. */
    private piles(table: Table, mode: KlondikeMode): SolitairePile[] {
        const cards = (list: KCard[]) => list.map((c) => ({ id: c.id, card: { rank: rankName(c.rank) as CardData['rank'], suit: c.suit }, faceUp: c.up }));
        const piles: SolitairePile[] = [
            { id: 'stock', x: COLUMN_X[0], y: 0, mark: '↻', cards: cards(table.stock) },
            { id: 'waste', x: COLUMN_X[1], y: 0, mark: null, fan: mode === 'three' ? 'right' : 'none', spread: 3, topOnly: true, cards: cards(table.waste) },
        ];
        table.foundations.forEach((f, i) => piles.push({ id: `f${i}`, x: COLUMN_X[3 + i], y: 0, mark: 'A', topOnly: true, cards: cards(f) }));
        table.tableau.forEach((col, i) => piles.push({ id: `t${i}`, x: COLUMN_X[i], y: ROW_2, fan: 'down', mark: 'K', bottom: KLONDIKE_TABLE.height, cards: cards(col) }));
        return piles;
    }

    private showTime(): void {
        const ctx = this.ctx;
        if (!ctx) return;
        this.p.time.commands.emit('setText', this.config.texts.time.replace('{time}', clock((ctx.finishedAt ?? Date.now()) - ctx.startedAt)));
    }

    private showHint(move: Emitted<'hint'>['move']): void {
        const t = this.config.texts;
        if (move === 'draw') {
            const ctx = this.ctx;
            const top = ctx ? ctx.table.stock.length - 1 : -1;
            this.p.table.commands.emit('setHint', { from: { pile: 'stock', index: top }, to: 'waste' });
            this.setHintText(t.drawHint);
        } else if (move) {
            this.p.table.commands.emit('setHint', { from: { pile: move.from, index: move.index }, to: move.to });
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
        this.stopFinishing();
        const ctx = this.ctx;
        const mode = ctx?.mode ?? 'one';
        const old = readNumber(this.host.storage, bestKey(mode));
        const best = old ? Math.min(old, time) : time;
        this.host.storage.set(bestKey(mode), String(best));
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

