import { ReplaySubject, Subject, filter, type Observable } from 'rxjs';
import { createActor, type AnyActorRef, type AnyMachineSnapshot, type AnyStateMachine, type EmittedFrom, type EventFromLogic, type InputFrom, type SnapshotFrom } from 'xstate';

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

    private actor: AnyActorRef | null = null;
    private readonly snapshots = new ReplaySubject<SnapshotFrom<TMachine>>(1);
    private readonly emitted = new Subject<EmittedFrom<TMachine>>();

    /** The current snapshot on subscribe, then every change. */
    readonly state$: Observable<SnapshotFrom<TMachine>> = this.snapshots.asObservable();

    /** Announcements of one type. Subscribe before `start()` to catch the first ones. */
    on$<K extends EmittedFrom<TMachine>['type']>(type: K): Observable<Extract<EmittedFrom<TMachine>, { type: K }>> {
        return this.emitted.pipe(filter((e): e is Extract<EmittedFrom<TMachine>, { type: K }> => e.type === type));
    }

    /** (Re)start the machine from its initial state. */
    start(input: InputFrom<TMachine>): void {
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

    send(event: EventFromLogic<TMachine>): void {
        this.actor?.send(event);
    }

    /** Would this event be accepted right now? (Used to enable / disable buttons.) */
    can(event: EventFromLogic<TMachine>): boolean {
        const snapshot = this.actor?.getSnapshot() as AnyMachineSnapshot | undefined;
        return snapshot?.can(event) ?? false;
    }

    get snapshot(): SnapshotFrom<TMachine> | null {
        return (this.actor?.getSnapshot() as SnapshotFrom<TMachine> | undefined) ?? null;
    }

    stop(): void {
        this.actor?.stop();
        this.actor = null;
    }

    destroy(): void {
        this.stop();
        this.snapshots.complete();
        this.emitted.complete();
    }
}
