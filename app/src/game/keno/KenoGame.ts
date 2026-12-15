import type { Modal, NumberState, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { chips, loadBank, saveBank, times } from '../casino-kit/bank';
import { KenoFactory, type KenoComponents } from './KenoFactory';
import type { KenoLogic } from './KenoLogic';
import { DEFAULT_KENO_CONFIG, type KenoConfig } from './config';
import { PAYS, drawNumbers } from './rules';
import type { KenoEmitted, KenoPhase } from './types';

export interface KenoCommands {
    restart: void;
}

export interface KenoOutput {
    phase: KenoPhase;
    picked: void;
    ball: { hit: boolean };
    paid: { win: number; bet: number };
    denied: void;
    broke: void;
}

type Emitted<T extends KenoEmitted['type']> = Extract<KenoEmitted, { type: T }>;

const BANK_KEY = 'keno.bank';
const PICKS_KEY = 'keno.picks';

function loadPicks(): number[] | undefined {
    try {
        const saved = JSON.parse(globalThis.localStorage?.getItem(PICKS_KEY) ?? 'null');
        return Array.isArray(saved) ? saved.filter((n) => typeof n === 'number') : undefined;
    } catch {
        return undefined;
    }
}

function savePicks(picks: number[]): void {
    try {
        globalThis.localStorage?.setItem(PICKS_KEY, JSON.stringify(picks));
    } catch {
        // no storage
    }
}

/**
 * „Кено“: pick 1–10 of 80 numbers, 20 balls are drawn one by one, the hits light up gold and pay by the
 * table of the ticket's size (92–95 % return). The logic takes the bet and pays; the game draws the balls
 * and shows them. The ticket and the bank are kept on the device.
 */
export class KenoGame extends PuzzleGame<KenoConfig, KenoCommands, KenoOutput> {
    private readonly factory: KenoFactory;
    private logic!: KenoLogic;
    private timers: ReturnType<typeof setTimeout>[] = [];

    constructor(settings: Settings<KenoConfig> | undefined, host: GameHost) {
        super('Keno', DEFAULT_KENO_CONFIG, settings, host);
        this.factory = new KenoFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): KenoComponents {
        return this.parts as KenoComponents;
    }

    protected screen(): KenoComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(): void {
        this.logic.start({ balance: loadBank(BANK_KEY), picks: loadPicks() });
        this.showBoard([]);
        this.showPicks();
    }

    /** A new ticket: the numbers go off. */
    protected newGame(): void {
        this.logic.send({ type: 'CLEAR' });
    }

    protected stopLogic(): void {
        this.stopTimers();
        this.logic?.destroy();
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.board.output.on('tap'), (cell) => this.logic.send({ type: 'TOGGLE', number: cell + 1 }));
        this.listen(p.bets.output.on('action'), (id) => {
            if (id === 'BET_DOWN' || id === 'BET_UP') this.logic.send({ type: 'BET_STEP', step: id === 'BET_UP' ? 1 : -1 });
        });
        this.listen(p.actions.output.on('action'), (id) => {
            if (id === 'PLAY') this.logic.send({ type: 'PLAY', drawn: drawNumbers(Math.random) });
            if (id === 'QUICK') this.logic.send({ type: 'QUICK', numbers: drawNumbers(Math.random, this.quickCount()) });
            if (id === 'CLEAR') this.logic.send({ type: 'CLEAR' });
            if (id === 'REFILL') this.logic.send({ type: 'REFILL' });
        });
        const on = <T extends KenoEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('picked', (e) => {
            savePicks(e.picks);
            p.balls.commands.emit('clear');
            p.board.commands.emit('setWinning', []);
            this.showBoard([]);
            this.showPicks();
            this.notify('picked');
        });
        on('played', (e) => {
            this.showWager(e.bet);
            saveBank(BANK_KEY, e.balance);
            this.hideBanner();
            p.balls.commands.emit('clear');
            this.showBoard([]);
            this.drawBalls(e.drawn, e.picks);
        });
        on('paid', (e) => {
            saveBank(BANK_KEY, e.balance);
            p.win.commands.emit('setText', `${t.win} ${chips(e.win)}`);
            p.result.commands.emit('setText', (e.win > 0 ? t.result : t.lost).replace('{hits}', String(e.hits.length)).replace('{picks}', String(e.picks)).replace('{win}', chips(e.win)));
            if (e.multiplier >= 50) this.showBanner({ title: t.bigWin.replace('{multiplier}', times(e.multiplier)), subtitle: `+${chips(e.win)}`, tone: 'success' });
            this.notify('paid', { win: e.win, bet: this.logic.snapshot?.context.bet ?? 0 });
        });
        on('denied', (e) => {
            if (e.reason === 'noPicks') p.result.commands.emit('setText', t.noPicks);
            if (e.reason === 'full') p.result.commands.emit('setText', t.full);
            this.notify('denied');
        });
        on('broke', () => {
            this.showBanner({ title: t.broke, subtitle: t.brokeDetails, tone: 'warning' });
            this.notify('broke');
        });
        on('refilled', (e) => {
            saveBank(BANK_KEY, e.balance);
            this.hideBanner();
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    /** „Случайни“ keeps the ticket's size (5 for an empty one). */
    private quickCount(): number {
        const n = this.logic.snapshot?.context.picks.length ?? 0;
        return n > 0 ? n : 5;
    }

    /** The balls one by one; DONE after the last. */
    private drawBalls(drawn: number[], picks: number[]): void {
        this.stopTimers();
        const t = this.config.texts;
        const shown: number[] = [];
        drawn.forEach((n, i) => {
            this.later(this.config.ballMs * (i + 1), () => {
                shown.push(n);
                const hit = picks.includes(n);
                const hits = shown.filter((b) => picks.includes(b)).length;
                this.p.balls.commands.emit('add', { text: String(n), color: hit ? 0x8a5a00 : undefined });
                this.showBoard(shown);
                this.p.result.commands.emit('setText', t.drawing.replace('{ball}', String(shown.length)).replace('{hits}', String(hits)));
                this.notify('ball', { hit });
            });
        });
        this.later(this.config.ballMs * drawn.length + this.config.settleMs, () => this.logic.send({ type: 'DONE' }));
    }

    private showBoard(drawn: number[]): void {
        const picks = new Set(this.logic.snapshot?.context.picks ?? []);
        const balls = new Set(drawn);
        const states: Record<number, NumberState> = {};
        for (let n = 1; n <= 80; n++) {
            const state: NumberState = picks.has(n) ? (balls.has(n) ? 'hit' : 'picked') : balls.has(n) ? 'drawn' : 'idle';
            if (state !== 'idle') states[n - 1] = state;
        }
        this.p.board.commands.emit('setStates', states);
    }

    /** The count of picks and the pay table of this ticket. */
    private showPicks(): void {
        const t = this.config.texts;
        const picks = this.logic.snapshot?.context.picks.length ?? 0;
        this.p.result.commands.emit('setText', picks ? t.picked.replace('{picks}', String(picks)) : t.pick);
        const table = (PAYS[picks] ?? [])
            .map((m, hits) => (m > 0 ? `${hits}→×${times(m)}` : ''))
            .filter(Boolean)
            .join(' · ');
        this.p.pays.commands.emit('setText', picks ? t.pays.replace('{table}', table) : t.top);
    }

    private showState(): void {
        const s = this.logic.snapshot;
        if (!s) return;
        const t = this.config.texts;
        const phase: KenoPhase = s.hasTag('broke') ? 'broke' : s.hasTag('drawing') ? 'drawing' : 'picking';
        this.notify('phase', phase);
        const ctx = s.context;
        this.p.bank.commands.emit('setBank', ctx.balance);
        this.p.bank.commands.emit('setText', `${t.bank} ${chips(ctx.balance)}`);
        if (ctx.lastWin === null) this.p.win.commands.emit('setText', `${t.win} —`);
        this.p.bets.commands.emit('setLabel', { id: 'BET', label: `${t.bet} ${ctx.bet}` });
        for (const id of ['BET_DOWN', 'BET_UP']) this.p.bets.commands.emit('setEnabled', { id, enabled: phase === 'picking' });
        this.p.board.commands.emit('setEnabled', phase !== 'drawing');
        this.p.actions.commands.emit('showOnly', phase === 'broke' ? ['QUICK', 'REFILL'] : ['QUICK', 'PLAY', 'CLEAR']);
        this.p.actions.commands.emit('setEnabled', { id: 'PLAY', enabled: phase === 'picking' && ctx.picks.length > 0 && ctx.balance >= ctx.bet });
        for (const id of ['QUICK', 'CLEAR']) this.p.actions.commands.emit('setEnabled', { id, enabled: phase !== 'drawing' });
    }

    private later(ms: number, run: () => void): void {
        const timer = setTimeout(() => {
            this.timers = this.timers.filter((t) => t !== timer);
            if (!this.destroyed) run();
        }, ms);
        this.timers.push(timer);
    }

    private stopTimers(): void {
        for (const timer of this.timers) clearTimeout(timer);
        this.timers = [];
    }
}
