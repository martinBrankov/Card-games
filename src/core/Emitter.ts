/**
 * Minimal typed event emitter.
 *
 * ```ts
 * type Events = { ready: void; score: number };
 * const e = new Emitter<Events>();
 * const off = e.on('score', (n) => console.log(n));
 * e.emit('score', 10);
 * e.emit('ready');
 * off();
 * ```
 */
export type Listener<T> = (payload: T) => void;

type EmitArgs<T> = [T] extends [void] ? [] : [payload: T];

export class Emitter<Events extends object> {
    private readonly listeners = new Map<keyof Events, Set<Listener<any>>>();

    /** Subscribe. Returns an unsubscribe function. */
    on<K extends keyof Events>(event: K, fn: Listener<Events[K]>): () => void {
        let set = this.listeners.get(event);
        if (!set) {
            set = new Set();
            this.listeners.set(event, set);
        }
        set.add(fn);
        return () => this.off(event, fn);
    }

    /** Subscribe for a single call. */
    once<K extends keyof Events>(event: K, fn: Listener<Events[K]>): () => void {
        const off = this.on(event, (payload) => {
            off();
            fn(payload);
        });
        return off;
    }

    off<K extends keyof Events>(event: K, fn: Listener<Events[K]>): void {
        this.listeners.get(event)?.delete(fn);
    }

    emit<K extends keyof Events>(event: K, ...args: EmitArgs<Events[K]>): void {
        const set = this.listeners.get(event);
        if (!set || set.size === 0) return;
        // Copy so listeners can unsubscribe while we iterate
        for (const fn of [...set]) {
            try {
                fn(args[0] as Events[K]);
            } catch (err) {
                console.error(`[Emitter] listener for "${String(event)}" threw`, err);
            }
        }
    }

    removeAllListeners(event?: keyof Events): void {
        if (event === undefined) this.listeners.clear();
        else this.listeners.delete(event);
    }
}
