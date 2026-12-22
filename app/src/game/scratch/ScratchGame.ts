import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { chips, loadBank, saveBank, times } from '../casino-kit/bank';
import { ScratchFactory, type ScratchComponents } from './ScratchFactory';
import type { ScratchLogic } from './ScratchLogic';
import { DEFAULT_SCRATCH_CONFIG, type ScratchConfig } from './config';
import { printTicket } from './rules';
import type { ScratchEmitted, ScratchPhase } from './types';

export interface ScratchCommands {
    restart: void;
}

export interface ScratchOutput {
    phase: ScratchPhase;
    bought: void;
    revealed: void;
    paid: { win: number; bet: number };
    denied: void;
    broke: void;
}

type Emitted<T extends ScratchEmitted['type']> = Extract<ScratchEmitted, { type: T }>;

const BANK_KEY = 'scratch.bank';

/**
 * „Скратч“: buy a ticket, scratch the silver foil off six cells with a finger; three of a kind win (×2 …
 * ×50 the price). The game prints the ticket, the logic takes the price and pays once every cell is open.
 */
export class ScratchGame extends PuzzleGame<ScratchConfig, ScratchCommands, ScratchOutput> {
    private readonly factory: ScratchFactory;
    private logic!: ScratchLogic;
    private open = 0;

    constructor(settings: Settings<ScratchConfig> | undefined, host: GameHost) {
        super('Scratch', DEFAULT_SCRATCH_CONFIG, settings, host);
        this.factory = new ScratchFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): ScratchComponents {
        return this.parts as ScratchComponents;
    }

    protected screen(): ScratchComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(): void {
        this.logic.start({ balance: loadBank(this.host.storage, BANK_KEY) });
        // a sealed ticket to look at until one is bought
        this.p.card.commands.emit('cover', printTicket(Math.random).map((s) => this.factory.symbol(s)));
        this.p.card.commands.emit('setEnabled', false);
    }

    /** A new ticket = buy one (when nothing is being scratched). */
    protected newGame(): void {
        if (this.logic.snapshot?.hasTag('ready')) this.logic.send({ type: 'BUY', ticket: printTicket(Math.random) });
    }

    protected stopLogic(): void {
        this.logic?.destroy();
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.bets.output.on('action'), (id) => {
            if (id === 'BET_DOWN' || id === 'BET_UP') this.logic.send({ type: 'BET_STEP', step: id === 'BET_UP' ? 1 : -1 });
        });
        this.listen(p.actions.output.on('action'), (id) => {
            if (id === 'BUY') this.logic.send({ type: 'BUY', ticket: printTicket(Math.random) });
            if (id === 'REVEAL') p.card.commands.emit('revealAll');
            if (id === 'REFILL') this.logic.send({ type: 'REFILL' });
        });
        this.listen(p.card.output.on('revealed'), () => {
            this.open++;
            if (this.logic.snapshot?.hasTag('scratching')) p.result.commands.emit('setText', t.scratch.replace('{open}', String(this.open)));
            this.notify('revealed');
        });
        this.listen(p.card.output.on('done'), () => this.logic.send({ type: 'DONE' }));
        const on = <T extends ScratchEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('bought', (e) => {
            this.showWager(e.bet);
            saveBank(this.host.storage, BANK_KEY, e.balance);
            this.hideBanner();
            this.open = 0;
            p.card.commands.emit('cover', e.ticket.map((s) => this.factory.symbol(s)));
            p.card.commands.emit('setEnabled', true);
            p.result.commands.emit('setText', t.scratch.replace('{open}', '0'));
            this.notify('bought');
        });
        on('paid', (e) => {
            saveBank(this.host.storage, BANK_KEY, e.balance);
            p.card.commands.emit('setEnabled', false);
            p.card.commands.emit('highlight', e.cells);
            p.win.commands.emit('setText', `${t.win} ${chips(e.win)}`);
            p.result.commands.emit('setText', e.symbol === null ? t.lost : t.won.replace('{symbol}', t.symbols[e.symbol]).replace('{multiplier}', times(e.multiplier)).replace('{win}', chips(e.win)));
            if (e.multiplier >= 10) this.showBanner({ title: t.bigWin.replace('{multiplier}', times(e.multiplier)), subtitle: `+${chips(e.win)}`, tone: 'success' });
            this.notify('paid', { win: e.win, bet: this.logic.snapshot?.context.bet ?? 0 });
        });
        on('denied', () => this.notify('denied'));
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

    private showState(): void {
        const s = this.logic.snapshot;
        if (!s) return;
        const t = this.config.texts;
        const phase: ScratchPhase = s.hasTag('broke') ? 'broke' : s.hasTag('scratching') ? 'scratching' : 'ready';
        this.notify('phase', phase);
        const ctx = s.context;
        this.p.bank.commands.emit('setBank', ctx.balance);
        this.p.bank.commands.emit('setText', `${t.bank} ${chips(ctx.balance)}`);
        if (ctx.lastWin === null) this.p.win.commands.emit('setText', `${t.win} —`);
        this.p.bets.commands.emit('setLabel', { id: 'BET', label: `${t.price} ${ctx.bet}` });
        for (const id of ['BET_DOWN', 'BET_UP']) this.p.bets.commands.emit('setEnabled', { id, enabled: phase === 'ready' });
        this.p.actions.commands.emit('showOnly', phase === 'broke' ? ['REFILL'] : phase === 'scratching' ? ['REVEAL'] : ['BUY']);
        this.p.actions.commands.emit('setEnabled', { id: 'BUY', enabled: phase === 'ready' && ctx.balance >= ctx.bet });
    }
}
