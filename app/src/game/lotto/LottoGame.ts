import type { Modal, NumberState, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { chips, loadBank, saveBank, times } from '../casino-kit/bank';
import { LottoFactory, type LottoComponents } from './LottoFactory';
import type { LottoLogic } from './LottoLogic';
import { DEFAULT_LOTTO_CONFIG, type LottoConfig } from './config';
import { NUMBERS, PAYS, PICKS, drawNumbers } from './rules';
import type { LottoEmitted, LottoPhase } from './types';

export interface LottoCommands {
    restart: void;
}

export interface LottoOutput {
    phase: LottoPhase;
    picked: void;
    ball: { hit: boolean };
    paid: { win: number; bet: number };
    denied: void;
    broke: void;
}

type Emitted<T extends LottoEmitted['type']> = Extract<LottoEmitted, { type: T }>;

const BANK_KEY = 'lotto.bank';
const PICKS_KEY = 'lotto.picks';
/** The text colour of a ball that is on the ticket, and of the bonus ball. */
const HIT_COLOR = 0x8a5a00;
const BONUS_COLOR = 0xa01818;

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
 * „Лото 6 от 49“: a ticket of 6 of 49 numbers; 6 balls and a bonus ball come one by one, the hits light up
 * gold and pay by the prize table (≈ 86 % return). The logic takes the bet and pays; the game draws the
 * balls and shows them. The ticket and the bank are kept on the device.
 */
export class LottoGame extends PuzzleGame<LottoConfig, LottoCommands, LottoOutput> {
    private readonly factory: LottoFactory;
    private logic!: LottoLogic;
    private timers: ReturnType<typeof setTimeout>[] = [];

    constructor(settings: Settings<LottoConfig> | undefined, host: GameHost) {
        super('Lotto', DEFAULT_LOTTO_CONFIG, settings, host);
        this.factory = new LottoFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): LottoComponents {
        return this.parts as LottoComponents;
    }

    protected screen(): LottoComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(): void {
        this.logic.start({ balance: loadBank(BANK_KEY), picks: loadPicks() });
        this.showBoard([], null);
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
            if (id === 'QUICK') this.logic.send({ type: 'QUICK', numbers: drawNumbers(Math.random, NUMBERS) });
            if (id === 'CLEAR') this.logic.send({ type: 'CLEAR' });
            if (id === 'REFILL') this.logic.send({ type: 'REFILL' });
        });
        const on = <T extends LottoEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('picked', (e) => {
            savePicks(e.picks);
            p.balls.commands.emit('clear');
            this.showBoard([], null);
            this.showPicks();
            this.notify('picked');
        });
        on('played', (e) => {
            this.showWager(e.bet);
            saveBank(BANK_KEY, e.balance);
            this.hideBanner();
            p.balls.commands.emit('clear');
            this.showBoard([], null);
            this.drawBalls(e.drawn, e.bonus, e.picks);
        });
        on('paid', (e) => {
            saveBank(BANK_KEY, e.balance);
            p.win.commands.emit('setText', `${t.win} ${chips(e.win)}`);
            const hits = String(e.hits.length);
            const bonus = e.prize === 'fiveBonus' ? t.bonusHit : '';
            p.result.commands.emit('setText', (e.win > 0 ? t.result : t.lost).replace('{hits}', hits).replace('{bonus}', bonus).replace('{win}', chips(e.win)));
            const multiplier = e.prize ? PAYS[e.prize] : 0;
            if (multiplier >= 250) this.showBanner({ title: t.bigWin.replace('{multiplier}', times(multiplier)), subtitle: `+${chips(e.win)}`, tone: 'success' });
            this.notify('paid', { win: e.win, bet: this.logic.snapshot?.context.bet ?? 0 });
        });
        on('denied', (e) => {
            if (e.reason === 'notSix') p.result.commands.emit('setText', t.notSix);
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

    /** The 6 balls one by one, then the bonus after a pause; DONE after it. */
    private drawBalls(drawn: number[], bonus: number, picks: number[]): void {
        this.stopTimers();
        const t = this.config.texts;
        const { ballMs, bonusMs, settleMs } = this.config;
        const shown: number[] = [];
        const hitsSoFar = () => shown.filter((b) => picks.includes(b)).length;
        drawn.forEach((n, i) => {
            this.later(ballMs * (i + 1), () => {
                shown.push(n);
                const hit = picks.includes(n);
                this.p.balls.commands.emit('add', { text: String(n), color: hit ? HIT_COLOR : undefined });
                this.showBoard(shown, null);
                this.p.result.commands.emit('setText', t.drawing.replace('{ball}', String(shown.length)).replace('{hits}', String(hitsSoFar())));
                this.notify('ball', { hit });
            });
        });
        const bonusAt = ballMs * drawn.length + bonusMs;
        this.later(bonusAt, () => {
            const hit = picks.includes(bonus);
            this.p.balls.commands.emit('add', { text: String(bonus), color: BONUS_COLOR });
            this.showBoard(shown, bonus);
            this.p.result.commands.emit('setText', t.bonus.replace('{bonus}', String(bonus)).replace('{hits}', String(hitsSoFar())));
            this.notify('ball', { hit });
        });
        this.later(bonusAt + settleMs, () => this.logic.send({ type: 'DONE' }));
    }

    /** Ticket numbers gold, drawn numbers ringed; the bonus is ringed (or gold, if it is on the ticket). */
    private showBoard(drawn: number[], bonus: number | null): void {
        const picks = new Set(this.logic.snapshot?.context.picks ?? []);
        const balls = new Set(drawn);
        if (bonus !== null) balls.add(bonus);
        const states: Record<number, NumberState> = {};
        for (let n = 1; n <= NUMBERS; n++) {
            const state: NumberState = picks.has(n) ? (balls.has(n) ? 'hit' : 'picked') : balls.has(n) ? 'drawn' : 'idle';
            if (state !== 'idle') states[n - 1] = state;
        }
        this.p.board.commands.emit('setStates', states);
    }

    private showPicks(): void {
        const t = this.config.texts;
        const picks = this.logic.snapshot?.context.picks.length ?? 0;
        this.p.result.commands.emit('setText', picks === PICKS ? t.ready : picks ? t.picked.replace('{picks}', String(picks)) : t.pick);
    }

    private showState(): void {
        const s = this.logic.snapshot;
        if (!s) return;
        const t = this.config.texts;
        const phase: LottoPhase = s.hasTag('broke') ? 'broke' : s.hasTag('drawing') ? 'drawing' : 'picking';
        this.notify('phase', phase);
        const ctx = s.context;
        this.p.bank.commands.emit('setBank', ctx.balance);
        this.p.bank.commands.emit('setText', `${t.bank} ${chips(ctx.balance)}`);
        if (ctx.lastWin === null) this.p.win.commands.emit('setText', `${t.win} —`);
        this.p.bets.commands.emit('setLabel', { id: 'BET', label: `${t.bet} ${ctx.bet}` });
        for (const id of ['BET_DOWN', 'BET_UP']) this.p.bets.commands.emit('setEnabled', { id, enabled: phase === 'picking' });
        this.p.board.commands.emit('setEnabled', phase !== 'drawing');
        this.p.actions.commands.emit('showOnly', phase === 'broke' ? ['QUICK', 'REFILL'] : ['QUICK', 'PLAY', 'CLEAR']);
        this.p.actions.commands.emit('setEnabled', { id: 'PLAY', enabled: phase === 'picking' && ctx.picks.length === PICKS && ctx.balance >= ctx.bet });
        this.p.actions.commands.emit('setEnabled', { id: 'QUICK', enabled: phase !== 'drawing' && ctx.picks.length < PICKS });
        this.p.actions.commands.emit('setEnabled', { id: 'CLEAR', enabled: phase !== 'drawing' && ctx.picks.length > 0 });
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
