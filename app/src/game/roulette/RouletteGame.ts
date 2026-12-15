import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { chips, loadBank, saveBank } from '../casino-kit/bank';
import { RouletteFactory, type RouletteComponents } from './RouletteFactory';
import type { RouletteLogic } from './RouletteLogic';
import { DEFAULT_ROULETTE_CONFIG, type RouletteConfig } from './config';
import { staked } from './moves';
import { WHEEL_ORDER, colorOf } from './rules';
import type { RouletteEmitted, RoulettePhase } from './types';

export interface RouletteCommands {
    restart: void;
}

export interface RouletteOutput {
    phase: RoulettePhase;
    placed: void;
    spun: void;
    paid: { win: number; stake: number };
    denied: void;
    broke: void;
}

type Emitted<T extends RouletteEmitted['type']> = Extract<RouletteEmitted, { type: T }>;

const BANK_KEY = 'roulette.bank';

/**
 * „Рулетка“: European roulette – chips on the table (numbers, columns, dozens, the even-money bets), the
 * wheel turns, the ball runs the other way and drops into the number; the winning spots light up and the
 * marker stands on the number. The logic picks the number and pays; the wheel and the table only show it.
 */
export class RouletteGame extends PuzzleGame<RouletteConfig, RouletteCommands, RouletteOutput> {
    private readonly factory: RouletteFactory;
    private logic!: RouletteLogic;

    constructor(settings: Settings<RouletteConfig> | undefined, host: GameHost) {
        super('Roulette', DEFAULT_ROULETTE_CONFIG, settings, host);
        this.factory = new RouletteFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): RouletteComponents {
        return this.parts as RouletteComponents;
    }

    protected screen(): RouletteComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(): void {
        this.logic.start({ balance: loadBank(BANK_KEY) });
    }

    /** A new game: the chips on the table go back to the bank. */
    protected newGame(): void {
        this.logic.send({ type: 'CLEAR' });
    }

    protected stopLogic(): void {
        this.logic?.destroy();
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.table.output.on('tap'), (spot) => this.logic.send({ type: 'PLACE', spot }));
        this.listen(p.chips.output.on('action'), (id) => {
            if (id === 'CHIP_DOWN' || id === 'CHIP_UP') this.logic.send({ type: 'CHIP_STEP', step: id === 'CHIP_UP' ? 1 : -1 });
        });
        this.listen(p.actions.output.on('action'), (id) => {
            if (id === 'SPIN') this.logic.send({ type: 'SPIN', roll: Math.random() });
            if (id === 'CLEAR') this.logic.send({ type: 'CLEAR' });
            if (id === 'REBET') this.logic.send({ type: 'REBET' });
            if (id === 'REFILL') this.logic.send({ type: 'REFILL' });
        });
        this.listen(p.wheel.output.on('stopped'), () => this.logic.send({ type: 'SETTLED' }));
        const on = <T extends RouletteEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('placed', (e) => {
            this.showWager(this.logic.snapshot?.context.chip ?? 0);
            p.table.commands.emit('setWinners', []);
            p.table.commands.emit('setDolly', null);
            p.table.commands.emit('setChips', e.bets);
            p.result.commands.emit('setText', t.place);
            this.notify('placed');
        });
        on('cleared', () => {
            p.table.commands.emit('setChips', {});
            p.result.commands.emit('setText', t.place);
        });
        on('spun', (e) => {
            this.hideBanner();
            p.table.commands.emit('setDolly', null);
            p.result.commands.emit('setText', t.spinning);
            p.wheel.commands.emit('spin', { index: WHEEL_ORDER.indexOf(e.number), ms: this.config.spinMs, turns: 3 });
            this.notify('spun');
        });
        on('paid', (e) => {
            saveBank(BANK_KEY, e.balance);
            const color = t.colors[colorOf(e.number)];
            p.table.commands.emit('setDolly', `n${e.number}`);
            p.table.commands.emit('setWinners', e.winners);
            p.table.commands.emit('setChips', Object.fromEntries(e.winners.map((spot) => [spot, this.logic.snapshot?.context.lastBets[spot] ?? 0])));
            p.wheel.commands.emit('highlight', WHEEL_ORDER.indexOf(e.number));
            p.result.commands.emit('setText', (e.win > 0 ? t.result : t.lost).replace('{number}', String(e.number)).replace('{color}', color).replace('{win}', chips(e.win)));
            p.win.commands.emit('setText', `${t.win} ${chips(e.win)}`);
            if (e.win > 0) p.wheel.commands.emit('celebrate');
            if (e.winners.some((s) => s.startsWith('n'))) this.showBanner({ title: t.bigWin.replace('{win}', chips(e.win)), subtitle: `${e.number} · ${color}`, tone: 'success' });
            this.notify('paid', { win: e.win, stake: e.stake });
        });
        on('denied', (e) => {
            if (e.reason === 'empty') p.result.commands.emit('setText', t.empty);
            if (e.reason === 'limit') p.result.commands.emit('setText', t.limit);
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

    private showState(): void {
        const s = this.logic.snapshot;
        if (!s) return;
        const t = this.config.texts;
        const phase: RoulettePhase = s.hasTag('broke') ? 'broke' : s.hasTag('spinning') ? 'spinning' : 'betting';
        this.notify('phase', phase);
        const ctx = s.context;
        const stake = staked(ctx.bets);
        saveBank(BANK_KEY, ctx.balance + stake);
        this.p.bank.commands.emit('setBank', ctx.balance);
        this.p.bank.commands.emit('setText', `${t.bank} ${chips(ctx.balance)}`);
        this.p.stake.commands.emit('setText', `${t.bet} ${chips(stake)}`);
        if (ctx.lastWin === null) this.p.win.commands.emit('setText', `${t.win} —`);
        this.p.chips.commands.emit('setLabel', { id: 'CHIP', label: `${t.chip} ${ctx.chip}` });
        this.p.table.commands.emit('setEnabled', phase === 'betting');
        this.p.actions.commands.emit('showOnly', phase === 'broke' ? ['REFILL'] : ['CLEAR', 'SPIN', 'REBET']);
        this.p.actions.commands.emit('setEnabled', { id: 'SPIN', enabled: phase === 'betting' && stake > 0 });
        this.p.actions.commands.emit('setEnabled', { id: 'CLEAR', enabled: phase === 'betting' && stake > 0 });
        this.p.actions.commands.emit('setEnabled', { id: 'REBET', enabled: phase === 'betting' && staked(ctx.lastBets) > 0 });
    }
}
