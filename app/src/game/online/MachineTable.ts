import { initialTransition, transition, type AnyMachineSnapshot, type AnyStateMachine } from 'xstate';
import { Mask, type Hiding } from './hiding';
import { winnersOf } from './winners';
import type { TableCore, TableGame, TableHost, TableView } from './TableGame';

/** A state of the machine where somebody has to play: its name when it is the player, and when it is somebody else. */
export interface TurnState {
    mine: string;
    theirs: string;
    /** Several `mine` states share one `theirs`: whether this one is meant (the data from the side of whoever plays). */
    when?(context: any): boolean;
}

/** A phase everybody plays at the same time, each for themselves (placing the fleet, choosing cards to pass). */
export interface SoloPhase {
    /** The tag of the machine's state. */
    tag: string;
    /** The event that says „I am ready“; it is not sent to the machine before everybody is. */
    ready: string;
    /** It is a preparation and not a move: whoever is slow gets a ready one instead of losing. */
    setup?: boolean;
    /**
     * Puts the parts together: by relative seat of the table's own side (0 = the machine's player) what each made and
     * the event they were ready with; null: a bot, or somebody who was too slow or left.
     */
    merge(context: any, parts: ({ context: any; event: any } | null)[]): { context: any; event: any };
}

/** A question to the opponent that ends the game when they agree (a draw). */
export interface TableOffer {
    event: string;
    agree(context: any): { context: any; events: any[] };
    /** The state after it. */
    state: string;
    declined: { type: string };
}

/** What the table itself does in a state after `ms`: events for the machine, or the data as it is after that. */
export interface Drive {
    ms: number;
    event?(): any;
    put?(): { context: any; events: any[]; state?: string };
}

/** How a game against the computer is played by people on the server: one small object per game (`<game>/online.ts`). */
export interface TableRules {
    id: string;
    seats: number;
    /** Played by fewer too: the machine's input then has `empty` (by relative seat), and its data keeps it under this key. */
    minSeats?: number;
    names: TableGame['names'];
    logic(): { readonly definition: unknown };
    /** Input of the machine. */
    input?: Record<string, unknown> | ((random: () => number, variant?: string) => Record<string, unknown>);
    turns: readonly TurnState[];
    /** Games whose data and not their state says who plays: the relative seat (then `turns` is empty); null: nobody. */
    who?(context: any, state: string): number | null;
    /**
     * What the table does by itself: how a shot ends, the next turn after a pause, a bot's move that is not in the
     * machine. `bot`: a bot is on turn; `rival`: another person plays too.
     */
    drive?(context: any, state: string, at: { bot: boolean; rival: boolean; random: () => number; pace: number }): Drive | null;
    /** An event that another person has to answer before the machine knows how it ends (a penalty kick). */
    intercept?(context: any, event: any): { context: any; events: any[] } | null;
    /** A new game always starts the machine from its beginning. */
    fresh?: boolean;
    /** The relative seat on turn (0 = the machine's player). Two seats: not needed. */
    onTurn?(context: any, state: string): number;
    /** States where nobody plays yet but the next one is known: the machine must already stand on their side. */
    align?: readonly string[];
    /** The data (and events) as the seat `by` places further sees it (`turner`). */
    turn<T>(value: T, by: number): T;
    /** A state that waits for certain seats only: they confirm what they saw (bots at once). */
    confirm?: { state: string; event: string; seats(context: any): number[] };
    /** What another player sees before a change arrives (a shell on its way): it stands until their game sends `until`. */
    before?(view: TableView): TableView | null;
    /** The data for a new game after one with the same people, before the machine starts it (the colours change). */
    renew?(context: any): any;
    /** The player leaves an unfinished move to a bot (the data before that move). */
    takeover?(context: any): any;
    /** Last touch on a view, already from the viewer's side. */
    view?(view: Seen): Seen;
    hide?: Hiding;
    solo?: SoloPhase;
    offer?: TableOffer;
    /** Events the player may send when it is not their turn. */
    anytime?: readonly string[];
    /** Checks and corrects an event from outside; null: not allowed. The machine's own guards come after it. */
    clean?(event: any, random: () => number): any | null;
    /** Relative seats that no longer play (without chips); they only watch. */
    out?(context: any): number[];
    /** Tags of the end of a game, where a new one may start (default: over, gameOver, matchOver). */
    over?: readonly string[];
    /** Events that start a new game (default: NEW_GAME, NEW_MATCH, NEW_ROUND). */
    restart?: readonly string[];
    /** `rotate` (default): the next seat starts a new game; `keep`: the game changes the starter by itself. */
    starter?: 'rotate' | 'keep';
    teams?: boolean;
}

export interface Seen {
    state: any;
    context: any;
    events: any[];
    /** This player has already answered and waits for the others. */
    waiting: boolean;
    until?: string;
    hold?: number;
    pass?: boolean;
}

export const OVER_TAGS = ['over', 'gameOver', 'matchOver'];
export const RESTARTS = ['NEW_GAME', 'NEW_MATCH', 'NEW_ROUND'];
/** The client asked for `logic.start()` again: the machine starts from its beginning. */
export const START_AGAIN = '@start';

/** Time to prepare before the first move (`SoloPhase.setup`). */
const SETUP_MS = 90_000;
/** How long the others are waited for: after an animation, for the next hand, for a new game. */
const ANIMATION_MS = 7_000;
const NEXT_MS = 20_000;
const CONFIRM_MS = 1_200;
const REMATCH_MS = 30_000;
/** After a finished game the table stays this long. */
const IDLE_MS = 180_000;
/** Every accepted step gives a new time; a turn of many steps may not take longer than this many times. */
const LONGEST_TURN = 6;

type Handle = ReturnType<typeof setTimeout>;

/** The innermost state's name of a machine value. */
export const leafOf = (value: any): string => (typeof value === 'string' ? value : leafOf(Object.values(value)[0]));
const withLeaf = (value: any, name: string): any =>
    typeof value === 'string' ? name : { [Object.keys(value)[0]]: withLeaf(Object.values(value)[0], name) };

/**
 * One table of a game whose rules are an XState machine written for „the player against the computer“.
 *
 * The machine runs here, unchanged, and always stands on the side of whoever is on turn: when the turn goes to another
 * person the data is turned (`rules.turn`) and the machine moves from „somebody else plays“ to „the player plays“;
 * when it goes to a bot the machine stands on another seat, so the game's own bot moves. Every player gets the data from
 * their own side, without hidden cards.
 */
export class MachineTable implements TableCore {
    private readonly machine: AnyStateMachine;
    private snapshot!: AnyMachineSnapshot;
    /** The seat on whose side the machine stands. */
    private frame = 0;
    private starter = 0;
    /** The seat that has the player's colour of the game against the computer; the others follow in playing order. */
    private home = 0;
    private readonly timers = new Set<Handle>();
    private turnTimer?: Handle;
    private voteTimer?: Handle;
    private deadline = 0;
    private turnStarted = 0;
    private turnKey = '';
    private readonly votes = new Map<number, any>();
    private masks: Mask[] = [];
    /** The hidden cards of those who watch, by the seat from whose side they do. */
    private readonly watchers = new Map<number, Mask>();
    private solo: { snapshots: Map<number, AnyMachineSnapshot>; ready: Map<number, any> } | null = null;
    private offer: { from: number; to: number } | null = null;
    private readonly offered = new Set<number>();
    private left = false;
    private disposed = false;
    private paused = false;
    /** The end of this game was told (`host.finish`). */
    private told = false;

    constructor(private readonly rules: TableRules, private readonly host: TableHost) {
        this.machine = rules.logic().definition as AnyStateMachine;
    }

    start(): void {
        this.starter = this.taken(Math.floor(this.host.random() * this.rules.seats));
        this.begin();
    }

    private isEmpty(seat: number): boolean {
        return this.host.empty?.includes(seat) ?? false;
    }

    /** This seat, or the next one where somebody sits. */
    private taken(seat: number): number {
        return this.seatsOf(seat).find((s) => !this.isEmpty(s))!;
    }

    private begin(): void {
        this.frame = this.home = this.starter;
        this.watchers.clear();
        this.masks = Array.from({ length: this.rules.seats }, () => new Mask(this.rules.hide ?? { seen: () => [] }, this.host.random));
        const [snapshot, actions] = initialTransition(this.machine, { random: this.host.random, ...(this.host.empty?.length ? { empty: this.seatsOf(this.starter).map((s) => this.isEmpty(s)) } : {}), ...(typeof this.rules.input === 'function' ? this.rules.input(this.host.random, this.host.variant) : this.rules.input) } as never);
        this.commit(snapshot as AnyMachineSnapshot, actions as any[]);
    }

    dispose(): void {
        this.disposed = true;
        this.clearTimers();
        clearTimeout(this.turnTimer);
        clearTimeout(this.voteTimer);
    }

    // ---------------------------------------------------------------- what the players send

    message(seat: number, type: string, payload: any): void {
        if (this.disposed || this.paused) return;
        if (type === 'table:answer') return this.answer(seat, payload?.yes === true);
        if (type !== 'table:event') return;
        const raw = payload?.event;
        if (!raw || typeof raw !== 'object' || typeof raw.type !== 'string' || raw.type.length > 40 || /^(xstate|done|error)\./.test(raw.type)) return;
        const restart = raw.type === START_AGAIN || (this.rules.restart ?? RESTARTS).includes(raw.type);
        if (restart) return this.isOver ? this.vote(seat, raw, REMATCH_MS, true) : this.host.send(seat, 'table:playing', {});
        const event = this.rules.clean ? this.rules.clean(raw, this.host.random) : raw;
        if (!event) return;
        if (this.solo) return this.soloEvent(seat, event);
        if (this.rules.offer?.event === event.type && this.ask(seat)) return;
        const actor = this.actor;
        if (actor === null) {
            if (this.can(this.snapshot, event)) this.vote(seat, event, /DONE/.test(event.type) ? ANIMATION_MS : NEXT_MS, false);
            return;
        }
        if (actor === seat) {
            if (!this.can(this.snapshot, event)) return this.sendView(seat, []); // the screen may be behind: show it how things are
            const asked = this.rival(seat) ? this.rules.intercept?.(this.snapshot.context, event) : null;
            return asked ? this.put(asked) : this.step(event);
        }
        if (!this.rules.anytime?.includes(event.type) && this.rules.offer?.event !== event.type) return;
        this.moveFrame(seat);
        if (this.can(this.snapshot, event)) this.step(event);
        else if (this.settle()) this.schedule();
    }

    /** The guards look into data from outside: an event they cannot read is not allowed. */
    private can(snapshot: AnyMachineSnapshot, event: any): boolean {
        try {
            return snapshot.can(event);
        } catch {
            return false;
        }
    }

    private step(event: any): void {
        let result;
        try {
            result = transition(this.machine, this.snapshot, event);
        } catch (error) {
            console.error(`[${this.rules.id}] ${event?.type}`, error);
            return;
        }
        this.commit(result[0] as AnyMachineSnapshot, result[1] as any[]);
    }

    /** The data as it is after something the machine did not do itself. */
    private put({ context, events, state }: { context: any; events: any[]; state?: string }): void {
        const snapshot = this.resolve(state === undefined ? this.snapshot.value : state, context);
        this.commit(snapshot, events.map((event) => ({ type: 'xstate.emit', params: { event } })), true);
    }

    private sideOf(seat: number): number {
        return (seat - this.home + this.rules.seats) % this.rules.seats;
    }

    private rival(seat: number): boolean {
        return this.people().some((s) => s !== seat);
    }

    private ask(seat: number): boolean {
        const to = this.seatsOf(seat).find((s) => s !== seat && this.host.isHuman(s));
        if (to === undefined) return false; // the bot decides (the machine's own guard)
        if (this.isOver || this.offered.has(seat)) return true;
        this.offered.add(seat);
        if (this.offer) {
            // both asked: they agree
            if (this.offer.from === to) this.agree();
            return true;
        }
        this.offer = { from: seat, to };
        this.host.send(to, 'table:ask', { event: this.rules.offer!.event });
        return true;
    }

    private agree(): void {
        this.offer = null;
        const { context, events } = this.rules.offer!.agree(this.snapshot.context);
        const snapshot = this.machine.resolveState({ value: this.rules.offer!.state, context } as never) as AnyMachineSnapshot;
        this.commit(snapshot, events.map((event) => ({ type: 'xstate.emit', params: { event } })), true);
    }

    private answer(seat: number, yes: boolean): void {
        if (!this.offer || this.offer.to !== seat || this.isOver) return;
        if (yes) return this.agree();
        const from = this.offer.from;
        this.offer = null;
        this.sendView(from, [this.rules.offer!.declined]);
    }

    // ---------------------------------------------------------------- things everybody has to agree to

    private voters(): number[] {
        const out = new Set((this.isOver ? [] : this.rules.out?.(this.snapshot.context) ?? []).map((rel) => (rel + this.frame) % this.rules.seats));
        const asked = this.confirming?.seats(this.snapshot.context).map((rel) => (rel + this.frame) % this.rules.seats);
        const here = this.people().filter((s) => this.host.isPresent(s));
        if (asked) return here.filter((s) => asked.includes(s));
        const playing = here.filter((s) => !out.has(s));
        return playing.length ? playing : here; // only bots still play: whoever watches turns the pages
    }

    private get confirming(): TableRules['confirm'] | null {
        const { confirm } = this.rules;
        return confirm?.state === leafOf(this.snapshot.value) ? confirm : null;
    }

    private vote(seat: number, event: any, ms: number, restart: boolean): void {
        if (restart && this.left && this.host.people > 1 && this.people().length === 1) return this.host.send(seat, 'table:search', {});
        const voters = this.voters();
        if (!voters.includes(seat)) return;
        this.votes.set(seat, event);
        if (voters.every((s) => this.votes.has(s))) return this.carry(event, restart);
        if (!/DONE/.test(event.type)) {
            this.sendView(seat, [], true);
            for (const s of voters) if (!this.votes.has(s)) this.host.send(s, 'table:hurry', { restart, ms: ms * this.host.pace });
        }
        if (this.voteTimer) return;
        this.voteTimer = setTimeout(() => {
            if (restart) for (const s of this.people()) if (!this.votes.has(s)) this.host.dismiss(s);
            if (!this.disposed) this.carry(event, restart);
        }, ms * this.host.pace);
    }

    private carry(event: any, restart: boolean): void {
        this.votes.clear();
        clearTimeout(this.voteTimer);
        this.voteTimer = undefined;
        if (restart) {
            this.starter = this.taken((this.starter + 1) % this.rules.seats);
            if (event.type === START_AGAIN || this.rules.fresh) return this.begin();
            if (this.rules.renew) this.snapshot = this.resolve(this.snapshot.value, this.rules.renew(this.snapshot.context));
            if (this.rules.starter !== 'keep') {
                this.moveFrame(this.starter, false);
                this.home = this.starter; // the colours go round with the first move
            }
        }
        if (this.can(this.snapshot, event)) this.step(event);
    }

    // ---------------------------------------------------------------- everybody for themselves

    private soloEvent(seat: number, event: any): void {
        const solo = this.solo!;
        const own = solo.snapshots.get(seat);
        if (!own || solo.ready.has(seat) || !this.can(own, event)) return;
        if (event.type === this.rules.solo!.ready) {
            solo.ready.set(seat, event);
            this.sendView(seat, [], true);
            return this.soloDone(false);
        }
        const [next, actions] = transition(this.machine, own, event);
        solo.snapshots.set(seat, next as AnyMachineSnapshot);
        this.sendView(seat, emitted(actions as any[]));
    }

    private soloDone(late: boolean): void {
        const solo = this.solo;
        if (!solo || (!late && this.people().some((s) => !solo.ready.has(s)))) return;
        const parts = this.seatsOf(this.frame).map((seat) => {
            const own = solo.snapshots.get(seat);
            return own && solo.ready.has(seat) && this.host.isHuman(seat) ? { context: own.context, event: solo.ready.get(seat) } : null;
        });
        this.solo = null;
        const { context, event } = this.rules.solo!.merge(this.snapshot.context, parts);
        this.snapshot = this.resolve(this.snapshot.value, context);
        this.step(event);
    }

    // ---------------------------------------------------------------- the machine

    private get isOver(): boolean {
        return (this.rules.over ?? OVER_TAGS).some((tag) => this.snapshot.hasTag(tag as never));
    }

    private people(): number[] {
        return Array.from({ length: this.rules.seats }, (_, s) => s).filter((s) => this.host.isHuman(s));
    }

    /** All seats, starting with `first`. */
    private seatsOf(first: number): number[] {
        return Array.from({ length: this.rules.seats }, (_, i) => (first + i) % this.rules.seats);
    }

    /** The state's pair, if somebody plays in it. */
    private pair(state = leafOf(this.snapshot.value)): { turn: TurnState; mine: boolean } | null {
        if (this.rules.who) {
            const by = this.rules.who(this.snapshot.context, state);
            return by === null ? null : { turn: { mine: state, theirs: state }, mine: by === 0 };
        }
        const own = this.rules.turns.find((t) => t.mine === state);
        if (own) return { turn: own, mine: true };
        const other = this.rules.turns.filter((t) => t.theirs === state);
        if (!other.length) return null;
        if (other.length === 1) return { turn: other[0], mine: false };
        const by = this.rules.onTurn?.(this.snapshot.context, state) ?? 1;
        const seen = this.rules.turn(this.snapshot.context, by);
        return { turn: other.find((t) => !t.when || t.when(seen)) ?? other[0], mine: false };
    }

    /** The seat on turn; null: nobody (an animation, the end of a hand). */
    private get actor(): number | null {
        const pair = this.pair();
        if (!pair) return null;
        if (pair.mine) return this.frame;
        if (this.rules.who) return (this.frame + this.rules.who(this.snapshot.context, leafOf(this.snapshot.value))!) % this.rules.seats;
        return (this.frame + (this.rules.onTurn?.(this.snapshot.context, leafOf(this.snapshot.value)) ?? 1)) % this.rules.seats;
    }

    private byBot(seat: number): boolean {
        return !this.host.isHuman(seat);
    }

    private resolve(value: any, context: any): AnyMachineSnapshot {
        return this.machine.resolveState({ value, context } as never) as AnyMachineSnapshot;
    }

    /** Puts the machine on another seat's side, with the state's name from there. */
    private moveFrame(to: number, naming = true): void {
        if (to === this.frame) return;
        const pair = naming ? this.pair() : null;
        const actor = pair ? this.actor : null;
        let context = this.snapshot.context;
        if (pair?.mine && this.rules.takeover) context = this.rules.takeover(context);
        context = this.rules.turn(context, to - this.frame + this.rules.seats);
        const by = to - this.frame + this.rules.seats;
        const value = pair ? withLeaf(this.snapshot.value, actor === to ? pair.turn.mine : pair.turn.theirs) : this.rules.turn(this.snapshot.value, by);
        this.frame = to;
        this.snapshot = this.resolve(value, context);
    }

    /** After every change: the machine stands on the side of the person on turn, or beside the bot that is. */
    private settle(): boolean {
        const state = leafOf(this.snapshot.value);
        const before = this.frame;
        if (this.rules.align?.includes(state)) {
            const next = (this.frame + (this.rules.onTurn?.(this.snapshot.context, state) ?? 0)) % this.rules.seats;
            if (this.host.isHuman(next)) this.moveFrame(next, false);
            else if (next === this.frame) this.moveFrame(this.beside(next), false);
            return before !== this.frame;
        }
        const actor = this.actor;
        if (actor === null) return false;
        if (!this.byBot(actor)) this.moveFrame(actor);
        else if (actor === this.frame) this.moveFrame(this.beside(actor));
        return before !== this.frame;
    }

    private beside(seat: number): number {
        const others = this.seatsOf(seat).slice(1).filter((s) => !this.isEmpty(s));
        return others.find((s) => this.host.isHuman(s)) ?? others[0];
    }

    private commit(next: AnyMachineSnapshot, actions: any[], timed = false): void {
        if (this.disposed) return;
        const events = emitted(actions);
        const frame = this.frame;
        this.votes.clear();
        clearTimeout(this.voteTimer);
        this.voteTimer = undefined;
        this.snapshot = next;
        if (this.isOver) this.offer = null;
        const moved = this.settle();
        if (this.rules.solo && this.snapshot.hasTag(this.rules.solo.tag as never)) {
            const { value, context } = this.snapshot;
            this.solo ??= {
                snapshots: new Map(this.people().map((s) => [s, this.resolve(value, this.rules.turn(context, s - this.frame + this.rules.seats))])),
                ready: new Map(),
            };
        } else this.solo = null;
        if (timed || moved || this.confirming || this.rules.drive || actions.some((a) => a.type === 'xstate.raise' || a.type === 'xstate.cancel')) this.schedule();
        this.watchTurn();
        const viewers = this.people();
        const seen = viewers.map((s) => this.rules.turn(events, s - frame + this.rules.seats));
        viewers.forEach((s, i) => this.sendView(s, seen[i]));
        this.showWatchers(events, frame);
        if (this.isOver === this.told) return;
        this.told = this.isOver;
        if (this.told) this.host.finish(winnersOf(this.rules.id, this.snapshot.context)?.map((rel) => (rel + this.frame) % this.rules.seats) ?? null);
        else this.host.begin();
    }

    /** The machine's own pauses (a bot thinking, a card on its way, the trick on the table). */
    private schedule(): void {
        this.clearTimers();
        if (this.solo) return;
        const pauses = new Map<string, number>();
        const nodes = (this.snapshot as unknown as { _nodes: { after: { delay: unknown; eventType: string }[] }[] })._nodes;
        const delays = (this.machine as unknown as { implementations: { delays: Record<string, unknown> } }).implementations.delays;
        const read = (delay: unknown): number => {
            const value = typeof delay === 'string' && delay in delays ? delays[delay] : delay;
            return typeof value === 'function' ? value({ context: this.snapshot.context }) : Number(value);
        };
        for (const node of nodes) for (const after of node.after) pauses.set(after.eventType, read(after.delay));
        const { confirming } = this;
        if (confirming && !this.voters().length) pauses.set(confirming.event, CONFIRM_MS);
        const actor = this.actor;
        const own = this.rules.drive?.(this.snapshot.context, leafOf(this.snapshot.value), {
            bot: actor !== null && this.byBot(actor),
            rival: this.people().length > 1,
            random: this.host.random,
            pace: this.host.pace,
        });
        if (own) {
            const timer = setTimeout(() => {
                this.timers.delete(timer);
                if (own.put) return this.put(own.put());
                for (const event of [own.event!()].flat()) this.step(event);
            }, Math.max(0, own.ms) * this.host.pace);
            this.timers.add(timer);
        }
        for (const [type, ms] of pauses) {
            const timer = setTimeout(() => {
                this.timers.delete(timer);
                this.step({ type });
            }, Math.max(0, ms) * this.host.pace);
            this.timers.add(timer);
        }
    }

    private clearTimers(): void {
        for (const timer of this.timers) clearTimeout(timer);
        this.timers.clear();
    }

    /**
     * The clock of the person on turn (or of everybody, in a phase everybody plays at once). A bot has one too, only to
     * be shown: a bot-player's turn looks like a person's.
     */
    private watchTurn(): void {
        const actor = this.actor;
        const human = actor !== null && !this.byBot(actor) ? actor : null;
        const key = this.solo ? 'solo' : human !== null ? 'seat' + human : this.isOver ? 'over' : actor === null ? '' : 'bot' + actor;
        const now = Date.now();
        if (key !== this.turnKey) {
            this.turnStarted = now;
            this.offered.clear();
        } else if (key === 'solo' || key === 'over') return;
        this.turnKey = key;
        clearTimeout(this.turnTimer);
        if (!key) return;
        const ms = (key === 'over' ? IDLE_MS : key === 'solo' && this.rules.solo!.setup ? SETUP_MS : this.host.turnMs) * this.host.pace;
        this.deadline = Math.min(now + ms, this.turnStarted + ms * LONGEST_TURN);
        if (human === null && key !== 'solo' && key !== 'over') return;
        this.turnTimer = setTimeout(() => this.late(key, human), Math.max(1, this.deadline - now));
    }

    private late(key: string, seat: number | null): void {
        if (key === 'over') {
            for (const s of this.people()) this.host.dismiss(s);
            return;
        }
        if (key !== 'solo') return this.host.forfeit(seat!);
        if (this.rules.solo!.setup) return this.soloDone(true);
        const late = this.people().filter((s) => !this.solo!.ready.has(s));
        for (const s of late) if (!this.disposed && this.host.isHuman(s)) this.host.forfeit(s);
    }

    resume(): void {
        if (this.disposed || !this.paused) return;
        this.paused = false;
        this.turnKey = ''; // a new clock
        if (!this.solo) this.schedule();
        this.watchTurn();
        for (const s of this.people()) this.sendView(s, [], this.solo?.ready.has(s));
        this.showWatchers([], this.frame);
    }

    pause(): void {
        this.paused = true;
        this.clearTimers();
        clearTimeout(this.turnTimer);
        clearTimeout(this.voteTimer);
        this.voteTimer = undefined;
    }

    seatLeft(seat: number): void {
        if (this.disposed) return;
        const resumed = this.paused;
        this.paused = false;
        this.left = true;
        if (this.offer && (this.offer.from === seat || this.offer.to === seat)) this.offer = null;
        this.votes.delete(seat);
        if (!this.people().length) return;
        if (resumed) this.turnKey = ''; // a new clock
        if (this.solo) {
            this.watchTurn();
            return this.soloDone(false);
        }
        if (this.settle() || resumed) this.schedule();
        this.watchTurn();
        for (const s of this.people()) this.sendView(s, []);
        this.showWatchers([], this.frame);
        // somebody may have been waiting only for them
        const [first] = this.votes;
        if (first && this.voters().every((s) => this.votes.has(s))) this.carry(first[1], this.isOver);
    }

    get over(): boolean {
        return this.isOver;
    }

    show(seat: number): void {
        this.sendView(seat, [], false, true);
    }

    clock(seat: number): number | null {
        const playing = this.solo ? !this.solo.ready.has(seat) : this.actor === seat;
        return playing && !this.paused && !this.isOver ? Math.max(0, this.deadline - Date.now()) : null;
    }

    turnLeft(): number | null {
        return this.turnKey && this.turnKey !== 'over' ? Math.max(0, this.deadline - Date.now()) : null;
    }

    out(seat: number): boolean {
        return !this.isOver && (this.rules.out?.(this.snapshot.context) ?? []).some((rel) => (rel + this.frame) % this.rules.seats === seat);
    }

    // ---------------------------------------------------------------- what the players see

    private sendView(seat: number, events: any[], waiting = false, whole?: boolean): void {
        if (!this.host.isHuman(seat)) return;
        const own = this.solo?.snapshots.get(seat);
        const by = seat - this.frame + this.rules.seats;
        let value: any = this.snapshot.value;
        const actor = own ? null : this.actor;
        const pair = own ? null : this.pair();
        if (!pair) value = this.rules.turn(value, by);
        else if (pair.mine || actor === seat) value = withLeaf(value, actor === seat ? pair.turn.mine : pair.turn.theirs);
        const ready = waiting || this.votes.has(seat) || Boolean(this.solo?.ready.has(seat));
        let view: Seen = { state: value, context: own ? own.context : this.rules.turn(this.snapshot.context, by), events, waiting: ready };
        if (this.rules.view) view = this.rules.view(view);
        if (this.rules.hide) view = this.masks[seat].apply(view);
        const clock = this.turnLeft() ?? undefined;
        const message: TableView = {
            ...view,
            turn: actor === null ? null : (actor - seat + this.rules.seats) % this.rules.seats,
            side: this.sideOf(seat),
            clock,
            waiting: ready || undefined,
            whole,
        };
        const before = this.rules.before?.(message);
        if (before) this.host.send(seat, 'table:view', before);
        this.host.send(seat, 'table:view', message);
    }

    /** The change for those who watch; `events` are from the side of the seat `frame`. */
    private showWatchers(events: any[], frame: number): void {
        for (const seat of this.host.watched()) {
            const view = this.publicView(seat, this.rules.turn(events, seat - frame + this.rules.seats));
            const before = this.rules.before?.(view);
            if (before) this.host.showWatchers(seat, 'table:view', before);
            this.host.showWatchers(seat, 'table:view', view);
        }
    }

    watchView(seat: number): TableView {
        return { ...this.publicView(seat, []), whole: true };
    }

    /**
     * The game from the side of a seat with only what everybody at the table sees: the other players' `view` and `hide`
     * apply to this seat too.
     */
    private publicView(seat: number, events: any[]): TableView {
        const { seats, turn, hide } = this.rules;
        const by = seat - this.frame + seats;
        const { actor } = this;
        const pair = this.pair();
        const state = pair ? withLeaf(this.snapshot.value, actor === seat ? pair.turn.mine : pair.turn.theirs) : turn(this.snapshot.value, by);
        const see = this.rules.view ?? ((one: Seen) => one);
        const context = turn(this.snapshot.context, by);
        let view = see({ state, context, events, waiting: false });
        const others: Seen[] = [];
        for (let other = 1; other < seats; other++) {
            others.push(see({ state, context: turn(context, other), events: turn(events, other), waiting: false }));
            // what their `view` takes away or does not let them see in the state is not for a viewer either
            const without = see({ ...view, context: turn(view.context, other), events: [] });
            view = { ...view, state: without.state, context: turn(without.context, seats - other) };
        }
        if (hide) {
            if (!this.watchers.has(seat)) this.watchers.set(seat, new Mask(hide, this.host.random, true));
            view = this.watchers.get(seat)!.apply(view, others);
        }
        return {
            ...view,
            waiting: undefined,
            turn: actor === null || this.solo ? null : (actor - seat + seats) % seats,
            side: this.sideOf(seat),
            clock: this.turnLeft() ?? undefined,
        };
    }
}

const emitted = (actions: any[]): any[] => actions.filter((a) => a.type === 'xstate.emit').map((a) => a.params.event);

/** A game of the server from its rules. */
export function machineTable(rules: TableRules): TableGame & { readonly rules: TableRules } {
    return { id: rules.id, seats: rules.seats, minSeats: rules.minSeats, names: rules.names, teams: rules.teams, rules, create: (host) => new MachineTable(rules, host) };
}
