import { distinctUntilChanged, map } from 'rxjs';
import { fadeShown, type CardData, type Settings } from '../../components';
import { Game } from '../base/Game';
import type { GameHost, SceneSize } from '../base/GameHost';
import { showTaken } from '../base/emptySeats';
import { WIDE_FRAME, fitFrame, isWide } from '../base/FrameLayout';
import { HoldemFactory, type HoldemComponents } from './HoldemFactory';
import type { HoldemEmitted, HoldemEvent, HoldemLogic, HoldemPhase } from './HoldemLogic';
import { DEFAULT_HOLDEM_CONFIG, type HoldemConfig } from './config';
import { legalMoves, pot } from './moves';
import { DEFAULT_RULES, type HoldemRules } from './rules';
import type { ActionKind } from './types';

export interface HoldemCommands {
    /** Start over with full chips. */
    restart: void;
}

export interface HoldemOutput {
    phase: HoldemPhase;
    cardDealt: { to: number | 'board' };
    cardRevealed: void;
    chipsMoved: number;
    handEnd: { win: boolean; amount: number };
    gameOver: { won: boolean };
}

type Snapshot = NonNullable<HoldemLogic['snapshot']>;
type ActionId = 'FOLD' | 'CALL' | 'RAISE' | 'NEXT_HAND' | 'NEW_GAME';

/** Which buttons each phase shows. */
const PHASE_ACTIONS: Record<HoldemPhase, ActionId[]> = {
    betting: ['FOLD', 'CALL', 'RAISE'],
    waiting: ['FOLD', 'CALL', 'RAISE'],
    handOver: ['NEXT_HAND'],
    gameOver: ['NEW_GAME'],
};
const PHASES = Object.keys(PHASE_ACTIONS) as HoldemPhase[];
const ALL_ACTIONS: ActionId[] = ['FOLD', 'CALL', 'RAISE', 'NEXT_HAND', 'NEW_GAME'];

/** The table is laid out on this design frame, scaled to fit the scene. */
const FRAME = { width: 400, height: 700 };
const GAME_OVER_PAUSE_MS = 1800;

interface PendingCard {
    to: number | 'board';
    card: CardData;
}

/**
 * Texas Hold'em: you and three bots, no limit, virtual chips.
 * The factory builds the components and the logic; this class only connects them:
 * - player input (action bar, raise stepper) → logic events
 * - logic announcements (card dealt, bet, showdown…) → component commands
 */
export class HoldemGame extends Game<HoldemConfig, HoldemCommands, HoldemOutput> {
    private readonly factory: HoldemFactory;
    private parts!: HoldemComponents;
    private logic!: HoldemLogic;
    private readonly pendingCards: PendingCard[] = [];
    private dealer = 0;
    private readonly markerSeats = { dealer: 0, smallBlind: 0, bigBlind: 0 };

    constructor(settings: Settings<HoldemConfig> | undefined, host: GameHost) {
        super('Holdem', DEFAULT_HOLDEM_CONFIG, settings, host);
        this.factory = new HoldemFactory(host, this.config);
        this.onCommand('restart', () => this.restart());
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    // ---------------------------------------------------------------- lifecycle

    protected build(): void {
        this.parts = this.factory.createComponents();
        if (this.spectating) this.parts.holes[0].matchFan(this.parts.holes[1]);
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
        if (this.isRunning) this.logic.send({ type: 'NEW_GAME' });
    }

    private get rules(): HoldemRules {
        return { ...DEFAULT_RULES, ...this.config.rules };
    }

    /** Back to front. */
    private sceneOrder() {
        const p = this.parts;
        return [p.backdrop, p.discard, p.deck, p.board, p.pot, ...p.holes, ...p.bets, ...p.seats, ...Object.values(p.markers), p.stepper, p.actions, p.banner];
    }

    // ---------------------------------------------------------------- player → logic

    private bindPlayerInput(): void {
        const { actions, stepper } = this.parts;
        this.listen(actions.output.on('action'), (id) => {
            if (id === 'RAISE') this.logic.send({ type: 'RAISE', to: this.raiseTo });
            else this.logic.send({ type: id } as HoldemEvent);
        });
        this.listen(stepper.output.on('change'), (value) => (this.raiseTo = value));
    }

    /** What the stepper shows: the total the player raises to. */
    private raiseTo = 0;

    // ---------------------------------------------------------------- component → component

    private bindTableFlow(): void {
        const p = this.parts;
        this.listen(p.deck.output.on('drawn'), ({ from }) => this.deliverCard(from));
        this.listen(p.deck.output.on('empty'), () => this.deliverCard());
        for (const hand of [...p.holes, p.board]) {
            this.listen(hand.output.on('play'), ({ card, from, rotation }) => p.discard.commands.emit('receive', { card, from, rotation }));
        }
    }

    private deliverCard(from?: { x: number; y: number }): void {
        const next = this.pendingCards.shift();
        if (!next) return;
        const hand = next.to === 'board' ? this.parts.board : this.parts.holes[next.to];
        // bots' cards stay face down until the showdown
        const faceDown = next.to !== 'board' && next.to !== 0;
        hand.commands.emit('add', { card: next.card, from, flip: !faceDown && Boolean(from), faceDown });
    }

    // ---------------------------------------------------------------- logic announcements → components

    private bindAnnouncements(): void {
        this.listen(this.logic.resumed$, (ctx) => this.onResumed(ctx));
        const logic = this.logic;
        this.listen(logic.on$('shuffled'), ({ deck }) => this.onShuffled(deck));
        this.listen(logic.on$('handStarted'), ({ dealer }) => this.onHandStarted(dealer));
        this.listen(logic.on$('dealt'), (e) => this.onDealt(e));
        this.listen(logic.on$('action'), (e) => this.onAction(e));
        this.listen(logic.on$('betsCollected'), (e) => this.onBetsCollected(e.pot));
        this.listen(logic.on$('showdown'), (e) => this.onShowdown(e.seats));
        this.listen(logic.on$('settled'), (e) => this.onSettled(e));
        this.listen(logic.on$('tableCleared'), () => this.onTableCleared());
        this.listen(logic.on$('gameOver'), (e) => this.onGameOver(e.won));
        this.listen(logic.on$('newGame'), () => this.onNewGame());
    }

    /** The page opened in the middle of a game: the table as it is. */
    private onResumed(ctx: Snapshot['context']): void {
        const p = this.parts;
        this.cancelDelays();
        this.pendingCards.length = 0;
        this.onShuffled(ctx.deck);
        this.onHandStarted(ctx.dealer);
        for (const hand of [...p.holes, p.board]) hand.commands.emit('setCards', []);
        ctx.hole.forEach((cards, seat) => {
            if (ctx.out[seat] || ctx.folded[seat]) return;
            for (const card of cards) p.holes[seat].commands.emit('add', { card, faceDown: seat !== 0 });
        });
        for (const card of ctx.board) p.board.commands.emit('add', { card });
        const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
        p.pot.commands.emit('setAmount', sum(ctx.committed) - sum(ctx.bets));
        ctx.bets.forEach((amount, seat) => {
            p.bets[seat].commands.emit('setAmount', amount);
            const kind = ctx.last[seat];
            if (kind === 'smallBlind' || kind === 'bigBlind') this.placeMarker(kind, seat);
            this.showStatus(seat, kind, amount);
        });
    }

    private onShuffled(deck: readonly CardData[]): void {
        this.parts.deck.commands.emit('setCards', [...deck]);
    }

    private onHandStarted(dealer: number): void {
        this.dealer = dealer;
        this.parts.markers.smallBlind.visible = false;
        this.parts.markers.bigBlind.visible = false;
        this.placeMarker('dealer', dealer);
        this.parts.banner.commands.emit('hide');
        this.parts.pot.commands.emit('setAmount', 0);
        this.parts.seats.forEach((_, seat) => this.showStatus(seat, null));
    }

    private onDealt({ to, card, order }: Extract<HoldemEmitted, { type: 'dealt' }>): void {
        this.afterDelay(order * this.rules.dealGap, () => {
            this.pendingCards.push({ to, card });
            this.parts.deck.commands.emit('draw');
            this.notify('cardDealt', { to });
        });
    }

    private onAction({ seat, kind, amount }: Extract<HoldemEmitted, { type: 'action' }>): void {
        if (kind === 'smallBlind' || kind === 'bigBlind') this.placeMarker(kind, seat);
        // Action amounts are cumulative for this street. Animate only the new chips.
        const paid = amount - this.parts.bets[seat].value;
        if (paid > 0 && kind !== 'fold' && kind !== 'check') this.parts.seats[seat].commands.emit('wager', { amount: paid, to: this.parts.pot.topPoint() });
        this.parts.bets[seat].commands.emit('setAmount', amount);
        this.showStatus(seat, kind, amount);
        if (kind === 'fold') this.parts.holes[seat].commands.emit('playAll');
        if (kind !== 'fold' && kind !== 'check') this.notify('chipsMoved', amount);
    }

    private onBetsCollected(total: number): void {
        this.parts.bets.forEach((bet) => bet.commands.emit('setAmount', 0));
        this.parts.pot.commands.emit('setAmount', total);
        this.parts.seats.forEach((_, seat) => this.showStatus(seat, null));
    }

    private onShowdown(seats: number[]): void {
        for (const seat of seats) {
            // the player's own cards are open already, but not for somebody who watches
            this.parts.holes[seat].commands.emit('setFaces', this.logic.snapshot?.context.hole[seat] ?? []);
            this.parts.holes[seat].commands.emit('reveal');
        }
        this.notify('cardRevealed');
    }

    private onSettled({ winners, showdown, stacks }: Extract<HoldemEmitted, { type: 'settled' }>): void {
        const p = this.parts;
        const texts = this.config.texts;
        p.bets.forEach((bet) => bet.commands.emit('setAmount', 0));
        p.pot.commands.emit('setAmount', 0);
        stacks.forEach((chips, seat) => p.seats[seat].commands.emit('setScore', chips));
        const first = winners[0];
        if (!first) return;
        const you = winners.some((w) => w.seat === 0);
        const name = this.config.names[first.seat];
        const title = winners.length > 1 && !you ? texts.split : you ? texts.youWin : texts.botWins.replace('{name}', name);
        const total = winners.reduce((sum, w) => sum + w.amount, 0);
        const how = first.hand ?? (showdown ? '' : texts.uncontested);
        p.banner.commands.emit('show', { title, subtitle: `${how ? how + ' · ' : ''}+${this.factory.money(total)}`, tone: you ? 'success' : 'info' });
        winners.forEach((w) => this.showStatus(w.seat, null, 0, `+${this.factory.money(w.amount)}`));
        this.notify('handEnd', { win: you, amount: total });
    }

    private onTableCleared(): void {
        const p = this.parts;
        for (const hand of [...p.holes, p.board]) hand.commands.emit('playAll');
        p.banner.commands.emit('hide');
        // cards of the old hand still on their way must not land on the new table
        this.cancelDelays();
        this.pendingCards.length = 0;
    }

    private onGameOver(won: boolean): void {
        const texts = this.config.texts;
        this.afterDelay(GAME_OVER_PAUSE_MS, () => this.parts.banner.commands.emit('show', { title: won ? texts.wonGame : texts.lostGame, subtitle: texts.newGameHint, tone: won ? 'success' : 'warning' }));
        this.notify('gameOver', { won });
    }

    private onNewGame(): void {
        const p = this.parts;
        this.onTableCleared();
        p.seats.forEach((seat) => seat.commands.emit('setScore', this.rules.startingChips));
        p.pot.commands.emit('setAmount', 0);
    }

    /** The small line under a seat: the button and what the seat did. */
    private showStatus(seat: number, kind: ActionKind | null, amount = 0, extra = ''): void {
        const texts = this.config.texts;
        const parts: string[] = [];
        if (seat === this.dealer && !this.factory.hasDealerMarker) parts.push(texts.dealer);
        if (extra) parts.push(extra);
        else if (kind) parts.push(kind === 'call' || kind === 'raise' ? `${texts.status[kind]} ${amount}` : texts.status[kind]);
        this.parts.seats[seat].commands.emit('setStatus', parts.join(' · '));
    }

    // ---------------------------------------------------------------- logic state → components

    private bindState(): void {
        const state$ = this.logic.state$;
        this.listen(state$.pipe(map((s) => s.context.empty.join()), distinctUntilChanged()), () => this.showSeats());
        this.listen(state$.pipe(map(phaseOf), distinctUntilChanged()), (phase) => this.showPhase(phase));
        this.listen(state$.pipe(map((s) => this.controls(s)), distinctUntilChanged()), () => this.refreshControls());
        this.listen(state$.pipe(map((s) => s.context.stacks.join()), distinctUntilChanged()), () => this.refreshStacks());
        this.listen(state$.pipe(map((s) => s.context.toAct), distinctUntilChanged()), (seat) => this.showTurn(seat));
        this.listen(state$.pipe(map((s) => pot(s.context)), distinctUntilChanged()), () => this.refreshPot());
    }

    /** Only the seats somebody has. */
    private showSeats(): void {
        const { seats, holes, bets } = this.parts;
        showTaken(this.logic.snapshot?.context.empty ?? [], seats, holes, bets);
    }

    private showPhase(phase: HoldemPhase | null): void {
        if (!phase) return;
        const shown = phase === 'waiting' ? PHASE_ACTIONS.betting : PHASE_ACTIONS[phase];
        this.parts.actions.commands.emit('showOnly', shown);
        this.refreshControls();
        this.notify('phase', phase);
    }

    /** A string that changes whenever the buttons / stepper must be redrawn. */
    private controls(snapshot: Snapshot): string {
        const c = snapshot.context;
        const m = legalMoves(c, 0);
        return [snapshot.hasTag('betting'), c.currentBet, c.bets[0], c.stacks[0], m.minRaiseTo, ALL_ACTIONS.filter((type) => this.can(snapshot, type)).join()].join('|');
    }

    private can(snapshot: Snapshot, type: ActionId): boolean {
        if (type === 'RAISE') return snapshot.hasTag('betting') && legalMoves(snapshot.context, 0).canRaise;
        return snapshot.can({ type } as HoldemEvent);
    }

    private refreshControls(): void {
        const snapshot = this.logic.snapshot;
        if (!snapshot) return;
        const { actions, stepper } = this.parts;
        const c = snapshot.context;
        const m = legalMoves(c, 0);
        const texts = this.config.texts.actions;
        for (const id of ALL_ACTIONS) actions.commands.emit('setEnabled', { id, enabled: this.can(snapshot, id) });
        const call = m.toCall >= c.stacks[0] && c.stacks[0] > 0 && m.toCall > 0;
        actions.commands.emit('setLabel', { id: 'CALL', label: m.toCall === 0 ? texts.check : call ? texts.allIn : `${texts.call} ${m.toCall}` });
        const showStepper = snapshot.hasTag('betting') && m.canRaise;
        fadeShown(stepper, showStepper);
        if (showStepper) {
            stepper.commands.emit('setLimits', { min: m.minRaiseTo, max: m.maxRaiseTo });
            const keep = Math.min(Math.max(this.raiseTo, m.minRaiseTo), m.maxRaiseTo);
            this.raiseTo = keep;
            stepper.commands.emit('setValue', keep);
        }
    }

    private refreshStacks(): void {
        const snapshot = this.logic.snapshot;
        if (!snapshot) return;
        // chips behind the table during a hand; the settled event sets the final numbers
        snapshot.context.stacks.forEach((chips, seat) => this.parts.seats[seat].commands.emit('setScore', chips));
    }

    private refreshPot(): void {
        const snapshot = this.logic.snapshot;
        if (!snapshot) return;
        const c = snapshot.context;
        const collected = c.committed.reduce((a, b) => a + b, 0) - c.bets.reduce((a, b) => a + b, 0);
        this.parts.pot.commands.emit('setAmount', collected);
    }

    private showTurn(seat: number | null): void {
        this.parts.seats.forEach((s, i) => s.commands.emit('setActive', { active: seat === i }));
    }

    /** Anchor the position chips beside the portrait, with room for both dealer and small blind heads-up. */
    private placeMarker(kind: keyof HoldemComponents['markers'], seat: number): void {
        this.markerSeats[kind] = seat;
        const anchor = this.parts.seats[seat];
        const marker = this.parts.markers[kind];
        const scale = anchor.scale.x;
        marker.scale.set(scale);
        marker.position.set(anchor.x + 10 * scale, anchor.y + (kind === 'dealer' ? 12 : 42) * scale);
        marker.visible = true;
    }

    // ---------------------------------------------------------------- layout

    protected layout(size: SceneSize): void {
        const { width, height } = size;
        const p = this.parts;
        p.backdrop.commands.emit('setSize', { width, height });
        if (isWide(size)) this.layoutWide(size);
        else this.layoutPortrait(size);
        for (const kind of ['dealer', 'smallBlind', 'bigBlind'] as const) {
            if (p.markers[kind].visible) this.placeMarker(kind, this.markerSeats[kind]);
        }
    }

    private layoutPortrait(size: SceneSize): void {
        const p = this.parts;
        const placer = fitFrame(size, FRAME);
        const { place, center } = placer;

        place(p.discard, 48, 56);
        place(p.deck, FRAME.width - 48, 56);
        // north
        place(p.seats[2], FRAME.width / 2 - p.seats[2].layoutWidth / 2, 4);
        center(p.holes[2], 200, 126);
        place(p.bets[2], 272, 140);
        // west and east
        place(p.seats[1], 4, 132);
        center(p.holes[1], 4 + p.seats[1].layoutWidth / 2, 256);
        place(p.bets[1], 130, 239);
        place(p.seats[3], FRAME.width - 4 - p.seats[3].layoutWidth, 132);
        center(p.holes[3], FRAME.width - 4 - p.seats[3].layoutWidth / 2, 256);
        place(p.bets[3], FRAME.width - 130, 239);
        // middle
        place(p.pot, 200, 222);
        center(p.board, 200, 334);
        place(p.banner, 200, 226);
        // you
        place(p.bets[0], 322, 452);
        center(p.holes[0], 200, 440);
        place(p.seats[0], 8, 510);
        center(p.stepper, 255, 560);
        center(p.actions, 200, FRAME.height - p.actions.layoutHeight - 8);
    }

    /** Desktop: the table on its side. */
    private layoutWide(size: SceneSize): void {
        const p = this.parts;
        const { place, center } = fitFrame(size, WIDE_FRAME);
        place(p.discard, 150, 100);
        place(p.deck, 1050, 100);
        place(p.seats[2], 600 - p.seats[2].layoutWidth / 2, 20);
        center(p.holes[2], 600, 144);
        place(p.bets[2], 700, 190);
        place(p.seats[1], 90, 250);
        center(p.holes[1], 90 + p.seats[1].layoutWidth / 2, 376);
        place(p.bets[1], 260, 330);
        place(p.seats[3], 1110 - p.seats[3].layoutWidth, 250);
        center(p.holes[3], 1110 - p.seats[3].layoutWidth / 2, 376);
        place(p.bets[3], 940, 330);
        place(p.pot, 600, 247);
        center(p.board, 600, 300);
        place(p.banner, 600, 230);
        place(p.bets[0], 700, 450);
        center(p.holes[0], 600, 440);
        place(p.seats[0], 400, 500);
        center(p.stepper, 760, 520);
        center(p.actions, 600, 600);
    }
}

function phaseOf(snapshot: Snapshot): HoldemPhase | null {
    return PHASES.find((phase) => snapshot.hasTag(phase)) ?? null;
}
