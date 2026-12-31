import { distinctUntilChanged, map } from 'rxjs';
import { fadeShown, isShown, cardCode, type Settings } from '../../components';
import { Game } from '../base/Game';
import { showTaken } from '../base/emptySeats';
import { WIDE_FRAME, fitFrame, isWide } from '../base/FrameLayout';
import type { GameHost, SceneSize } from '../base/GameHost';
import type { BlackPeterEmitted, BlackPeterLogic, BlackPeterPhase } from './BlackPeterLogic';
import { BlackPeterFactory, type BlackPeterComponents } from './BlackPeterFactory';
import { DEFAULT_BLACK_PETER_CONFIG, fill, type BlackPeterConfig } from './config';
import { HUMAN, PETER, SEATS, type Seat } from './rules';

export interface BlackPeterCommands {
    /** A fresh game: new deal, pending moves cancelled. */
    restart: void;
}

export interface BlackPeterOutput {
    phase: BlackPeterPhase;
    dealt: void;
    /** A card changed hands. */
    drew: { from: Seat; to: Seat };
    pairLaid: { seat: Seat };
    gameOver: { loser: Seat; win: boolean };
}

type Snapshot = NonNullable<BlackPeterLogic['snapshot']>;

const PHASES: BlackPeterPhase[] = ['humanTurn', 'botTurn', 'settling', 'gameOver'];
/** The table is laid out on this design frame, scaled to fit the scene. */
const FRAME = { width: 400, height: 680 };
/** Pairs wait for the drawn card to arrive before they leave. */
const PAIR_DELAY_MS = 450;
const PAIR_NOTE_MS = 1300;

/**
 * Black Peter against three bots.
 * The factory builds the components and the logic; this class connects them:
 * - the draw row (index) → logic `PICK`
 * - logic announcements (dealt, drew, pairs, game over) → component commands
 * - logic state → counts, turn glow, status text, the row
 */
export class BlackPeterGame extends Game<BlackPeterConfig, BlackPeterCommands, BlackPeterOutput> {
    private readonly factory: BlackPeterFactory;
    private parts!: BlackPeterComponents;
    private logic!: BlackPeterLogic;
    /** Delayed animations of the running game; cleared by a new game. */
    /** Short notes on a seat ("Двойка!") on top of its normal status. */
    private readonly notes = new Map<Seat, string>();
    private recipient: Seat | null = null;

    constructor(settings: Settings<BlackPeterConfig> | undefined, host: GameHost) {
        super('BlackPeter', DEFAULT_BLACK_PETER_CONFIG, settings, host);
        this.factory = new BlackPeterFactory(host, this.config);
        this.onCommand('restart', () => this.newGame());
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    /** The Black Peter picture lives in its own pack: load it before the table's pack. */
    override async start(): Promise<void> {
        await this.host.loadPack(this.factory.peterPack);
        return super.start();
    }

    // ---------------------------------------------------------------- lifecycle

    protected build(): void {
        this.parts = this.factory.createComponents();
        if (this.spectating) this.parts.hand.renderable = false;
        this.logic = this.factory.createLogic();
        this.host.scene.add(...this.sceneOrder());
        this.parts.reveal.visible = false;
        this.bindInput();
        this.bindAnnouncements();
        this.bindState();
    }

    protected run(): void {
        const { botDelay, settleDelay } = this.config;
        this.logic.start({ botDelay, settleDelay });
    }

    protected teardown(): void {
        this.logic?.destroy();
        if (!this.parts) return;
        const parts = this.sceneOrder();
        this.host.scene.remove(...parts);
        for (const part of parts) part.destroy({ children: true });
    }

    /** Back to a clean table and a new deal; late moves and animations of the old game are dropped. */
    private newGame(): void {
        if (!this.isRunning) return;
        this.cancelDelays();
        this.notes.clear();
        const p = this.parts;
        this.tell(p.hand, 'setCards', []);
        this.tell(p.discard, 'setCards', []);
        this.tell(p.reveal, 'setCards', []);
        p.reveal.visible = false;
        this.tell(p.banner, 'hide');
        this.logic.send({ type: 'NEW_GAME' });
    }

    private tell<M extends { commands: { emit(type: never, payload?: never): void } }>(part: M, type: string, payload?: unknown): void {
        (part.commands as unknown as { emit(t: string, p?: unknown): void }).emit(type, payload);
    }


    private sceneOrder() {
        const p = this.parts;
        return [p.backdrop, ...p.seats, p.playerSeat, p.status, p.discard, p.row, p.hand, p.reveal, p.actions, p.banner];
    }

    private seatPart(seat: Seat) {
        return seat === HUMAN ? this.parts.playerSeat : this.parts.seats[seat - 1];
    }

    private name(seat: Seat): string {
        return this.config.names[seat];
    }

    // ---------------------------------------------------------------- player → logic

    private bindInput(): void {
        const { row, actions, hand } = this.parts;
        this.listen(row.output.on('pick'), (index) => this.logic.send({ type: 'PICK', index }));
        this.listen(actions.output.on('action'), (id) => id === 'NEW_GAME' && this.newGame());
        // Only laid-down pairs are public. A card taken by another seat travels face down.
        this.listen(hand.output.on('play'), ({ card, from, rotation }) => {
            if (this.recipient === null) this.parts.discard.commands.emit('receive', { card, from, rotation });
            else hand.commands.emit('transfer', { from, to: this.seatPart(this.recipient).toGlobal({ x: 52, y: 30 }) });
        });
    }

    // ---------------------------------------------------------------- logic announcements → components

    private bindAnnouncements(): void {
        this.listen(this.logic.resumed$, (ctx) => this.onResumed(ctx));
        const logic = this.logic;
        this.listen(logic.on$('dealt'), (e) => this.onDealt(e));
        this.listen(logic.on$('drew'), (e) => this.onDrew(e));
        this.listen(logic.on$('pairsOut'), (e) => this.onPairsOut(e));
        this.listen(logic.on$('gameOver'), (e) => this.onGameOver(e));
    }

    /** The page opened in the middle of a game: the table as it is. */
    private onResumed({ hands, discarded }: Snapshot['context']): void {
        this.tell(this.parts.hand, 'setCards', hands[HUMAN]);
        this.tell(this.parts.discard, 'setCards', discarded);
    }

    private onDealt({ hands }: Extract<BlackPeterEmitted, { type: 'dealt' }>): void {
        const from = this.parts.discard.getGlobalPosition();
        this.parts.hand.commands.emit('sync', { cards: hands[HUMAN], from });
        for (const seat of SEATS) {
            if (seat !== HUMAN && hands[seat].length) this.parts.hand.commands.emit('transfer', { from, to: this.seatPart(seat).toGlobal({ x: 52, y: 30 }), count: hands[seat].length });
        }
        this.notify('dealt');
    }

    private onDrew({ from, to, card }: Extract<BlackPeterEmitted, { type: 'drew' }>): void {
        const { hand, row } = this.parts;
        if (to === HUMAN) {
            // the face shows only now that it is in your hand
            const source = from === HUMAN ? undefined : this.seatPart(from);
            const origin = isShown(row) && row.cardCount > 0 ? row : source;
            this.tell(hand, 'add', { card, from: origin?.toGlobal({ x: origin.width / 2, y: 30 }), flip: true });
        } else if (from === HUMAN) {
            this.recipient = to;
            this.tell(hand, 'play', cardCode(card));
            this.recipient = null;
        } else {
            const center = { x: 52, y: 30 };
            hand.commands.emit('transfer', { from: this.seatPart(from).toGlobal(center), to: this.seatPart(to).toGlobal(center) });
        }
        this.notify('drew', { from, to });
    }

    private onPairsOut({ seat, cards }: Extract<BlackPeterEmitted, { type: 'pairsOut' }>): void {
        this.afterDelay(PAIR_DELAY_MS, () => {
            if (seat === HUMAN && !this.spectating) for (const card of cards) this.tell(this.parts.hand, 'play', cardCode(card));
            else {
                const from = this.seatPart(seat).toGlobal({ x: 52, y: 30 });
                cards.forEach((card, i) => this.tell(this.parts.discard, 'receive', { card, from, delay: i * 80 }));
            }
            this.notes.set(seat, this.config.texts.pair);
            this.refreshSeats();
            this.afterDelay(PAIR_NOTE_MS, () => {
                this.notes.delete(seat);
                this.refreshSeats();
            });
            this.notify('pairLaid', { seat });
        });
    }

    private onGameOver({ loser }: Extract<BlackPeterEmitted, { type: 'gameOver' }>): void {
        this.notify('gameOver', { loser, win: loser !== HUMAN });
    }

    // ---------------------------------------------------------------- logic state → components

    private bindState(): void {
        const state$ = this.logic.state$;
        this.listen(state$.pipe(map((s) => s.context.empty.join()), distinctUntilChanged()), () => showTaken(this.logic.snapshot?.context.empty ?? [], SEATS.map((seat) => this.seatPart(seat))));
        this.listen(state$.pipe(map(phaseOf), distinctUntilChanged()), (phase) => phase && this.notify('phase', phase));
        this.listen(state$.pipe(map((s) => s.context.hands.map((h) => h.length).join()), distinctUntilChanged()), () => this.refreshSeats());
        this.listen(state$.pipe(map((s) => `${phaseOf(s)}|${s.context.turn}|${s.context.donor}|${s.context.loser}`), distinctUntilChanged()), () => this.showTurn());
        this.listen(state$.pipe(map((s) => `${phaseOf(s) === 'humanTurn'}|${s.context.donor === null ? 0 : s.context.hands[s.context.donor].length}`), distinctUntilChanged()), () => this.showRow());
    }

    /** Counts on every seat and „Готово“ on the empty ones. */
    private refreshSeats(): void {
        const hands = this.logic.snapshot?.context.hands;
        if (!hands) return;
        for (const seat of SEATS) {
            const part = this.seatPart(seat);
            this.tell(part, 'setCardCount', hands[seat].length);
            this.tell(part, 'setStatus', this.notes.get(seat) ?? (hands[seat].length === 0 ? this.config.texts.done : ''));
        }
    }

    private showRow(): void {
        const context = this.logic.snapshot?.context;
        if (!context) return;
        const mine = !this.spectating && this.logic.snapshot !== null && phaseOf(this.logic.snapshot) === 'humanTurn' && context.donor !== null;
        fadeShown(this.parts.row, mine);
        this.tell(this.parts.row, 'setCount', mine && context.donor !== null ? context.hands[context.donor].length : 0);
        this.tell(this.parts.row, 'setActive', mine);
    }

    private showTurn(): void {
        const snapshot = this.logic.snapshot;
        if (!snapshot) return;
        const { turn, donor, loser, hands } = snapshot.context;
        const phase = phaseOf(snapshot);
        const over = phase === 'gameOver';
        fadeShown(this.parts.actions, over);
        for (const seat of SEATS) this.tell(this.seatPart(seat), 'setActive', { active: !over && seat === turn });
        const { status, banner, reveal } = this.parts;
        const t = this.config.texts;
        if (over && loser !== null) {
            const text = loser === HUMAN ? t.loserYou : fill(t.loser, { name: this.name(loser) });
            this.tell(status, 'setText', text);
            this.tell(banner, 'show', { title: text, result: true, tone: loser === HUMAN ? 'danger' : 'success' });
            this.tell(reveal, 'sync', { cards: [PETER], from: this.parts.hand.cardPoint() });
            fadeShown(reveal, true);
        } else if (phase === 'humanTurn' && donor !== null) {
            this.tell(status, 'setText', fill(t.drawFrom, { name: this.name(donor) }));
        } else if (phase === 'botTurn' && donor !== null && hands[donor]) {
            this.tell(status, 'setText', fill(t.botDraws, { name: this.name(turn), from: this.name(donor) }));
        }
    }

    // ---------------------------------------------------------------- layout

    protected layout(size: SceneSize): void {
        const p = this.parts;
        p.backdrop.commands.emit('setSize', size);
        p.backdrop.commands.emit('setTexts', { title: size.topInset ? '' : this.config.texts.title, subtitle: this.config.texts.subtitle });
        if (isWide(size)) return this.layoutWide(size);
        const { place, center } = fitFrame(size, FRAME);
        p.seats.forEach((seat, i) => place(seat, 70 + i * 130 - seat.layoutWidth / 2, 62));
        place(p.status, (FRAME.width - p.status.layoutWidth) / 2, 192);
        center(p.row, FRAME.width / 2, 244);
        center(p.reveal, FRAME.width / 2, 240);
        place(p.banner, FRAME.width / 2, 500);
        center(p.hand, FRAME.width / 2, 436);
        if (this.spectating) center(p.playerSeat, FRAME.width / 2, 542);
        else place(p.playerSeat, 14, 572);
        place(p.discard, 346, 420);
        center(p.actions, FRAME.width / 2 + 52, 604);
    }

    private layoutWide(size: SceneSize): void {
        const p = this.parts;
        const { place, center } = fitFrame(size, WIDE_FRAME);
        p.seats.forEach((seat, i) => place(seat, 300 + i * 300 - seat.layoutWidth / 2, 70));
        place(p.status, 600 - p.status.layoutWidth / 2, 196);
        center(p.row, 600, 232);
        center(p.reveal, 600, 220);
        place(p.banner, 600, 480);
        center(p.hand, 600, 420);
        if (this.spectating) center(p.playerSeat, 600, 470);
        else place(p.playerSeat, 220, 470);
        place(p.discard, 960, 450);
        center(p.actions, 600, 590);
    }
}

function phaseOf(snapshot: Snapshot): BlackPeterPhase | null {
    return PHASES.find((phase) => snapshot.hasTag(phase)) ?? null;
}
