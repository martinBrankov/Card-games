import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { chips, loadBank, saveBank } from '../casino-kit/bank';
import { SicBoFactory, type SicBoComponents } from './SicBoFactory';
import type { SicBoLogic } from './SicBoLogic';
import { DEFAULT_SIC_BO_CONFIG, type SicBoConfig } from './config';
import { staked } from './moves';
import { BET_IDS, isTriple, NUMBER_BETS, type BetId } from './rules';
import type { SicBoEmitted, SicBoPhase } from './types';

export interface SicBoCommands {
    restart: void;
}

export interface SicBoOutput {
    phase: SicBoPhase;
    rolled: { won: boolean };
    toggled: void;
    denied: void;
}

type Emitted<T extends SicBoEmitted['type']> = Extract<SicBoEmitted, { type: T }>;

const BANK_KEY = 'sic-bo.bank';
/** A win of this many stakes is big (a banner). */
const BIG = 15;
const die = () => 1 + Math.floor(Math.random() * 6);
const MAINS: readonly BetId[] = ['small', 'big', 'triple'];

/**
 * „Сик бо“: three dice; bets on small / big, the numbers 1 – 6 and any triple stay on until taken off, each staked
 * at every roll. The bank is kept on the device.
 */
export class SicBoGame extends PuzzleGame<SicBoConfig, SicBoCommands, SicBoOutput> {
    private readonly factory: SicBoFactory;
    private logic!: SicBoLogic;
    private pendingRoll: Emitted<'rolled'> | null = null;

    constructor(settings: Settings<SicBoConfig> | undefined, host: GameHost) {
        super('SicBo', DEFAULT_SIC_BO_CONFIG, settings, host);
        this.factory = new SicBoFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): SicBoComponents {
        return this.parts as SicBoComponents;
    }

    protected screen(): SicBoComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(): void {
        this.logic.start({ balance: loadBank(this.host.storage, BANK_KEY) });
        this.p.dice.commands.emit('show', { values: [1, 3, 5] });
        this.showIdle();
        this.showState();
    }

    protected newGame(): void {
        if (this.pendingRoll) {
            this.p.dice.commands.emit('show', { values: this.pendingRoll.dice });
            this.pendingRoll = null;
            this.showState();
        }
        this.logic.send({ type: 'CLEAR' });
        this.showIdle();
    }

    protected stopLogic(): void {
        this.logic?.destroy();
    }

    private showIdle(): void {
        const ctx = this.logic.snapshot?.context;
        this.p.result.commands.emit('setText', this.config.texts.idle.replace('{n}', chips(ctx ? staked(ctx) : 0)));
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        const toggle = (id: string) => {
            if (this.pendingRoll || !BET_IDS.includes(id as BetId)) return;
            this.logic.send({ type: 'TOGGLE', bet: id as BetId });
            this.showIdle();
            this.notify('toggled');
        };
        this.listen(p.mains.output.on('action'), toggle);
        this.listen(p.numbers.output.on('action'), toggle);
        this.listen(p.sizes.output.on('action'), (id) => {
            if (this.pendingRoll) return;
            if (id === 'BET_DOWN' || id === 'BET_UP') this.logic.send({ type: 'BET_STEP', step: id === 'BET_UP' ? 1 : -1 });
            this.showIdle();
        });
        this.listen(p.actions.output.on('action'), (id) => {
            if (this.pendingRoll) return;
            if (id === 'ROLL') this.logic.send({ type: 'ROLL', dice: [die(), die(), die()] });
            if (id === 'CLEAR') {
                this.logic.send({ type: 'CLEAR' });
                this.showIdle();
            }
            if (id === 'REFILL') this.logic.send({ type: 'REFILL' });
        });
        const on = <T extends SicBoEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('rolled', (e) => {
            this.showWager(e.staked);
            saveBank(this.host.storage, BANK_KEY, e.balance);
            this.hideBanner();
            // Persist the bet immediately, reveal the result when all dice have settled.
            this.pendingRoll = e;
            p.result.commands.emit('setText', '');
            p.actions.commands.emit('setEnabled', { id: 'ROLL', enabled: false });
            p.dice.commands.emit('show', { values: e.dice, roll: true });
        });
        this.listen(p.dice.output.on('landed'), () => {
            const e = this.pendingRoll;
            if (!e) return;
            this.pendingRoll = null;
            this.showState();
            if (this.logic.snapshot?.hasTag('broke')) this.showBanner({ title: t.broke, subtitle: t.brokeDetails, tone: 'warning' });
            const sum = e.dice.reduce((a, b) => a + b, 0);
            const result = (e.returned > 0 ? t.won : t.lost).replace('{n}', chips(e.returned)).replace('{s}', chips(e.staked));
            p.result.commands.emit('setText', t.rolled.replace('{dice}', e.dice.join(' ')).replace('{sum}', String(sum)).replace('{result}', isTriple(e.dice) ? `${t.triple} ${result}` : result));
            const unit = this.logic.snapshot?.context.unit ?? 1;
            if (e.returned - e.staked >= unit * BIG) this.showBanner({ title: t.bigWin, subtitle: `+${chips(e.returned - e.staked)}`, tone: 'success' });
            this.notify('rolled', { won: e.returned > e.staked });
        });
        on('denied', (e) => {
            p.result.commands.emit('setText', e.reason === 'noBet' ? t.noBet : t.denied);
            this.notify('denied');
        });
        on('refilled', (e) => {
            saveBank(this.host.storage, BANK_KEY, e.balance);
            this.hideBanner();
            this.showIdle();
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    /** The plates, the bets (✓ when on), the stake and the buttons. */
    private showState(): void {
        const s = this.logic?.snapshot;
        if (!s || this.pendingRoll) return;
        const ctx = s.context;
        const p = this.p;
        const t = this.config.texts;
        const phase: SicBoPhase = s.hasTag('broke') ? 'broke' : 'betting';
        this.notify('phase', phase);
        p.bank.commands.emit('setBank', ctx.balance);
        p.bank.commands.emit('setText', `${t.bank} ${chips(ctx.balance)}`);
        p.win.commands.emit('setText', `${t.win} ${chips(ctx.lastWin ?? 0)}`);
        for (const bet of MAINS) p.mains.commands.emit('setLabel', { id: bet, label: ctx.placed.includes(bet) ? `✓ ${t.bets[bet]}` : t.bets[bet] });
        for (const bet of NUMBER_BETS) p.numbers.commands.emit('setLabel', { id: bet, label: ctx.placed.includes(bet) ? `✓${t.bets[bet]}` : t.bets[bet] });
        p.sizes.commands.emit('setLabel', { id: 'BET', label: `${t.bet} ${chips(ctx.unit)}` });
        p.actions.commands.emit('setEnabled', { id: 'ROLL', enabled: true });
        p.actions.commands.emit('showOnly', phase === 'broke' ? ['REFILL'] : ['ROLL', 'CLEAR']);
        p.actions.commands.emit('setEnabled', { id: 'CLEAR', enabled: ctx.placed.length > 0 });
    }
}
