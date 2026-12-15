import type { Modal, NumberState, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { chips, loadBank, saveBank, times } from '../casino-kit/bank';
import { BingoFactory, type BingoComponents } from './BingoFactory';
import type { BingoLogic } from './BingoLogic';
import { DEFAULT_BINGO_CONFIG, type BingoConfig } from './config';
import { MAX_BALLS, dealCard, drawBalls, letterOf, prize, waitingCells, type BingoCard } from './rules';
import type { BingoEmitted, BingoPhase } from './types';

export interface BingoCommands {
    restart: void;
}

export interface BingoOutput {
    phase: BingoPhase;
    ball: { marked: boolean };
    paid: { win: number; stake: number };
    denied: void;
    broke: void;
}

type Emitted<T extends BingoEmitted['type']> = Extract<BingoEmitted, { type: T }>;

const BANK_KEY = 'bingo.bank';
const CARD_COUNTS = [2, 4];

/** Where cell `cell` of card `card` is: which board (two cards each) and its index there. */
function place(card: number, cell: number): { board: number; index: number } {
    return { board: Math.floor(card / 2), index: Math.floor(cell / 5) * 10 + (card % 2) * 5 + (cell % 5) };
}

/**
 * „Бинго“: 2 or 4 cards (a level of the menu), balls 1–75 come out one by one and mark the cards by
 * themselves; the first full row, column or diagonal is a bingo – the sooner, the bigger the prize (none
 * after ball 36). The logic decides the bingo from the game's balls and pays; the game shows the draw.
 */
export class BingoGame extends PuzzleGame<BingoConfig, BingoCommands, BingoOutput> {
    private readonly factory: BingoFactory;
    private logic!: BingoLogic;
    private ballTimer: ReturnType<typeof setTimeout> | null = null;
    private fast = false;

    constructor(settings: Settings<BingoConfig> | undefined, host: GameHost) {
        super('Bingo', DEFAULT_BINGO_CONFIG, settings, host);
        this.factory = new BingoFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): BingoComponents {
        return this.parts as BingoComponents;
    }

    protected screen(): BingoComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.logic.start({ balance: loadBank(BANK_KEY), cards: this.deal(level) });
        this.showCards([]);
        this.showReady();
    }

    /** New cards of this count. */
    protected newGame(level: string): void {
        this.stopDraw();
        this.logic.send({ type: 'DEAL', cards: this.deal(level) });
    }

    protected stopLogic(): void {
        this.stopDraw();
        this.logic?.destroy();
    }

    private deal(level: string): BingoCard[] {
        const n = CARD_COUNTS.includes(Number(level)) ? Number(level) : 2;
        return Array.from({ length: n }, () => dealCard(Math.random));
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.bets.output.on('action'), (id) => {
            if (id === 'BET_DOWN' || id === 'BET_UP') this.logic.send({ type: 'BET_STEP', step: id === 'BET_UP' ? 1 : -1 });
        });
        this.listen(p.actions.output.on('action'), (id) => {
            if (id === 'PLAY') this.logic.send({ type: 'PLAY', balls: drawBalls(Math.random) });
            if (id === 'DEAL') this.newGame(this.level);
            if (id === 'FAST') this.fast = true;
            if (id === 'REFILL') this.logic.send({ type: 'REFILL' });
        });
        const on = <T extends BingoEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('dealt', () => {
            p.balls.commands.emit('clear');
            this.showCards([]);
            this.showReady();
        });
        on('betChanged', () => this.showReady());
        on('played', (e) => {
            this.showWager(e.stake);
            saveBank(BANK_KEY, e.balance);
            this.hideBanner();
            p.balls.commands.emit('clear');
            this.showCards([]);
            this.fast = false;
            this.drawBall(e.balls, 0);
        });
        on('paid', (e) => {
            saveBank(BANK_KEY, e.balance);
            const balls = this.logic.snapshot?.context.balls ?? [];
            p.win.commands.emit('setText', `${t.win} ${chips(e.win)}`);
            p.result.commands.emit('setText', e.count === null ? t.noBingo.replace('{ball}', String(MAX_BALLS)) : t.bingo.replace('{ball}', String(e.count)).replace('{prize}', times(e.multiplier)).replace('{win}', chips(e.win)));
            this.showCards(balls, true);
            if (e.count !== null) this.showBanner({ title: t.bigWin.replace('{prize}', times(e.multiplier)), subtitle: `+${chips(e.win)}`, tone: 'success' });
            this.notify('paid', { win: e.win, stake: (this.logic.snapshot?.context.bet ?? 0) * (this.logic.snapshot?.context.cards.length ?? 0) });
        });
        on('denied', () => this.notify('denied'));
        on('broke', () => {
            this.showBanner({ title: t.broke, subtitle: t.brokeDetails, tone: 'warning' });
            this.notify('broke');
        });
        on('refilled', (e) => {
            saveBank(BANK_KEY, e.balance);
            this.hideBanner();
            this.showReady();
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    /** Ball `i` of the round, then the next (faster after „Бързо“); DONE after the last. */
    private drawBall(balls: number[], i: number): void {
        const t = this.config.texts;
        if (i >= balls.length) {
            this.ballTimer = setTimeout(() => !this.destroyed && this.logic.send({ type: 'DONE' }), this.config.settleMs);
            return;
        }
        this.ballTimer = setTimeout(
            () => {
                if (this.destroyed) return;
                const n = balls[i];
                const out = balls.slice(0, i + 1);
                const cards = this.logic.snapshot?.context.cards ?? [];
                const marked = cards.some((card) => card.includes(n));
                this.p.balls.commands.emit('add', { text: `${letterOf(n)}\n${n}` });
                this.showCards(out);
                this.p.result.commands.emit('setText', t.drawing.replace('{ball}', String(i + 1)).replace('{prize}', times(prize(cards.length, i + 2))));
                this.notify('ball', { marked });
                this.drawBall(balls, i + 1);
            },
            this.fast ? this.config.fastMs : this.config.ballMs,
        );
    }

    private stopDraw(): void {
        if (this.ballTimer) clearTimeout(this.ballTimer);
        this.ballTimer = null;
    }

    /** The cards with these balls out: marked cells, cells one number from a line, and (at the end) the winning lines. */
    private showCards(out: number[], final = false): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx) return;
        const set = new Set(out);
        const numbers: (number | null)[][] = [new Array(50).fill(null), new Array(50).fill(null)];
        const states: Record<number, NumberState>[] = [{}, {}];
        const waiting: number[][] = [[], []];
        const winning: number[][] = [[], []];
        ctx.cards.forEach((card, k) => {
            card.forEach((n, cell) => {
                const { board, index } = place(k, cell);
                numbers[board][index] = n === 0 ? null : n;
                if (n === 0 || set.has(n)) states[board][index] = 'marked';
            });
            if (!final) for (const cell of waitingCells(card, set)) waiting[place(k, cell).board].push(place(k, cell).index);
        });
        if (final) for (const w of ctx.bingo?.winners ?? []) for (const line of w.lines) for (const cell of line) winning[place(w.card, cell).board].push(place(w.card, cell).index);
        const showSecond = ctx.cards.length > 2;
        this.p.boards.forEach((board, b) => {
            board.commands.emit('setNumbers', numbers[b]);
            board.commands.emit('setStates', states[b]);
            board.commands.emit('setWaiting', out.length ? waiting[b] : []);
            board.commands.emit('setWinning', winning[b]);
        });
        if (this.p.boards[1].visible !== showSecond) {
            this.p.boards[1].visible = showSecond;
            this.relayout();
        }
    }

    private showReady(): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx) return;
        this.p.result.commands.emit('setText', this.config.texts.ready.replace('{cards}', String(ctx.cards.length)).replace('{bet}', chips(ctx.bet)));
    }

    private showState(): void {
        const s = this.logic.snapshot;
        if (!s) return;
        const t = this.config.texts;
        const phase: BingoPhase = s.hasTag('broke') ? 'broke' : s.hasTag('drawing') ? 'drawing' : 'ready';
        this.notify('phase', phase);
        const ctx = s.context;
        this.p.bank.commands.emit('setBank', ctx.balance);
        this.p.bank.commands.emit('setText', `${t.bank} ${chips(ctx.balance)}`);
        if (ctx.lastWin === null) this.p.win.commands.emit('setText', `${t.win} —`);
        this.p.bets.commands.emit('setLabel', { id: 'BET', label: `${t.bet} ${ctx.bet} × ${ctx.cards.length}` });
        for (const id of ['BET_DOWN', 'BET_UP']) this.p.bets.commands.emit('setEnabled', { id, enabled: phase === 'ready' });
        this.p.actions.commands.emit('showOnly', phase === 'broke' ? ['DEAL', 'REFILL'] : phase === 'drawing' ? ['FAST'] : ['DEAL', 'PLAY']);
        this.p.actions.commands.emit('setEnabled', { id: 'PLAY', enabled: phase === 'ready' && ctx.balance >= ctx.bet * ctx.cards.length });
    }
}
