import type { CardData, Modal, Settings } from '../../components';
import { deckCards } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { chips, loadBank, saveBank, times } from '../casino-kit/bank';
import { HiLoFactory, type HiLoComponents } from './HiLoFactory';
import type { HiLoLogic } from './HiLoLogic';
import { DEFAULT_HI_LO_CONFIG, type HiLoConfig } from './config';
import { multiplier } from './rules';
import type { HiLoEmitted, HiLoPhase } from './types';

export interface HiLoCommands {
    restart: void;
}

export interface HiLoOutput {
    phase: HiLoPhase;
    started: void;
    guessed: { right: boolean };
    cashed: { pot: number };
    denied: void;
    broke: void;
}

type Emitted<T extends HiLoEmitted['type']> = Extract<HiLoEmitted, { type: T }>;

const BANK_KEY = 'hi-lo.bank';
/** A pot of this many bets is big (a banner on taking it). */
const BIG = 10;
const DECK = deckCards('full');
const randomCard = (): CardData => DECK[Math.floor(Math.random() * DECK.length)];

/**
 * „По-висока / по-ниска“: bet, a card goes up, guess higher or lower – each right guess multiplies the pot by its
 * odds (× 0,96), equal changes nothing, wrong loses it; „Вземи“ banks the pot. Every card is from a full deck.
 */
export class HiLoGame extends PuzzleGame<HiLoConfig, HiLoCommands, HiLoOutput> {
    private readonly factory: HiLoFactory;
    private logic!: HiLoLogic;

    constructor(settings: Settings<HiLoConfig> | undefined, host: GameHost) {
        super('HiLo', DEFAULT_HI_LO_CONFIG, settings, host);
        this.factory = new HiLoFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): HiLoComponents {
        return this.parts as HiLoComponents;
    }

    protected screen(): HiLoComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(): void {
        this.logic.start({ balance: loadBank(this.host.storage, BANK_KEY) });
        this.p.result.commands.emit('setText', this.config.texts.idle);
        this.showState();
    }

    protected newGame(): void {
        if (this.logic.snapshot?.hasTag('playing')) this.logic.send({ type: 'CASH' });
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
        this.listen(p.guesses.output.on('action'), (id) => this.logic.send({ type: 'GUESS', dir: id === 'HIGHER' ? 'higher' : 'lower', next: randomCard() }));
        this.listen(p.actions.output.on('action'), (id) => {
            if (id === 'START') this.logic.send({ type: 'START', card: randomCard() });
            if (id === 'CASH' || id === 'REFILL') this.logic.send({ type: id });
        });
        const on = <T extends HiLoEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', (e) => {
            this.showWager(e.pot);
            saveBank(this.host.storage, BANK_KEY, e.balance);
            this.hideBanner();
            p.card.commands.emit('sync', { cards: [e.card], from: p.history.cardPoint() });
            p.history.commands.emit('sync', { cards: [e.card], from: p.card.cardPoint() });
            p.result.commands.emit('setText', t.playing);
            this.notify('started');
        });
        on('guessed', (e) => {
            p.card.commands.emit('sync', { cards: [e.next], from: p.history.cardPoint(), to: p.history.cardPoint() });
            p.history.commands.emit('sync', { cards: this.logic.snapshot?.context.history ?? [e.next], from: p.card.cardPoint() });
            p.result.commands.emit('setText', e.outcome === 'right' ? t.right.replace('{streak}', String(e.streak)) : e.outcome === 'equal' ? t.equal : t.wrong);
            this.notify('guessed', { right: e.outcome !== 'wrong' });
        });
        on('cashed', (e) => {
            saveBank(this.host.storage, BANK_KEY, e.balance);
            p.result.commands.emit('setText', t.cashed.replace('{n}', chips(e.pot)).replace('{streak}', String(e.streak)));
            const bet = this.logic.snapshot?.context.bet ?? 1;
            if (e.pot >= bet * BIG) this.showBanner({ title: t.bigWin, subtitle: `+${chips(e.pot)}`, tone: 'success' });
            this.notify('cashed', { pot: e.pot });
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

    /** The plates and the buttons: the guesses with their multipliers while a run goes on, the bet and „Заложи“ between runs. */
    private showState(): void {
        const s = this.logic?.snapshot;
        if (!s) return;
        const ctx = s.context;
        const p = this.p;
        const t = this.config.texts;
        const phase: HiLoPhase = s.hasTag('playing') ? 'playing' : s.hasTag('broke') ? 'broke' : 'idle';
        this.notify('phase', phase);
        p.bank.commands.emit('setBank', ctx.balance);
        p.bank.commands.emit('setText', `${t.bank} ${chips(ctx.balance)}`);
        p.pot.commands.emit('setText', `${t.pot} ${chips(ctx.pot)}`);
        p.bets.commands.emit('setLabel', { id: 'BET', label: `${t.bet} ${chips(ctx.bet)}` });
        for (const id of ['BET_DOWN', 'BET_UP']) p.bets.commands.emit('setEnabled', { id, enabled: phase !== 'playing' });
        p.actions.commands.emit('showOnly', phase === 'playing' ? ['CASH'] : phase === 'broke' ? ['REFILL'] : ['START']);
        p.guesses.commands.emit('showOnly', phase === 'playing' ? ['HIGHER', 'LOWER'] : []);
        if (ctx.card && phase === 'playing') {
            const up = multiplier(ctx.card, 'higher');
            const down = multiplier(ctx.card, 'lower');
            p.guesses.commands.emit('setLabel', { id: 'HIGHER', label: t.higher.replace('{x}', times(up)) });
            p.guesses.commands.emit('setLabel', { id: 'LOWER', label: t.lower.replace('{x}', times(down)) });
            p.guesses.commands.emit('setEnabled', { id: 'HIGHER', enabled: up > 0 });
            p.guesses.commands.emit('setEnabled', { id: 'LOWER', enabled: down > 0 });
            p.actions.commands.emit('setLabel', { id: 'CASH', label: t.cash.replace('{n}', chips(ctx.pot)) });
        }
    }
}
