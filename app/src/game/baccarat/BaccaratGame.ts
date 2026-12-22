import { distinctUntilChanged, map } from 'rxjs';
import { fadeShown, type CardData, type Settings } from '../../components';
import { Game } from '../base/Game';
import type { GameHost, SceneSize } from '../base/GameHost';
import { WIDE_FRAME, fitFrame, isWide } from '../base/FrameLayout';
import type { BaccaratEmitted, BaccaratEvent, BaccaratLogic, BaccaratPhase } from './BaccaratLogic';
import { BaccaratFactory, type BaccaratComponents } from './BaccaratFactory';
import { DEFAULT_BACCARAT_CONFIG, type BaccaratConfig } from './config';
import { CENTS, DEFAULT_RULES, handTotal, maxBetFor, type BaccaratRules, type BetSide, type Winner } from './rules';
import type { Seat } from './types';

export interface BaccaratCommands {
    /** Start over with the starting chips. */
    restart: void;
}

export interface BaccaratOutput {
    phase: BaccaratPhase;
    cardDealt: { to: Seat };
    /** Chips moved to the table. */
    betPlaced: number;
    roundEnd: { winner: Winner; win: boolean; bet: number; payout: number; balance: number };
    gameOver: void;
}

type Snapshot = NonNullable<BaccaratLogic['snapshot']>;
type ActionId = Extract<BaccaratEvent, { type: 'DEAL' | 'NEXT_ROUND' | 'NEW_GAME' }>['type'];

/** Which buttons each phase shows (enabled only when the logic would accept them). */
const PHASE_ACTIONS: Record<BaccaratPhase, ActionId[]> = {
    betting: ['DEAL'],
    playing: [],
    roundOver: ['NEXT_ROUND'],
    gameOver: ['NEW_GAME'],
};
const PHASES = Object.keys(PHASE_ACTIONS) as BaccaratPhase[];
const ALL_ACTIONS: ActionId[] = ['DEAL', 'NEXT_ROUND', 'NEW_GAME'];

/** The table is laid out on this design frame, scaled to fit the scene. */
const FRAME = { width: 400, height: 680 };
const PAYOUT_PAUSE_MS = 650;

interface PendingCard {
    to: Seat;
    card: CardData;
}

/** Hundredths of a chip as text: „210“, „209,50“. */
export function formatChips(cents: number): string {
    const value = cents / CENTS;
    return Number.isInteger(value) ? value.toLocaleString('bg-BG') : value.toLocaleString('bg-BG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * Baccarat (Punto Banco) against an automatic dealer.
 * The factory builds the components and the logic; this class only connects them:
 * - player input (choice, bet stepper, action bar) → logic events
 * - logic announcements (card dealt, round settled…) → component commands
 * - one component's output → another's command (shoe → hand, bank → bet chips)
 */
export class BaccaratGame extends Game<BaccaratConfig, BaccaratCommands, BaccaratOutput> {
    private readonly factory: BaccaratFactory;
    private parts!: BaccaratComponents;
    private logic!: BaccaratLogic;
    /** Cards announced by the logic, waiting for the shoe to hand them out. */
    private readonly pendingCards: PendingCard[] = [];

    constructor(settings: Settings<BaccaratConfig> | undefined, host: GameHost) {
        super('Baccarat', DEFAULT_BACCARAT_CONFIG, settings, host);
        this.factory = new BaccaratFactory(host, this.config);
        this.onCommand('restart', () => this.restart());
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    // ---------------------------------------------------------------- lifecycle

    protected build(): void {
        this.parts = this.factory.createComponents();
        this.logic = this.factory.createLogic();
        this.host.scene.add(...this.sceneOrder());
        this.bindPlayerInput();
        this.bindTableFlow();
        this.bindAnnouncements();
        this.bindState();
    }

    protected run(): void {
        this.logic.start({ rules: this.config.rules });
    }

    protected teardown(): void {
        this.logic?.destroy();
        if (!this.parts) return;
        const parts = this.sceneOrder();
        this.host.scene.remove(...parts);
        for (const part of parts) part.destroy({ children: true });
    }

    private restart(): void {
        if (!this.isRunning) return;
        this.resetTable();
        this.run();
    }

    /** Back to the start: empty hands and piles, the starting chips. */
    private resetTable(): void {
        const p = this.parts;
        this.pendingCards.length = 0;
        p.playerHand.commands.emit('setCards', []);
        p.bankerHand.commands.emit('setCards', []);
        p.discard.commands.emit('setCards', []);
        p.betChips.commands.emit('setAmount', 0);
        p.bank.commands.emit('setAmount', this.rules.startingChips);
        p.choice.commands.emit('setValue', null as unknown as string);
        p.banner.commands.emit('hide');
    }

    private get rules(): BaccaratRules {
        return { ...DEFAULT_RULES, ...this.config.rules };
    }

    /** Back to front: the backdrop first, the banner on top. */
    private sceneOrder() {
        const p = this.parts;
        return [p.backdrop, p.discard, p.shoe, p.dealerSeat, p.playerHand, p.bankerHand, p.playerLabel, p.bankerLabel, p.choice, p.chosenPlate, p.balancePlate, p.betChips, p.bank, p.betStepper, p.actions, p.banner];
    }

    // ---------------------------------------------------------------- player → logic

    private bindPlayerInput(): void {
        const { actions, betStepper, choice } = this.parts;
        this.listen(actions.output.on('action'), (id) => this.logic.send({ type: id as ActionId }));
        this.listen(betStepper.output.on('change'), (amount) => this.logic.send({ type: 'SET_BET', amount }));
        this.listen(choice.output.on('change'), (side) => this.logic.send({ type: 'SET_CHOICE', side: side as BetSide }));
    }

    // ---------------------------------------------------------------- component → component

    private bindTableFlow(): void {
        const p = this.parts;
        // the shoe hands out the card the logic dealt
        this.listen(p.shoe.output.on('drawn'), ({ from }) => this.deliverCard(from));
        this.listen(p.shoe.output.on('empty'), () => this.deliverCard());
        // cleared cards fly to the discard pile
        for (const hand of [p.playerHand, p.bankerHand]) {
            this.listen(hand.output.on('play'), ({ card, from, rotation }) => p.discard.commands.emit('receive', { card, from, rotation }));
        }
        // chips: bank → bet when betting, bet → bank when paid
        this.listen(p.bank.output.on('gave'), (chips) => p.betChips.commands.emit('receive', chips));
        this.listen(p.betChips.output.on('gave'), (chips) => p.bank.commands.emit('receive', chips));
    }

    private deliverCard(from?: { x: number; y: number }): void {
        const next = this.pendingCards.shift();
        if (!next) return;
        const hand = next.to === 'player' ? this.parts.playerHand : this.parts.bankerHand;
        hand.commands.emit('add', { card: next.card, from, flip: Boolean(from), faceDown: false });
    }

    // ---------------------------------------------------------------- logic announcements → components

    private bindAnnouncements(): void {
        const logic = this.logic;
        this.listen(logic.on$('shuffled'), (e) => this.onShuffled(e));
        this.listen(logic.on$('betPlaced'), (e) => this.onBetPlaced(e));
        this.listen(logic.on$('cardDealt'), (e) => this.onCardDealt(e));
        this.listen(logic.on$('roundSettled'), (e) => this.onRoundSettled(e));
        this.listen(logic.on$('tableCleared'), () => this.onTableCleared());
        this.listen(logic.on$('bankrupt'), () => this.onBankrupt());
        this.listen(logic.on$('newGame'), (e) => this.onNewGame(e));
    }

    private onShuffled({ shoe }: Extract<BaccaratEmitted, { type: 'shuffled' }>): void {
        this.parts.shoe.commands.emit('setCards', [...shoe]);
        this.parts.discard.commands.emit('setCards', []);
    }

    private onBetPlaced({ amount }: Extract<BaccaratEmitted, { type: 'betPlaced' }>): void {
        this.parts.bank.commands.emit('give', amount);
        this.notify('betPlaced', amount);
    }

    private onCardDealt({ to, card }: Extract<BaccaratEmitted, { type: 'cardDealt' }>): void {
        this.pendingCards.push({ to, card });
        this.parts.shoe.commands.emit('draw');
        this.notify('cardDealt', { to });
    }

    private onRoundSettled({ winner, choice, playerTotal, bankerTotal, bet, payout, net, balance }: Extract<BaccaratEmitted, { type: 'roundSettled' }>): void {
        const win = choice === winner;
        const texts = this.config.texts;
        const [a, b] = winner === 'banker' ? [bankerTotal, playerTotal] : [playerTotal, bankerTotal];
        const title = texts.results[winner].replace('{a}', String(a)).replace('{b}', String(b));
        const tone = win ? 'success' : payout > 0 ? 'info' : 'danger';
        this.parts.banner.commands.emit('show', { title, subtitle: this.netLine(net), tone });
        this.settleChips(bet, payout);
        this.notify('roundEnd', { winner, win, bet, payout, balance });
    }

    private netLine(net: number): string {
        if (net > 0) return `+${formatChips(net)}`;
        if (net === 0) return this.config.texts.returned;
        return `−${formatChips(-net)}`;
    }

    /** Lost: the bet goes. Won / returned: the dealer adds the winnings (whole chips), then everything goes to the bank. */
    private settleChips(bet: number, payout: number): void {
        const { betChips, dealerSeat } = this.parts;
        const paid = Math.floor(payout / CENTS);
        if (payout === 0) {
            betChips.commands.emit('setAmount', 0);
            return;
        }
        const winnings = paid - bet;
        if (winnings > 0) betChips.commands.emit('receive', { amount: winnings, from: dealerSeat.toGlobal({ x: 52, y: 30 }) });
        this.afterDelay(winnings > 0 ? PAYOUT_PAUSE_MS : 0, () => betChips.commands.emit('give', paid));
    }

    private onTableCleared(): void {
        const p = this.parts;
        p.playerHand.commands.emit('playAll');
        p.bankerHand.commands.emit('playAll');
        p.banner.commands.emit('hide');
        p.choice.commands.emit('setValue', null as unknown as string);
    }

    private onBankrupt(): void {
        const { bankrupt, bankruptHint } = this.config.texts;
        this.parts.banner.commands.emit('show', { title: bankrupt, subtitle: bankruptHint, tone: 'warning' });
        this.notify('gameOver');
    }

    private onNewGame({ balance }: Extract<BaccaratEmitted, { type: 'newGame' }>): void {
        // a payout of the old game still on its way must not fill the new bet
        this.cancelDelays();
        this.parts.bank.commands.emit('setAmount', Math.floor(balance / CENTS));
        this.parts.betChips.commands.emit('setAmount', 0);
    }

    // ---------------------------------------------------------------- logic state → components

    private bindState(): void {
        const state$ = this.logic.state$;
        this.listen(state$.pipe(map(phaseOf), distinctUntilChanged()), (phase) => this.showPhase(phase));
        this.listen(state$.pipe(map((s) => this.enabledActions(s).join()), distinctUntilChanged()), () => this.refreshActions());
        this.listen(state$.pipe(map((s) => totalText(s.context.player)), distinctUntilChanged()), (total) => this.showTotal('player', total));
        this.listen(state$.pipe(map((s) => totalText(s.context.banker)), distinctUntilChanged()), (total) => this.showTotal('banker', total));
        this.listen(state$.pipe(map((s) => `${s.context.bet}/${s.context.balance}/${s.context.choice}`), distinctUntilChanged()), () => this.refreshBet());
    }

    private showTotal(seat: Seat, total: string): void {
        const label = seat === 'player' ? this.parts.playerLabel : this.parts.bankerLabel;
        const name = this.config.texts[seat];
        label.commands.emit('setText', total ? `${name} · ${total}` : name);
    }

    private showPhase(phase: BaccaratPhase | null): void {
        if (!phase) return; // between phases (shuffling, clearing): keep the buttons, disabled
        const betting = phase === 'betting';
        this.parts.actions.commands.emit('showOnly', PHASE_ACTIONS[phase]);
        fadeShown(this.parts.betStepper, betting);
        this.parts.choice.commands.emit('setDisabled', !betting);
        this.refreshActions();
        this.notify('phase', phase);
    }

    private refreshActions(): void {
        const snapshot = this.logic.snapshot;
        if (!snapshot) return;
        const enabled = this.enabledActions(snapshot);
        for (const id of ALL_ACTIONS) this.parts.actions.commands.emit('setEnabled', { id, enabled: enabled.includes(id) });
    }

    private enabledActions(snapshot: Snapshot): ActionId[] {
        return ALL_ACTIONS.filter((type) => snapshot.can({ type }));
    }

    /** The stepper's limits, and the two plates: the choice with its stake, and the balance. */
    private refreshBet(): void {
        const context = this.logic.snapshot?.context;
        if (!context) return;
        const texts = this.config.texts;
        const stepper = this.parts.betStepper.commands;
        stepper.emit('setLimits', { max: Math.max(context.rules.minBet, maxBetFor(context.balance, context.rules)) });
        stepper.emit('setValue', context.bet);
        const chosen = context.choice ? texts.chosen.replace('{side}', texts.sideNames[context.choice]).replace('{amount}', String(context.bet)) : texts.noChoice;
        this.parts.chosenPlate.commands.emit('setText', chosen);
        this.parts.balancePlate.commands.emit('setText', `${texts.balance}: ${formatChips(context.balance)}`);
    }

    // ---------------------------------------------------------------- layout

    /** The backdrop fills the scene; everything else sits on a design frame scaled to fit. */
    protected layout(size: SceneSize): void {
        const p = this.parts;
        p.backdrop.commands.emit('setSize', { width: size.width, height: size.height });
        if (isWide(size)) return this.layoutWide(size);

        const { place, center } = fitFrame(size, FRAME);
        place(p.discard, 48, 58);
        place(p.shoe, FRAME.width - 48, 58);
        place(p.dealerSeat, FRAME.width / 2 - 52, 2);
        center(p.playerHand, 108, 138);
        center(p.bankerHand, 292, 138);
        place(p.playerLabel, 20, 244);
        place(p.bankerLabel, 212, 244);
        place(p.banner, FRAME.width / 2, 340);
        center(p.choice, FRAME.width / 2, 402);
        center(p.chosenPlate, FRAME.width / 2, 444);
        center(p.betStepper, FRAME.width / 2, 490);
        place(p.betChips, 60, 560);
        place(p.bank, FRAME.width - 60, 560);
        center(p.balancePlate, FRAME.width / 2, 538);
        center(p.actions, FRAME.width / 2, FRAME.height - p.actions.layoutHeight - 8);
    }

    /** Desktop: dealer, discard pile and shoe along the top, the two hands side by side, the controls under them. */
    private layoutWide(size: SceneSize): void {
        const p = this.parts;
        const { place, center } = fitFrame(size, WIDE_FRAME);
        place(p.discard, 330, 100);
        place(p.shoe, 870, 100);
        place(p.dealerSeat, 600 - 52, 34);
        center(p.playerHand, 420, 170);
        center(p.bankerHand, 780, 170);
        place(p.playerLabel, 336, 280);
        place(p.bankerLabel, 696, 280);
        place(p.banner, 600, 350);
        center(p.choice, 600, 414);
        center(p.chosenPlate, 600, 452);
        center(p.betStepper, 600, 494);
        place(p.betChips, 280, 560);
        place(p.bank, 920, 560);
        center(p.balancePlate, 600, 546);
        center(p.actions, 600, 590);
    }
}

// ---------------------------------------------------------------- reading the snapshot

function phaseOf(snapshot: Snapshot): BaccaratPhase | null {
    return PHASES.find((phase) => snapshot.hasTag(phase)) ?? null;
}

function totalText(cards: readonly CardData[]): string {
    return cards.length ? String(handTotal(cards)) : '';
}
