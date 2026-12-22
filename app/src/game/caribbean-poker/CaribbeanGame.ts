import type { Modal, Settings } from '../../components';
import { deckCards, shuffle } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { chips, loadBank, saveBank } from '../casino-kit/bank';
import { CaribbeanFactory, type CaribbeanComponents } from './CaribbeanFactory';
import type { CaribbeanLogic } from './CaribbeanLogic';
import { DEFAULT_CARIBBEAN_CONFIG, type CaribbeanConfig } from './config';
import { evaluate, shouldRaise } from './rules';
import type { CaribbeanEmitted, CaribbeanPhase } from './types';

export interface CaribbeanCommands {
    restart: void;
}

export interface CaribbeanOutput {
    phase: CaribbeanPhase;
    dealt: void;
    settled: { win: boolean };
    denied: void;
    broke: void;
}

type Emitted<T extends CaribbeanEmitted['type']> = Extract<CaribbeanEmitted, { type: T }>;

const BANK_KEY = 'caribbean-poker.bank';
/** A raise paid this many times or more is big (a banner). */
const BIG = 7;

/**
 * „Карибски покер“ (Caribbean stud): ante, five cards for you and the dealer (one of his up), then raise twice the
 * ante or fold; the dealer plays with ace-king or better, the better hand wins (the raise by the pay table).
 * The bank is kept on the device.
 */
export class CaribbeanGame extends PuzzleGame<CaribbeanConfig, CaribbeanCommands, CaribbeanOutput> {
    private readonly factory: CaribbeanFactory;
    private logic!: CaribbeanLogic;

    constructor(settings: Settings<CaribbeanConfig> | undefined, host: GameHost) {
        super('CaribbeanPoker', DEFAULT_CARIBBEAN_CONFIG, settings, host);
        this.factory = new CaribbeanFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): CaribbeanComponents {
        return this.parts as CaribbeanComponents;
    }

    protected screen(): CaribbeanComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(): void {
        this.logic.start({ balance: loadBank(this.host.storage, BANK_KEY) });
        this.clearTable();
        this.showState();
    }

    protected newGame(): void {
        if (this.logic.snapshot?.hasTag('deciding')) return;
        this.clearTable();
    }

    protected stopLogic(): void {
        this.logic?.destroy();
    }

    private clearTable(): void {
        const p = this.p;
        const t = this.config.texts;
        p.dealerHand.commands.emit('setCards', []);
        p.playerHand.commands.emit('setCards', []);
        p.dealerLine.commands.emit('setText', t.dealer);
        p.playerLine.commands.emit('setText', t.you);
        p.result.commands.emit('setText', t.start);
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.bets.output.on('action'), (id) => {
            if (id === 'BET_DOWN' || id === 'BET_UP') this.logic.send({ type: 'BET_STEP', step: id === 'BET_UP' ? 1 : -1 });
        });
        this.listen(p.actions.output.on('action'), (id) => {
            if (id === 'DEAL') this.logic.send({ type: 'DEAL', deck: shuffle(deckCards('full')) });
            if (id === 'RAISE' || id === 'FOLD' || id === 'REFILL') this.logic.send({ type: id });
        });
        const on = <T extends CaribbeanEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('dealt', (e) => {
            this.showWager(this.logic.snapshot?.context.ante ?? 0);
            saveBank(this.host.storage, BANK_KEY, e.balance);
            this.hideBanner();
            p.playerHand.commands.emit('sync', { cards: e.player, from: p.dealerHand.cardPoint() });
            p.dealerHand.commands.emit('setCards', []);
            e.dealer.forEach((card, i) => p.dealerHand.commands.emit('add', { card, from: p.playerHand.cardPoint(), faceDown: i > 0, flip: i === 0 }));
            const mine = evaluate(e.player);
            const name = t.categories[mine.category];
            p.playerLine.commands.emit('setText', `${t.you}: ${name}`);
            p.dealerLine.commands.emit('setText', t.dealer);
            p.result.commands.emit('setText', (shouldRaise(e.player) ? t.hintRaise : t.hintFold).replace('{hand}', name));
            this.notify('dealt');
        });
        on('settled', (e) => {
            if (e.raised) this.showWager(2 * e.ante);
            saveBank(this.host.storage, BANK_KEY, e.balance);
            p.dealerHand.commands.emit('reveal');
            const s = e.settlement;
            p.dealerLine.commands.emit('setText', `${t.dealer}: ${t.categories[s.dealer.category]}`);
            const staked = e.ante + (e.raised ? e.ante * 2 : 0);
            const net = s.returned - staked;
            p.result.commands.emit('setText', `${t.outcomes[s.outcome]} · ${net > 0 ? '+' : ''}${chips(net)}`);
            if (s.outcome === 'win' && s.returned - staked >= e.ante * 2 * BIG) this.showBanner({ title: t.bigWin, subtitle: `${t.categories[s.player.category]} · +${chips(net)}`, tone: 'success' });
            this.notify('settled', { win: net > 0 });
        });
        on('denied', () => {
            p.result.commands.emit('setText', t.denied);
            this.notify('denied');
        });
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
        const s = this.logic?.snapshot;
        if (!s) return;
        const ctx = s.context;
        const p = this.p;
        const t = this.config.texts;
        const phase: CaribbeanPhase = s.hasTag('deciding') ? 'deciding' : s.hasTag('broke') ? 'broke' : 'betting';
        this.notify('phase', phase);
        p.bank.commands.emit('setBank', ctx.balance);
        p.bank.commands.emit('setText', `${t.bank} ${chips(ctx.balance)}`);
        const last = ctx.last ? ctx.last.returned - ctx.ante - (ctx.last.outcome === 'fold' ? 0 : ctx.ante * 2) : 0;
        p.win.commands.emit('setText', `${t.win} ${chips(Math.max(0, last))}`);
        p.bets.commands.emit('setLabel', { id: 'BET', label: `${t.ante} ${chips(ctx.ante)}` });
        for (const id of ['BET_DOWN', 'BET_UP']) p.bets.commands.emit('setEnabled', { id, enabled: phase !== 'deciding' });
        p.actions.commands.emit('showOnly', phase === 'deciding' ? ['RAISE', 'FOLD'] : phase === 'broke' ? ['REFILL'] : ['DEAL']);
        p.actions.commands.emit('setLabel', { id: 'RAISE', label: t.raise.replace('{n}', chips(ctx.ante * 2)) });
    }
}
