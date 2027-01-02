import { Observable, Subject, filter, map } from 'rxjs';

/** One message on a bus. */
export interface Signal<T = unknown> {
    readonly type: string;
    readonly payload: T;
    /** Id of the sender (element / component / service). */
    readonly source?: string;
    /** Id of the receiver. Empty = for anyone listening to this type. */
    readonly target?: string;
}

/** A map "signal type → payload type", e.g. `{ press: void; setLabel: string }`. */
export type SignalMap = object;

/** `emit('press')` for void payloads, `emit('setLabel', 'Играй')` otherwise. */
export type PayloadArgs<T> = [T] extends [void] ? [] : [payload: T];

/**
 * Typed publish / subscribe channel built on RxJS.
 *
 * Every element and component owns two buses (its communication and output layers),
 * and the app has one shared bus that connects everything by id.
 *
 * ```ts
 * const bus = new SignalBus<{ press: void; setLabel: string }>();
 * bus.on('setLabel').subscribe((text) => …);
 * bus.emit('setLabel', 'Играй');
 * ```
 */
export class SignalBus<M extends SignalMap = Record<string, unknown>> {
    private readonly subject = new Subject<Signal>();

    /** Asked before every signal; false = it is not sent (core asks the player first and sends it again). */
    gate?: (signal: Signal) => boolean;

    /** Every signal, with its metadata. */
    readonly signals$: Observable<Signal> = this.subject.asObservable();

    /** Emit a typed signal. */
    emit<K extends keyof M & string>(type: K, ...args: PayloadArgs<M[K]>): void {
        this.send({ type, payload: args[0] });
    }

    /** Emit a raw signal (with source / target). Ignored after `close()`, held back by `gate`. */
    send(signal: Signal): void {
        if (!this.subject.closed && (!this.gate || this.gate(signal))) this.subject.next(signal);
    }

    /** Payloads of one signal type. */
    on<K extends keyof M & string>(type: K): Observable<M[K]> {
        return this.signals$.pipe(
            filter((s) => s.type === type),
            map((s) => s.payload as M[K]),
        );
    }

    /** Signals addressed to `target`. */
    to(target: string): Observable<Signal> {
        return this.signals$.pipe(filter((s) => s.target === target));
    }

    /** Signals sent by `source`. */
    from(source: string): Observable<Signal> {
        return this.signals$.pipe(filter((s) => s.source === source));
    }

    get closed(): boolean {
        return this.subject.closed;
    }

    /** Complete the bus; all subscribers are released. */
    close(): void {
        this.subject.complete();
    }
}
