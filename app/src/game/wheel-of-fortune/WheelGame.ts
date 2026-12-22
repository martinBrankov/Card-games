import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { chips, loadBank, saveBank, times } from '../casino-kit/bank';
import { WheelFactory, sectorLook, type WheelComponents } from './WheelFactory';
import type { WheelLogic } from './WheelLogic';
import { DEFAULT_WHEEL_CONFIG, type WheelConfig } from './config';
import { RISKS, SECTORS, type WheelRisk } from './rules';
import type { WheelEmitted, WheelPhase } from './types';

export interface WheelCommands {
    restart: void;
}

export interface WheelOutput {
    phase: WheelPhase;
    spun: { bet: number };
    tick: void;
    paid: { multiplier: number; win: number };
    denied: void;
    broke: void;
}

type Emitted<T extends WheelEmitted['type']> = Extract<WheelEmitted, { type: T }>;

const BANK_KEY = 'wheel-of-fortune.bank';

/**
 * „Колело на късмета“: bet, spin the wheel, win the bet × the sector under the pointer. Three wheels (the
 * risks of the menu) with ≈ 96 % return. The logic picks the sector from a roll and keeps the bank (kept on
 * the device); the wheel only turns to it.
 */
export class WheelGame extends PuzzleGame<WheelConfig, WheelCommands, WheelOutput> {
    private readonly factory: WheelFactory;
    private logic!: WheelLogic;

    constructor(settings: Settings<WheelConfig> | undefined, host: GameHost) {
        super('WheelOfFortune', DEFAULT_WHEEL_CONFIG, settings, host);
        this.factory = new WheelFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): WheelComponents {
        return this.parts as WheelComponents;
    }

    protected screen(): WheelComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.logic.start({ balance: loadBank(this.host.storage, BANK_KEY), risk: this.riskOf(level) });
        this.showSectors();
    }

    protected newGame(level: string): void {
        this.logic.send({ type: 'SET_RISK', risk: this.riskOf(level) });
    }

    protected stopLogic(): void {
        this.logic?.destroy();
    }

    private riskOf(level: string): WheelRisk {
        return (RISKS as readonly string[]).includes(level) ? (level as WheelRisk) : 'medium';
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.bets.output.on('action'), (id) => {
            if (id === 'BET_DOWN' || id === 'BET_UP') this.logic.send({ type: 'BET_STEP', step: id === 'BET_UP' ? 1 : -1 });
        });
        this.listen(p.spins.output.on('action'), (id) => {
            if (id === 'SPIN') this.logic.send({ type: 'SPIN', roll: Math.random() });
            if (id === 'REFILL') this.logic.send({ type: 'REFILL' });
        });
        this.listen(p.wheel.output.on('tick'), () => this.notify('tick'));
        this.listen(p.wheel.output.on('stopped'), () => this.logic.send({ type: 'SETTLED' }));
        const on = <T extends WheelEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('spun', (e) => {
            this.showWager(e.bet);
            saveBank(this.host.storage, BANK_KEY, e.balance);
            this.hideBanner();
            p.result.commands.emit('setText', t.spinning);
            p.wheel.commands.emit('spin', { index: e.sector, ms: this.config.spinMs });
            this.notify('spun', { bet: e.bet });
        });
        on('paid', (e) => {
            saveBank(this.host.storage, BANK_KEY, e.balance);
            p.wheel.commands.emit('highlight', e.sector);
            p.result.commands.emit('setText', e.win > 0 ? t.won.replace('{multiplier}', times(e.multiplier)).replace('{win}', chips(e.win)) : t.lost);
            p.win.commands.emit('setText', `${t.win} ${chips(e.win)}`);
            if (e.multiplier >= 2) p.wheel.commands.emit('celebrate');
            if (e.multiplier >= 5) this.showBanner({ title: t.bigWin.replace('{multiplier}', times(e.multiplier)), subtitle: `+${chips(e.win)}`, tone: 'success' });
            this.notify('paid', { multiplier: e.multiplier, win: e.win });
        });
        on('denied', () => this.notify('denied'));
        on('riskChanged', () => this.showSectors());
        on('broke', () => {
            this.showBanner({ title: t.broke, subtitle: t.brokeDetails, tone: 'warning' });
            this.notify('broke');
        });
        on('refilled', (e) => {
            saveBank(this.host.storage, BANK_KEY, e.balance);
            this.hideBanner();
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    private showSectors(): void {
        const risk = this.logic.snapshot?.context.risk ?? 'medium';
        this.p.wheel.commands.emit('setSectors', SECTORS[risk].map(sectorLook));
        this.p.wheel.commands.emit('highlight', null);
        this.p.result.commands.emit('setText', this.config.texts.ready);
    }

    private showState(): void {
        const s = this.logic.snapshot;
        if (!s) return;
        const t = this.config.texts;
        const phase: WheelPhase = s.hasTag('broke') ? 'broke' : s.hasTag('spinning') ? 'spinning' : 'ready';
        this.notify('phase', phase);
        const ctx = s.context;
        this.p.bank.commands.emit('setBank', ctx.balance);
        this.p.bank.commands.emit('setText', `${t.bank} ${chips(ctx.balance)}`);
        if (ctx.lastWin === null) this.p.win.commands.emit('setText', `${t.win} —`);
        this.p.bets.commands.emit('setLabel', { id: 'BET', label: `${t.bet} ${ctx.bet}` });
        for (const id of ['BET_DOWN', 'BET_UP']) this.p.bets.commands.emit('setEnabled', { id, enabled: phase === 'ready' });
        this.p.spins.commands.emit('showOnly', phase === 'broke' ? ['REFILL'] : ['SPIN']);
        this.p.spins.commands.emit('setEnabled', { id: 'SPIN', enabled: phase === 'ready' && ctx.balance >= ctx.bet });
    }
}
