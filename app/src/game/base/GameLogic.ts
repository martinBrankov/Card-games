import { BehaviorSubject, ReplaySubject, Subject, type Subscription, distinctUntilChanged, filter, type Observable } from 'rxjs';
import type { GameTable } from './GameTable';
import { createActor, initialTransition, transition, type AnyActorRef, type AnyMachineSnapshot, type AnyStateMachine, type EmittedFrom, type EventFromLogic, type InputFrom, type SnapshotFrom } from 'xstate';

/**
 * The behaviour of a game as an XState machine: states, rules, timing.
 * Pure logic: it knows nothing about components or drawing.
 *
 * Subclasses provide `machine`. The game talks to it only through:
 * - `send(event)` – what the player did
 * - `state$`     – every new snapshot (state + context)
 * - `on$(type)`  – events the machine announces with `emit()` (card dealt, round settled…)
 */
export abstract class GameLogic<TMachine extends AnyStateMachine> {
    protected abstract readonly machine: TMachine;
    /**
     * At a table of the server: events the player sees at once, before the server's answer (where they aim). The
     * newest of each kind is sent every so many ms, `false` = none is (the game's own frames).
     */
    protected readonly atOnce: Readonly<Record<string, number | false>> = {};
    /** … and what of the player's own data stays when the server's comes. */
    protected keep?(own: SnapshotFrom<TMachine>['context'] | null, next: SnapshotFrom<TMachine>['context']): SnapshotFrom<TMachine>['context'];

    private actor: AnyActorRef | null = null;
    /** Playing at a table of the server: its data takes the place of the actor's. */
    private table: GameTable | null = null;
    private seen: AnyMachineSnapshot | null = null;
    private playing: Subscription | null = null;
    private readonly snapshots = new ReplaySubject<SnapshotFrom<TMachine>>(1);
    private readonly emitted = new Subject<EmittedFrom<TMachine>>();
    private readonly sides = new BehaviorSubject(0);
    private readonly resumes = new Subject<SnapshotFrom<TMachine>['context']>();

    /** The machine itself: the server runs it for a table of people (`game/online`). */
    get definition(): TMachine {
        return this.machine;
    }

    /** The current snapshot on subscribe, then every change. */
    readonly state$: Observable<SnapshotFrom<TMachine>> = this.snapshots.asObservable();

    /**
     * The side of the player at a table of the server (`TableView.side`): 0 = as against the computer. It comes before
     * the change it belongs to.
     */
    readonly side$: Observable<number> = this.sides.pipe(distinctUntilChanged());

    get side(): number {
        return this.sides.value;
    }

    /**
     * The page opened anew in the middle of a game at a table: its data. A game that shows what the machine announces
     * lays its table out from this (the announcements before it do not come again).
     */
    readonly resumed$: Observable<SnapshotFrom<TMachine>['context']> = this.resumes.asObservable();

    /** Announcements of one type. Subscribe before `start()` to catch the first ones. */
    on$<K extends EmittedFrom<TMachine>['type']>(type: K): Observable<Extract<EmittedFrom<TMachine>, { type: K }>> {
        return this.emitted.pipe(filter((e): e is Extract<EmittedFrom<TMachine>, { type: K }> => e.type === type));
    }

    /** Play at a table of the server from now on: the machine runs there, here only what it shows. Call before `start()`. */
    joinTable(table: GameTable): void {
        this.table = table;
    }

    /** (Re)start the machine from its initial state. */
    start(input: InputFrom<TMachine>): void {
        if (this.table) return this.startAtTable(this.table, input);
        this.stop();
        const actor = createActor(this.machine as AnyStateMachine, { input });
        actor.on('*', (event) => this.emitted.next(event as EmittedFrom<TMachine>));
        actor.subscribe({
            next: (snapshot) => this.snapshots.next(snapshot as SnapshotFrom<TMachine>),
            error: (error) => console.error(`[${this.machine.id}]`, error),
        });
        this.actor = actor;
        actor.start();
    }

    private startAtTable(table: GameTable, input: InputFrom<TMachine>): void {
        if (this.playing) return table.restart();
        // the functions of the data (a shuffle, a random number) do not travel: the guards get the local ones
        const [first] = initialTransition(this.machine as AnyStateMachine, input as never);
        const functions = Object.fromEntries(Object.entries((first as AnyMachineSnapshot).context as object).filter(([, v]) => typeof v === 'function'));
        this.playing = table.views$.subscribe(({ state, context, events, whole, side }) => {
            this.seen = (this.machine as AnyStateMachine).resolveState({ value: state, context: { ...functions, ...(this.keep ? (this.keep(this.seen?.context ?? null, context as never) as object) : context) } } as never) as AnyMachineSnapshot;
            if (side !== undefined) this.sides.next(side);
            if (whole) this.resumes.next(this.seen.context as SnapshotFrom<TMachine>['context']);
            for (const event of events) this.emitted.next(event as EmittedFrom<TMachine>);
            this.snapshots.next(this.seen as SnapshotFrom<TMachine>);
        });
    }

    send(event: EventFromLogic<TMachine>): void {
        if (this.table) return this.sendToTable(this.table, event);
        this.actor?.send(event);
    }

    private sendToTable(table: GameTable, event: EventFromLogic<TMachine>): void {
        const { type } = event as { type: string };
        if (!Object.hasOwn(this.atOnce, type)) return table.send(event as { type: string });
        if (this.seen?.can(event as never)) {
            this.seen = transition(this.machine as AnyStateMachine, this.seen, event as never)[0] as AnyMachineSnapshot;
            this.snapshots.next(this.seen as SnapshotFrom<TMachine>);
        }
        const every = this.atOnce[type];
        if (every !== false) table.send(event as { type: string }, every);
    }

    /** Would this event be accepted right now? (Used to enable / disable buttons.) */
    can(event: EventFromLogic<TMachine>): boolean {
        const snapshot = this.table ? this.seen : (this.actor?.getSnapshot() as AnyMachineSnapshot | undefined);
        return snapshot?.can(event) ?? false;
    }

    get snapshot(): SnapshotFrom<TMachine> | null {
        if (this.table) return this.seen as SnapshotFrom<TMachine> | null;
        return (this.actor?.getSnapshot() as SnapshotFrom<TMachine> | undefined) ?? null;
    }

    stop(): void {
        this.actor?.stop();
        this.actor = null;
    }

    destroy(): void {
        this.playing?.unsubscribe();
        this.stop();
        this.snapshots.complete();
        this.emitted.complete();
        this.resumes.complete();
        this.sides.complete();
    }
}
