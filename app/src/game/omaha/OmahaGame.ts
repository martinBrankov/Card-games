import { distinctUntilChanged, map } from 'rxjs';
import { fadeShown, type CardData, type Settings } from '../../components';
import { Game } from '../base/Game';
import type { GameHost, SceneSize } from '../base/GameHost';
import { showTaken } from '../base/emptySeats';
import { WIDE_FRAME, fitFrame, isWide } from '../base/FrameLayout';
import { OmahaFactory, type OmahaComponents } from './OmahaFactory';
import type { OmahaEmitted, OmahaEvent, OmahaLogic, OmahaPhase } from './OmahaLogic';
import { DEFAULT_OMAHA_CONFIG, type OmahaConfig } from './config';
import { legalMoves, pot } from './moves';
import { DEFAULT_RULES, type OmahaRules } from './rules';
import type { ActionKind } from './types';

export interface OmahaCommands {
    /** Start over with full chips. */
    restart: void;
}

export interface OmahaOutput {
    phase: OmahaPhase;
    cardDealt: { to: number | 'board' };
    cardRevealed: void;
    chipsMoved: number;
    handEnd: { win: boolean; amount: number };
    gameOver: { won: boolean };
}

type Snapshot = NonNullable<OmahaLogic['snapshot']>;
type ActionId = 'FOLD' | 'CALL' | 'POT' | 'RAISE' | 'NEXT_HAND' | 'NEW_GAME';

/** Which buttons each phase shows. */
const PHASE_ACTIONS: Record<OmahaPhase, ActionId[]> = {
    betting: ['FOLD', 'CALL', 'POT', 'RAISE'],
    waiting: ['FOLD', 'CALL', 'POT', 'RAISE'],
    handOver: ['NEXT_HAND'],
    gameOver: ['NEW_GAME'],
};
const PHASES = Object.keys(PHASE_ACTIONS) as OmahaPhase[];
const ALL_ACTIONS: ActionId[] = ['FOLD', 'CALL', 'POT', 'RAISE', 'NEXT_HAND', 'NEW_GAME'];

/** The table is laid out on this design frame, scaled to fit the scene. */
const FRAME = { width: 400, height: 800 };
const STREET_BY_BOARD: Record<number, 'flop' | 'turn' | 'river'> = { 3: 'flop', 4: 'turn', 5: 'river' };
const GAME_OVER_PAUSE_MS = 1800;
/** Wide frame: how far right of the middle the stepper and the buttons sit, and the stepper's y. */
const WIDE_CONTROLS_DX = 360;
const WIDE_CONTROLS_Y = 520;

/** What a seat's line under its name is made of. */
interface SeatNote {
    kind: ActionKind | null;
    amount: number;
    extra: string;
}

/**
 * Pot-Limit Pot-Limit Omaha: you and two bots, four private cards each, virtual chips.
 * The factory builds the components and the logic; this class only connects them:
 * - player input (action bar, raise stepper) → logic events
 * - logic announcements (card dealt, bet, showdown…) → component commands
 */
export class OmahaGame extends Game<OmahaConfig, OmahaCommands, OmahaOutput> {
    private readonly factory: OmahaFactory;
    private size: SceneSize = { width: 390, height: 844 };
    private parts!: OmahaComponents;
    private logic!: OmahaLogic;
    private dealer = 0;
    private turn: number | null = null;
    private readonly notes: SeatNote[] = Array.from({ length: 3 }, () => ({ kind: null, amount: 0, extra: '' }));
    private boardCards: CardData[] = [];

    constructor(settings: Settings<OmahaConfig> | undefined, host: GameHost) {
        super('Omaha', DEFAULT_OMAHA_CONFIG, settings, host);
        this.factory = new OmahaFactory(host, this.config);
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

    private get rules(): OmahaRules {
        return { ...DEFAULT_RULES, ...this.config.rules };
    }

    /** Back to front. */
    private sceneOrder() {
        const p = this.parts;
        return [p.backdrop, p.street, p.board, p.pot, p.info, ...p.holes, ...p.bets, ...p.seats, p.stepper, p.actions, p.hint, p.banner];
    }

    // ---------------------------------------------------------------- player → logic

    private bindPlayerInput(): void {
        const { actions, stepper } = this.parts;
        this.listen(actions.output.on('action'), (id) => {
            if (id === 'RAISE') this.logic.send({ type: 'RAISE', to: this.raiseTo });
            else if (id === 'POT') this.setPotRaise();
            else this.logic.send({ type: id } as OmahaEvent);
        });
        this.listen(stepper.output.on('change'), (value) => {
            this.raiseTo = value;
            this.refreshRaiseLabel();
        });
    }

    /** What the stepper shows: the total the player raises to. */
    private raiseTo = 0;

    /** „Пот“: the stepper jumps to the biggest raise the pot allows. The raise itself still needs its own tap. */
    private setPotRaise(): void {
        const snapshot = this.logic.snapshot;
        if (!snapshot?.hasTag('betting')) return;
        const m = legalMoves(snapshot.context, 0);
        if (!m.canRaise) return;
        this.raiseTo = m.maxRaiseTo;
        this.parts.stepper.commands.emit('setValue', m.maxRaiseTo);
        this.refreshRaiseLabel();
    }

    // ---------------------------------------------------------------- logic announcements → components

    private bindAnnouncements(): void {
        this.listen(this.logic.resumed$, (ctx) => this.onResumed(ctx));
        const logic = this.logic;
        this.listen(logic.on$('handStarted'), ({ dealer }) => this.onHandStarted(dealer));
        this.listen(logic.on$('dealt'), (e) => this.onDealt(e));
        this.listen(logic.on$('action'), (e) => this.onAction(e));
        this.listen(logic.on$('betsCollected'), () => this.onBetsCollected());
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
        this.onHandStarted(ctx.dealer);
        ctx.hole.forEach((cards, seat) => {
            p.holes[seat].commands.emit('setCards', []);
            if (ctx.out[seat] || ctx.folded[seat]) return;
            for (const card of cards) p.holes[seat].commands.emit('add', { card, faceDown: seat !== 0 });
        });
        this.boardCards = [...ctx.board];
        p.board.commands.emit('setCards', this.boardCards);
        if (ctx.board.length) p.street.commands.emit('setText', this.config.texts.streets[STREET_BY_BOARD[ctx.board.length] ?? 'river']);
        ctx.bets.forEach((amount, seat) => {
            p.bets[seat].commands.emit('setAmount', amount);
            this.note(seat, ctx.last[seat], amount);
        });
    }

    private onHandStarted(dealer: number): void {
        this.dealer = dealer;
        this.boardCards = [];
        this.parts.banner.commands.emit('hide');
        this.parts.board.commands.emit('clear');
        this.parts.street.commands.emit('setText', this.config.texts.streets.preflop);
        this.parts.seats.forEach((_, seat) => this.note(seat, null));
    }

    private onDealt({ to, card, order }: Extract<OmahaEmitted, { type: 'dealt' }>): void {
        this.afterDelay(order * this.rules.dealGap, () => {
            if (to === 'board') {
                this.boardCards = [...this.boardCards, card];
                this.parts.board.commands.emit('setCards', this.boardCards);
                this.parts.street.commands.emit('setText', this.config.texts.streets[STREET_BY_BOARD[this.boardCards.length] ?? 'river']);
            } else {
                // bots' cards stay face down until the showdown
                this.parts.holes[to].commands.emit('add', { card, from: this.parts.board.getGlobalPosition(), faceDown: to !== 0, flip: to === 0 });
            }
            this.notify('cardDealt', { to });
        });
    }

    private onAction({ seat, kind, amount }: Extract<OmahaEmitted, { type: 'action' }>): void {
        // Action amounts are cumulative for this street. Animate only the new chips.
        const paid = amount - this.parts.bets[seat].value;
        if (paid > 0 && kind !== 'fold' && kind !== 'check') this.parts.seats[seat].commands.emit('wager', { amount: paid, to: this.parts.pot.toGlobal({ x: 85, y: 20 }) });
        this.parts.bets[seat].commands.emit('setAmount', amount);
        this.note(seat, kind, amount);
        if (kind === 'fold') {
            const to = this.parts.board.getGlobalPosition();
            this.parts.holes[seat].commands.emit('sync', { cards: [], from: to, to });
        }
        if (kind !== 'fold' && kind !== 'check') this.notify('chipsMoved', amount);
    }

    private onBetsCollected(): void {
        this.parts.bets.forEach((bet) => bet.commands.emit('setAmount', 0));
        this.parts.seats.forEach((_, seat) => this.note(seat, null));
    }

    private onShowdown(seats: number[]): void {
        for (const seat of seats) {
            // the player's own cards are open already, but not for somebody who watches
            this.parts.holes[seat].commands.emit('setFaces', this.logic.snapshot?.context.hole[seat] ?? []);
            this.parts.holes[seat].commands.emit('reveal');
        }
        this.parts.street.commands.emit('setText', this.config.texts.streets.showdown);
        this.notify('cardRevealed');
    }

    private onSettled({ winners, showdown, stacks, pots }: Extract<OmahaEmitted, { type: 'settled' }>): void {
        const p = this.parts;
        const texts = this.config.texts;
        p.bets.forEach((bet) => bet.commands.emit('setAmount', 0));
        this.settledPots = pots;
        stacks.forEach((chips, seat) => p.seats[seat].commands.emit('setScore', chips));
        const first = winners[0];
        if (!first) return;
        // the banner speaks to the player: their own share when they won something, else the whole pot
        const mine = winners.find((w) => w.seat === 0);
        const shown = mine ?? first;
        const title = winners.length > 1 ? texts.split : mine ? texts.youWin : texts.botWins.replace('{name}', this.config.names[first.seat]);
        const amount = mine ? mine.amount : winners.reduce((sum, w) => sum + w.amount, 0);
        const how = shown.hand ?? (showdown ? '' : texts.uncontested);
        p.banner.commands.emit('show', { title, subtitle: `${how ? how + ' · ' : ''}+${this.factory.money(amount)}`, tone: mine ? 'success' : 'info' });
        winners.forEach((w) => this.note(w.seat, null, 0, `+${this.factory.money(w.amount)}`));
        this.refreshInfo();
        this.notify('handEnd', { win: !!mine, amount });
    }

    private onTableCleared(): void {
        const p = this.parts;
        // cards of the old hand still on their way must not land on the new table
        this.cancelDelays();
        for (const hand of p.holes) hand.commands.emit('playAll');
        p.board.commands.emit('clear');
        this.boardCards = [];
        this.settledPots = null;
        p.banner.commands.emit('hide');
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
        p.seats.forEach((_, i) => this.note(i, null));
    }

    /** What a seat did last (or won); the line under its name is redrawn. */
    private note(seat: number, kind: ActionKind | null, amount = 0, extra = ''): void {
        this.notes[seat] = { kind, amount, extra };
        this.showStatus(seat);
    }

    /** The small line under a seat: the button, whose turn it is (in words too) and what the seat did. */
    private showStatus(seat: number): void {
        const texts = this.config.texts;
        const { kind, amount, extra } = this.notes[seat];
        const parts: string[] = [];
        if (seat === this.dealer) parts.push(texts.dealer);
        if (seat === this.turn) parts.push(seat === 0 ? texts.yourTurn : '▶︎');
        if (extra) parts.push(extra);
        else if (kind) parts.push(kind === 'call' || kind === 'raise' ? `${texts.status[kind]} ${amount}` : texts.status[kind]);
        this.parts.seats[seat].commands.emit('setStatus', parts.join(' · '));
    }

    /** Main and side pots of the hand that just ended (null during a hand). */
    private settledPots: { amount: number; eligible: number[] }[] | null = null;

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

    /** Only the seats somebody has; a lone opponent sits on the left. */
    private showSeats(): void {
        const { seats, holes, bets } = this.parts;
        showTaken(this.logic.snapshot?.context.empty ?? [], seats, holes, bets);
        this.layout(this.size);
    }

    private showPhase(phase: OmahaPhase | null): void {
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
        if (type === 'RAISE' || type === 'POT') return snapshot.hasTag('betting') && legalMoves(snapshot.context, 0).canRaise;
        return snapshot.can({ type } as OmahaEvent);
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
        this.refreshRaiseLabel();
        this.refreshInfo();
    }

    /** The raise button names the amount it raises to. */
    private refreshRaiseLabel(): void {
        const texts = this.config.texts.actions;
        const snapshot = this.logic.snapshot;
        const allIn = snapshot !== null && this.raiseTo >= snapshot.context.bets[0] + snapshot.context.stacks[0];
        this.parts.actions.commands.emit('setLabel', { id: 'RAISE', label: allIn ? texts.allIn : `${texts.raise} ${this.raiseTo}` });
    }

    private refreshStacks(): void {
        const snapshot = this.logic.snapshot;
        if (!snapshot) return;
        // chips behind the table during a hand; the settled event sets the final numbers
        snapshot.context.stacks.forEach((chips, seat) => this.parts.seats[seat].commands.emit('setScore', chips));
    }

    /** The whole pot, all the time: earlier streets and the bets in front of the seats. */
    private refreshPot(): void {
        const snapshot = this.logic.snapshot;
        if (!snapshot) return;
        const total = this.settledPots ? this.settledPots.reduce((sum, pt) => sum + pt.amount, 0) : pot(snapshot.context);
        this.parts.pot.commands.emit('setText', `${this.config.texts.pot} ${this.factory.money(total)}`);
        this.refreshInfo();
    }

    /** The line under the pot: what the player pays, who is thinking, or at the end the main and side pots. */
    private refreshInfo(): void {
        const snapshot = this.logic.snapshot;
        if (!snapshot) return;
        const t = this.config.texts;
        let text = '';
        if (snapshot.hasTag('handOver') && this.settledPots) {
            if (this.settledPots.length > 1) text = this.settledPots.map((pt, i) => `${i === 0 ? t.pots.main : t.pots.side} ${pt.amount}`).join(' · ');
        } else if (snapshot.hasTag('betting')) {
            text = t.toCall.replace('{n}', String(legalMoves(snapshot.context, 0).toCall));
        } else if (snapshot.context.toAct !== null) {
            text = `${t.waiting}: ${this.config.names[snapshot.context.toAct]}`;
        }
        this.parts.info.commands.emit('setText', text);
        fadeShown(this.parts.info, text !== '');
    }

    private showTurn(seat: number | null): void {
        this.turn = seat;
        this.parts.seats.forEach((s, i) => {
            s.commands.emit('setActive', { active: seat === i });
            this.showStatus(i);
        });
        this.refreshInfo();
    }

    // ---------------------------------------------------------------- layout

    protected layout(size: SceneSize): void {
        this.size = size;
        const { width, height } = size;
        const p = this.parts;
        p.backdrop.commands.emit('setSize', { width, height });
        if (isWide(size)) return this.layoutWide(size);
        const { place, center } = fitFrame(size, FRAME);
        this.layoutTable(place, center, FRAME.width / 2, 0);
    }

    /** Desktop: the same table in the middle of a wide frame, the stake controls on the right of your cards, the hint on the left. */
    private layoutWide(size: SceneSize): void {
        const { place, center } = fitFrame(size, WIDE_FRAME);
        const mx = WIDE_FRAME.width / 2;
        this.layoutTable(place, center, mx, 0);
        const p = this.parts;
        center(p.stepper, mx + WIDE_CONTROLS_DX, WIDE_CONTROLS_Y);
        center(p.actions, mx + WIDE_CONTROLS_DX, WIDE_CONTROLS_Y + 64);
        place(p.hint, mx - WIDE_CONTROLS_DX - 150, WIDE_CONTROLS_Y + 64);
    }

    /** The one column of the table, around the horizontal middle `mx`. */
    private layoutTable(place: (part: any, x: number, y: number) => void, center: (part: any, x: number, y: number) => void, mx: number, top: number): void {
        const p = this.parts;
        const y = (v: number) => top + v;
        const half = FRAME.width / 2 - 8;
        // bots on the top, one at each side
        const empty = this.logic.snapshot?.context.empty ?? [];
        // a lone opponent sits on the left: in the middle the plate with the time would cover the face
        const lone = empty[1] || empty[2];
        const left = mx - half + p.seats[1].layoutWidth / 2;
        const right = lone ? left : mx + half - p.seats[2].layoutWidth / 2;
        place(p.seats[1], left - p.seats[1].layoutWidth / 2, y(0));
        place(p.seats[2], right - p.seats[2].layoutWidth / 2, y(0));
        center(p.holes[1], left, y(119));
        center(p.holes[2], right, y(119));
        place(p.bets[1], mx - 130, y(213));
        place(p.bets[2], lone ? mx - 130 : mx + 130, y(213));
        // the middle: street, five places, pot, what to pay
        place(p.street, mx - 80, y(204));
        place(p.board, mx, y(290));
        place(p.pot, mx - 85, y(346));
        place(p.info, mx - 130, y(392));
        place(p.banner, mx, y(150));
        // you
        center(p.holes[0], mx, y(416));
        place(p.bets[0], mx + 166, y(442));
        place(p.seats[0], mx - p.seats[0].layoutWidth / 2, y(526));
        center(p.stepper, mx, y(650));
        center(p.actions, mx, y(710));
        place(p.hint, mx - 150, y(756));
    }
}

function phaseOf(snapshot: Snapshot): OmahaPhase | null {
    return PHASES.find((phase) => snapshot.hasTag(phase)) ?? null;
}
