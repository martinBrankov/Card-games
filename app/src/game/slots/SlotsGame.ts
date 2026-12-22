import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { chips, loadBank, saveBank } from '../casino-kit/bank';
import { SlotsFactory, type SlotsComponents } from './SlotsFactory';
import type { SlotsLogic } from './SlotsLogic';
import { DEFAULT_SLOTS_CONFIG, type SlotsConfig } from './config';
import { LINE_CHOICES } from './moves';
import { REELS, STRIP_LENGTH, winCells } from './rules';
import type { SlotsEmitted, SlotsPhase } from './types';

export interface SlotsCommands {
    restart: void;
}

export interface SlotsOutput {
    phase: SlotsPhase;
    spun: { bet: number };
    reelStopped: number;
    paid: { win: number; bet: number };
    denied: void;
    broke: void;
}

type Emitted<T extends SlotsEmitted['type']> = Extract<SlotsEmitted, { type: T }>;

const BANK_KEY = 'slots.bank';
/** A win of this many bets is big (a banner). */
const BIG = 20;

/**
 * „Слот“: five reels, three rows, up to ten paylines. The logic takes the bet, turns random stops into the
 * window and pays the lines (≈ 96 % return); the reels only show it. „Авто“ spins ten times; „Стоп“ lands
 * the reels at once. The bank is kept on the device.
 */
export class SlotsGame extends PuzzleGame<SlotsConfig, SlotsCommands, SlotsOutput> {
    private readonly factory: SlotsFactory;
    private logic!: SlotsLogic;
    private autoLeft = 0;
    private autoTimer: ReturnType<typeof setTimeout> | null = null;

    constructor(settings: Settings<SlotsConfig> | undefined, host: GameHost) {
        super('Slots', DEFAULT_SLOTS_CONFIG, settings, host);
        this.factory = new SlotsFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): SlotsComponents {
        return this.parts as SlotsComponents;
    }

    protected screen(): SlotsComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.logic.start({ balance: loadBank(this.host.storage, BANK_KEY), lines: this.linesOf(level) });
        this.p.reels.commands.emit('setGrid', this.logic.snapshot!.context.grid);
        this.showReady();
    }

    protected newGame(level: string): void {
        this.stopAuto();
        this.logic.send({ type: 'SET_LINES', lines: this.linesOf(level) });
    }

    protected stopLogic(): void {
        this.stopAuto();
        this.logic?.destroy();
    }

    private linesOf(level: string): number {
        const n = Number(level);
        return LINE_CHOICES.includes(n) ? n : 10;
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.bets.output.on('action'), (id) => {
            if (id === 'BET_DOWN' || id === 'BET_UP') this.logic.send({ type: 'BET_STEP', step: id === 'BET_UP' ? 1 : -1 });
        });
        this.listen(p.spins.output.on('action'), (id) => {
            if (id === 'SPIN') return this.logic.snapshot?.hasTag('spinning') ? this.hurry() : this.spin();
            if (id === 'AUTO') return this.autoLeft > 0 ? this.stopAuto() : this.startAuto();
            if (id === 'REFILL') this.logic.send({ type: 'REFILL' });
        });
        this.listen(p.reels.output.on('reelStopped'), (reel) => this.notify('reelStopped', reel));
        this.listen(p.reels.output.on('stopped'), () => this.logic.send({ type: 'SETTLED' }));
        const on = <T extends SlotsEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('spun', (e) => {
            this.showWager(e.bet);
            saveBank(this.host.storage, BANK_KEY, e.balance);
            this.hideBanner();
            p.result.commands.emit('setText', '');
            p.reels.commands.emit('spin', { grid: e.grid });
            this.notify('spun', { bet: e.bet });
        });
        on('paid', (e) => {
            saveBank(this.host.storage, BANK_KEY, e.balance);
            p.win.commands.emit('setText', `${t.win} ${chips(e.win)}`);
            p.reels.commands.emit('showWins', e.wins.map((w) => ({ cells: winCells(w) })));
            const first = e.wins[0];
            const text = !first
                ? t.noWin
                : e.wins.length === 1
                  ? t.lineWin.replace('{line}', String(first.line + 1)).replace('{count}', String(first.count)).replace('{symbol}', t.symbols[first.symbol]).replace('{win}', chips(e.win))
                  : t.manyWins.replace('{lines}', String(e.wins.length)).replace('{win}', chips(e.win));
            p.result.commands.emit('setText', text);
            const bet = this.logic.snapshot?.context.bet ?? 1;
            if (e.win >= bet * BIG) this.showBanner({ title: t.bigWin, subtitle: `+${chips(e.win)}`, tone: 'success' });
            this.notify('paid', { win: e.win, bet });
            this.nextAuto();
        });
        on('denied', () => {
            this.stopAuto();
            this.notify('denied');
        });
        on('linesChanged', () => this.showReady());
        on('betChanged', () => this.showReady());
        on('broke', () => {
            this.stopAuto();
            this.showBanner({ title: t.broke, subtitle: t.brokeDetails, tone: 'warning' });
            this.notify('broke');
        });
        on('refilled', (e) => {
            saveBank(this.host.storage, BANK_KEY, e.balance);
            this.hideBanner();
            this.showReady();
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    private spin(): void {
        const stops = Array.from({ length: REELS }, () => Math.floor(Math.random() * STRIP_LENGTH));
        this.logic.send({ type: 'SPIN', stops });
    }

    private hurry(): void {
        this.p.reels.commands.emit('hurry');
    }

    private startAuto(): void {
        this.autoLeft = this.config.auto.spins;
        this.showState();
        if (this.logic.snapshot?.hasTag('ready')) this.autoSpin();
    }

    private autoSpin(): void {
        if (this.autoLeft <= 0) return;
        this.autoLeft--;
        this.spin();
        this.showState();
    }

    /** After a win is shown, the next auto spin (if any are left). */
    private nextAuto(): void {
        if (this.autoLeft <= 0) return this.showState();
        if (this.autoTimer) clearTimeout(this.autoTimer);
        this.autoTimer = setTimeout(() => {
            this.autoTimer = null;
            if (!this.destroyed) this.autoSpin();
        }, this.config.auto.pauseMs);
    }

    private stopAuto(): void {
        if (this.autoTimer) clearTimeout(this.autoTimer);
        this.autoTimer = null;
        this.autoLeft = 0;
        if (this.logic?.snapshot) this.showState();
    }

    private showReady(): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx) return;
        this.p.result.commands.emit('setText', this.config.texts.ready.replace('{lines}', String(ctx.lines)).replace('{each}', chips(ctx.bet / ctx.lines)));
    }

    private showState(): void {
        const s = this.logic.snapshot;
        if (!s) return;
        const t = this.config.texts;
        const phase: SlotsPhase = s.hasTag('broke') ? 'broke' : s.hasTag('spinning') ? 'spinning' : 'ready';
        this.notify('phase', phase);
        const ctx = s.context;
        const auto = this.autoLeft > 0;
        this.p.bank.commands.emit('setBank', ctx.balance);
        this.p.bank.commands.emit('setText', `${t.bank} ${chips(ctx.balance)}`);
        if (ctx.lastWin === null) this.p.win.commands.emit('setText', `${t.win} —`);
        this.p.bets.commands.emit('setLabel', { id: 'BET', label: `${t.bet} ${ctx.bet}` });
        for (const id of ['BET_DOWN', 'BET_UP']) this.p.bets.commands.emit('setEnabled', { id, enabled: phase === 'ready' && !auto });
        this.p.spins.commands.emit('showOnly', phase === 'broke' ? ['REFILL'] : ['SPIN', 'AUTO']);
        this.p.spins.commands.emit('setLabel', { id: 'SPIN', label: phase === 'spinning' ? t.stop : t.spin });
        this.p.spins.commands.emit('setLabel', { id: 'AUTO', label: auto ? `${t.stop} (${this.autoLeft})` : t.auto });
        this.p.spins.commands.emit('setEnabled', { id: 'SPIN', enabled: (phase === 'ready' && !auto && ctx.balance >= ctx.bet) || phase === 'spinning' });
    }
}
