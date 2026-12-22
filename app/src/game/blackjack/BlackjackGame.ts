import { distinctUntilChanged, map } from 'rxjs';
import { fadeShown, type CardData, type Settings } from '../../components';
import { Game } from '../base/Game';
import type { GameHost, SceneSize } from '../base/GameHost';
import { WIDE_FRAME, fitFrame, isWide } from '../base/FrameLayout';
import type { BlackjackEvent, BlackjackEmitted, BlackjackLogic, BlackjackPhase } from './BlackjackLogic';
import { BlackjackFactory, type BlackjackComponents } from './BlackjackFactory';
import { DEFAULT_BLACKJACK_CONFIG, type BlackjackConfig } from './config';
import { DEFAULT_RULES, handValue, isWin, maxBetFor, type BlackjackRules, type Outcome, type Seat } from './rules';

export interface BlackjackCommands {
    /** Start over with full chips. */
    restart: void;
}

export interface BlackjackOutput {
    phase: BlackjackPhase;
    cardDealt: { to: Seat; faceDown: boolean };
    cardRevealed: void;
    /** Chips moved to the table. */
    betPlaced: number;
    roundEnd: { outcome: Outcome; win: boolean; bet: number; payout: number; balance: number };
    gameOver: void;
}

type Snapshot = NonNullable<BlackjackLogic['snapshot']>;
type ActionId = Extract<BlackjackEvent, { type: 'DEAL' | 'HIT' | 'STAND' | 'DOUBLE' | 'NEXT_ROUND' | 'NEW_GAME' }>['type'];

/** Which buttons each phase shows (enabled only when the logic would accept them). */
const PHASE_ACTIONS: Record<BlackjackPhase, ActionId[]> = {
    betting: ['DEAL'],
    playing: ['HIT', 'STAND', 'DOUBLE'],
    roundOver: ['NEXT_ROUND'],
    gameOver: ['NEW_GAME'],
};
const PHASES = Object.keys(PHASE_ACTIONS) as BlackjackPhase[];
const ALL_ACTIONS = PHASES.flatMap((p) => PHASE_ACTIONS[p]);

/** The table is laid out on this design frame, scaled to fit the scene. */
const FRAME = { width: 400, height: 680 };
const PAYOUT_PAUSE_MS = 650;

interface PendingCard {
    to: Seat;
    card: CardData;
    faceDown: boolean;
}

/**
 * Blackjack against the dealer.
 * The factory builds the components and the logic; this class only connects them:
 * - player input (action bar, bet stepper) → logic events
 * - logic announcements (card dealt, round settled…) → component commands
 * - one component's output → another's command (shoe → hand, bank → bet chips)
 */
export class BlackjackGame extends Game<BlackjackConfig, BlackjackCommands, BlackjackOutput> {
    private readonly factory: BlackjackFactory;
    private parts!: BlackjackComponents;
    private logic!: BlackjackLogic;
    /** Cards announced by the logic, waiting for the shoe to hand them out. */
    private readonly pendingCards: PendingCard[] = [];

    constructor(settings: Settings<BlackjackConfig> | undefined, host: GameHost) {
        super('Blackjack', DEFAULT_BLACKJACK_CONFIG, settings, host);
        this.factory = new BlackjackFactory(host, this.config);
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

    /** Back to the start: empty hands and piles, full bank. */
    private resetTable(): void {
        const p = this.parts;
        this.pendingCards.length = 0;
        p.playerHand.commands.emit('setCards', []);
        p.dealerHand.commands.emit('setCards', []);
        p.discard.commands.emit('setCards', []);
        p.betChips.commands.emit('setAmount', 0);
        p.bank.commands.emit('setAmount', this.rules.startingChips);
        p.banner.commands.emit('hide');
    }

    private get rules(): BlackjackRules {
        return { ...DEFAULT_RULES, ...this.config.rules };
    }

    /** Back to front: the backdrop first, the banner on top. */
    private sceneOrder() {
        const p = this.parts;
        return [p.backdrop, p.discard, p.shoe, p.dealerSeat, p.dealerHand, p.betChips, p.playerHand, p.playerSeat, p.bank, p.betStepper, p.actions, p.banner];
    }

    // ---------------------------------------------------------------- player → logic

    private bindPlayerInput(): void {
        const { actions, betStepper } = this.parts;
        this.listen(actions.output.on('action'), (id) => this.logic.send({ type: id as ActionId }));
        this.listen(betStepper.output.on('change'), (amount) => this.logic.send({ type: 'SET_BET', amount }));
    }

    // ---------------------------------------------------------------- component → component

    private bindTableFlow(): void {
        const p = this.parts;
        // the shoe hands out the card the logic dealt
        this.listen(p.shoe.output.on('drawn'), ({ from }) => this.deliverCard(from));
        this.listen(p.shoe.output.on('empty'), () => this.deliverCard());
        // cleared cards fly to the discard pile
        for (const hand of [p.playerHand, p.dealerHand]) {
            this.listen(hand.output.on('play'), ({ card, from, rotation }) => p.discard.commands.emit('receive', { card, from, rotation }));
        }
        // chips: bank → bet when betting, bet → bank when paid
        this.listen(p.bank.output.on('gave'), (chips) => p.betChips.commands.emit('receive', chips));
        this.listen(p.betChips.output.on('gave'), (chips) => p.bank.commands.emit('receive', chips));
    }

    private deliverCard(from?: { x: number; y: number }): void {
        const next = this.pendingCards.shift();
        if (!next) return;
        const hand = next.to === 'player' ? this.parts.playerHand : this.parts.dealerHand;
        hand.commands.emit('add', { card: next.card, from, flip: !next.faceDown && Boolean(from), faceDown: next.faceDown });
    }

    // ---------------------------------------------------------------- logic announcements → components

    private bindAnnouncements(): void {
        const logic = this.logic;
        this.listen(logic.on$('shuffled'), (e) => this.onShuffled(e));
        this.listen(logic.on$('betPlaced'), (e) => this.onBetPlaced(e));
        this.listen(logic.on$('cardDealt'), (e) => this.onCardDealt(e));
        this.listen(logic.on$('holeRevealed'), () => this.onHoleRevealed());
        this.listen(logic.on$('roundSettled'), (e) => this.onRoundSettled(e));
        this.listen(logic.on$('tableCleared'), () => this.onTableCleared());
        this.listen(logic.on$('bankrupt'), () => this.onBankrupt());
        this.listen(logic.on$('newGame'), (e) => this.onNewGame(e));
    }

    private onShuffled({ shoe }: Extract<BlackjackEmitted, { type: 'shuffled' }>): void {
        this.parts.shoe.commands.emit('setCards', [...shoe]);
        this.parts.discard.commands.emit('setCards', []);
    }

    private onBetPlaced({ amount }: Extract<BlackjackEmitted, { type: 'betPlaced' }>): void {
        this.parts.bank.commands.emit('give', amount);
        this.notify('betPlaced', amount);
    }

    private onCardDealt({ to, card, faceDown }: Extract<BlackjackEmitted, { type: 'cardDealt' }>): void {
        this.pendingCards.push({ to, card, faceDown });
        this.parts.shoe.commands.emit('draw');
        this.notify('cardDealt', { to, faceDown });
    }

    private onHoleRevealed(): void {
        this.parts.dealerHand.commands.emit('reveal');
        this.notify('cardRevealed');
    }

    private onRoundSettled({ outcome, bet, payout, balance }: Extract<BlackjackEmitted, { type: 'roundSettled' }>): void {
        const { banner, playerSeat } = this.parts;
        const texts = this.config.texts;
        const win = isWin(outcome);
        banner.commands.emit('show', { title: texts.outcomes[outcome], subtitle: this.payoutLine(bet, payout), tone: win ? 'success' : payout === bet ? 'info' : 'danger' });
        playerSeat.commands.emit('setStatus', outcome === 'bust' ? texts.bust : outcome === 'blackjack' ? texts.blackjack : '');
        this.settleChips(bet, payout);
        this.notify('roundEnd', { outcome, win, bet, payout, balance });
    }

    /** Lost: the bet goes. Won: the dealer adds the winnings, then everything goes to the bank. */
    private settleChips(bet: number, payout: number): void {
        const { betChips, dealerSeat } = this.parts;
        if (payout === 0) {
            betChips.commands.emit('setAmount', 0);
            return;
        }
        const winnings = payout - bet;
        if (winnings > 0) betChips.commands.emit('receive', { amount: winnings, from: dealerSeat.toGlobal({ x: 52, y: 30 }) });
        this.afterDelay(winnings > 0 ? PAYOUT_PAUSE_MS : 0, () => betChips.commands.emit('give', payout));
    }

    private payoutLine(bet: number, payout: number): string {
        const money = (v: number) => `${v.toLocaleString('bg-BG')} ${this.config.currency}`;
        if (payout > bet) return `+${money(payout - bet)}`;
        if (payout === bet) return money(bet);
        return `−${money(bet)}`;
    }

    private onTableCleared(): void {
        const p = this.parts;
        p.playerHand.commands.emit('playAll');
        p.dealerHand.commands.emit('playAll');
        p.banner.commands.emit('hide');
        p.playerSeat.commands.emit('setStatus', '');
    }

    private onBankrupt(): void {
        const { bankrupt, bankruptHint } = this.config.texts;
        this.parts.banner.commands.emit('show', { title: bankrupt, subtitle: bankruptHint, tone: 'warning' });
        this.notify('gameOver');
    }

    private onNewGame({ balance }: Extract<BlackjackEmitted, { type: 'newGame' }>): void {
        // a payout of the old game still on its way must not fill the new bet
        this.cancelDelays();
        this.parts.bank.commands.emit('setAmount', balance);
        this.parts.betChips.commands.emit('setAmount', 0);
    }

    // ---------------------------------------------------------------- logic state → components

    private bindState(): void {
        const state$ = this.logic.state$;
        this.listen(state$.pipe(map(phaseOf), distinctUntilChanged()), (phase) => this.showPhase(phase));
        this.listen(state$.pipe(map((s) => this.enabledActions(s).join()), distinctUntilChanged()), () => this.refreshActions());
        this.listen(state$.pipe(map((s) => scoreOf(s.context.player)), distinctUntilChanged()), (score) => this.parts.playerSeat.commands.emit('setScore', score));
        this.listen(state$.pipe(map(dealerScoreOf), distinctUntilChanged()), (score) => this.parts.dealerSeat.commands.emit('setScore', score));
        this.listen(state$.pipe(map(turnOf), distinctUntilChanged()), (turn) => this.showTurn(turn));
        this.listen(state$.pipe(map((s) => `${s.context.bet}/${s.context.balance}`), distinctUntilChanged()), () => this.refreshBet());
    }

    private showPhase(phase: BlackjackPhase | null): void {
        if (!phase) return; // between phases (shuffling, clearing): keep the buttons, disabled
        this.parts.actions.commands.emit('showOnly', PHASE_ACTIONS[phase]);
        fadeShown(this.parts.betStepper, phase === 'betting');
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

    private refreshBet(): void {
        const context = this.logic.snapshot?.context;
        if (!context) return;
        const stepper = this.parts.betStepper.commands;
        stepper.emit('setLimits', { max: Math.max(context.rules.minBet, maxBetFor(context.balance, context.rules)) });
        stepper.emit('setValue', context.bet);
    }

    private showTurn(turn: Seat | null): void {
        this.parts.playerSeat.commands.emit('setActive', { active: turn === 'player' });
        this.parts.dealerSeat.commands.emit('setActive', { active: turn === 'dealer' });
    }

    // ---------------------------------------------------------------- layout

    /** The backdrop fills the scene; everything else sits on a design frame scaled to fit. */
    protected layout(size: SceneSize): void {
        const { width, height } = size;
        const p = this.parts;
        p.backdrop.commands.emit('setSize', { width, height });
        if (isWide(size)) return this.layoutWide(size);

        const scale = Math.min(width / FRAME.width, height / FRAME.height);
        const left = (width - FRAME.width * scale) / 2;
        const top = (height - FRAME.height * scale) / 2;
        const place = (part: { position: { set(x: number, y: number): void }; scale: { set(v: number): void } }, x: number, y: number) => {
            part.position.set(left + x * scale, top + y * scale);
            part.scale.set(scale);
        };

        place(p.discard, 48, 58);
        place(p.shoe, FRAME.width - 48, 58);
        place(p.dealerSeat, FRAME.width / 2 - 52, 2);
        place(p.dealerHand, (FRAME.width - p.dealerHand.layoutWidth) / 2, 112);
        place(p.betChips, FRAME.width - 52, 346);
        place(p.banner, FRAME.width / 2, 300);
        place(p.playerHand, (FRAME.width - p.playerHand.layoutWidth) / 2, 356);
        place(p.betStepper, (FRAME.width - p.betStepper.layoutWidth) / 2, 420);
        place(p.playerSeat, 14, 485);
        place(p.bank, FRAME.width - 80, 566);
        place(p.actions, (FRAME.width - p.actions.layoutWidth) / 2, FRAME.height - p.actions.layoutHeight - 8);
    }

    /** Desktop: the table on its side – dealer, discard pile and shoe along the top, you along the bottom. */
    private layoutWide(size: SceneSize): void {
        const p = this.parts;
        const { place, center } = fitFrame(size, WIDE_FRAME);
        place(p.discard, 330, 100);
        place(p.shoe, 870, 100);
        place(p.dealerSeat, 600 - 52, 34);
        center(p.dealerHand, 600, 150);
        place(p.banner, 600, 300);
        place(p.betChips, 880, 360);
        center(p.playerHand, 600, 360);
        center(p.betStepper, 600, 430);
        place(p.playerSeat, 230, 450);
        place(p.bank, 860, 500);
        center(p.actions, 600, 560);
    }
}

// ---------------------------------------------------------------- reading the snapshot

function phaseOf(snapshot: Snapshot): BlackjackPhase | null {
    return PHASES.find((phase) => snapshot.hasTag(phase)) ?? null;
}

function scoreOf(cards: readonly CardData[]): number | null {
    return cards.length ? handValue(cards).total : null;
}

/** While the hole card is face down only the up card counts. */
function dealerScoreOf(snapshot: Snapshot): number | null {
    const { dealer, holeHidden } = snapshot.context;
    return scoreOf(holeHidden ? dealer.slice(0, 1) : dealer);
}

function turnOf(snapshot: Snapshot): Seat | null {
    if (snapshot.matches('playerTurn')) return 'player';
    if (snapshot.matches('dealerTurn')) return 'dealer';
    return null;
}
