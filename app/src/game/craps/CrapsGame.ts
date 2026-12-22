import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { chips, loadBank, saveBank } from '../casino-kit/bank';
import { CrapsFactory, type CrapsComponents } from './CrapsFactory';
import type { CrapsLogic } from './CrapsLogic';
import { DEFAULT_CRAPS_CONFIG, type CrapsConfig } from './config';
import type { BetKind } from './rules';
import type { CrapsEmitted, CrapsPhase } from './types';

export interface CrapsCommands {
    restart: void;
}

export interface CrapsOutput {
    phase: CrapsPhase;
    rolled: { won: boolean };
    toggled: void;
    denied: void;
}

type Emitted<T extends CrapsEmitted['type']> = Extract<CrapsEmitted, { type: T }>;

const BANK_KEY = 'craps.bank';
const BETS: readonly BetKind[] = ['pass', 'dontPass', 'field'];
const die = () => 1 + Math.floor(Math.random() * 6);

/**
 * „Зарове“ (craps, three bets): put on „Пас“, „Не пас“ and / or „Поле“, roll two dice; the come-out roll decides
 * or sets the point, then the point or a 7 decides the line bets; the field pays on every roll it is on.
 * The bank is kept on the device.
 */
export class CrapsGame extends PuzzleGame<CrapsConfig, CrapsCommands, CrapsOutput> {
    private readonly factory: CrapsFactory;
    private logic!: CrapsLogic;
    private pendingRoll: Emitted<'rolled'> | null = null;

    constructor(settings: Settings<CrapsConfig> | undefined, host: GameHost) {
        super('Craps', DEFAULT_CRAPS_CONFIG, settings, host);
        this.factory = new CrapsFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): CrapsComponents {
        return this.parts as CrapsComponents;
    }

    protected screen(): CrapsComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(): void {
        this.logic.start({ balance: loadBank(this.host.storage, BANK_KEY) });
        this.p.dice.commands.emit('show', { values: [6, 6] });
        this.p.result.commands.emit('setText', this.config.texts.comeOut);
        this.showState();
    }

    protected newGame(): void {
        if (this.pendingRoll) {
            this.p.dice.commands.emit('show', { values: this.pendingRoll.dice });
            this.pendingRoll = null;
            this.showState();
        }
        this.p.result.commands.emit('setText', this.config.texts.comeOut);
    }

    protected stopLogic(): void {
        this.logic?.destroy();
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.bets.output.on('action'), (id) => {
            if (!this.pendingRoll) this.logic.send({ type: 'TOGGLE', bet: id as BetKind });
        });
        this.listen(p.sizes.output.on('action'), (id) => {
            if (this.pendingRoll) return;
            if (id === 'BET_DOWN' || id === 'BET_UP') this.logic.send({ type: 'BET_STEP', step: id === 'BET_UP' ? 1 : -1 });
        });
        this.listen(p.actions.output.on('action'), (id) => {
            if (this.pendingRoll) return;
            if (id === 'ROLL') this.logic.send({ type: 'ROLL', dice: [die(), die()] });
            if (id === 'REFILL') this.logic.send({ type: 'REFILL' });
        });
        const on = <T extends CrapsEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('rolled', (e) => {
            this.showWager(e.results.some((r) => r.bet === 'field') ? this.logic.snapshot?.context.unit ?? 0 : 0);
            saveBank(this.host.storage, BANK_KEY, e.balance);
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
            const results = e.results.map((r) => `${t.bets[r.bet]} ${t.outcomes[r.outcome]}${r.outcome === 'win' ? ` +${chips(r.returned)}` : ''}`).join(' · ');
            const text = e.pointSet ? t.pointSet.replace('{n}', String(e.point)) : results ? t.rolled.replace('{sum}', String(e.sum)).replace('{results}', results) : e.point ? t.rolledPoint.replace('{point}', String(e.point)) : String(e.sum);
            p.result.commands.emit('setText', text);
            p.table.commands.emit('setText', '');
            this.notify('rolled', { won: e.results.some((r) => r.outcome === 'win') });
        });
        on('toggled', (e) => {
            if (e.on && e.bet !== 'field') this.showWager(this.logic.snapshot?.context.unit ?? 0);
            this.notify('toggled');
        });
        on('denied', (e) => {
            p.result.commands.emit('setText', e.reason === 'noBet' ? t.noBet : e.reason === 'locked' ? t.locked : t.denied);
            this.notify('denied');
        });
        on('refilled', (e) => {
            saveBank(this.host.storage, BANK_KEY, e.balance);
            this.hideBanner();
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    /** The plates, the bet buttons (✓ and the stake when on), the stake size and „Хвърли“. */
    private showState(): void {
        const s = this.logic?.snapshot;
        if (!s || this.pendingRoll) return;
        const ctx = s.context;
        const p = this.p;
        const t = this.config.texts;
        const phase: CrapsPhase = s.hasTag('broke') ? 'broke' : s.hasTag('point') ? 'point' : 'comeOut';
        this.notify('phase', phase);
        p.bank.commands.emit('setBank', ctx.balance);
        p.bank.commands.emit('setText', `${t.bank} ${chips(ctx.balance)}`);
        p.point.commands.emit('setText', t.point.replace('{n}', ctx.point === null ? '—' : String(ctx.point)));
        for (const bet of BETS) {
            const on = bet === 'field' ? ctx.fieldOn : ctx.stakes[bet] > 0;
            p.bets.commands.emit('setLabel', { id: bet, label: on ? `✓ ${t.bets[bet]} ${chips(bet === 'field' ? ctx.unit : ctx.stakes[bet])}` : t.bets[bet] });
            if (bet !== 'field') p.bets.commands.emit('setEnabled', { id: bet, enabled: ctx.point === null || on });
        }
        p.sizes.commands.emit('setLabel', { id: 'BET', label: `${t.bet} ${chips(ctx.unit)}` });
        const canSize = ctx.point === null && !ctx.stakes.pass && !ctx.stakes.dontPass;
        for (const id of ['BET_DOWN', 'BET_UP']) p.sizes.commands.emit('setEnabled', { id, enabled: canSize });
        p.actions.commands.emit('setEnabled', { id: 'ROLL', enabled: true });
        p.actions.commands.emit('showOnly', phase === 'broke' ? ['REFILL'] : ['ROLL']);
    }
}
