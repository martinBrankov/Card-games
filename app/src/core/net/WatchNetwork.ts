import { BehaviorSubject, NEVER, type Observable } from 'rxjs';
import type { GameNetwork, NetState, WireMessage } from '../../game/base/GameNetwork';
import { NetworkClient } from './NetworkClient';

/**
 * The connection of somebody who watches (`game/online/watching.ts`): a client of the game's server with a code instead
 * of a seat. It receives the game's own messages; whatever the game sends stays here, so watching can change nothing.
 */
export class WatchNetwork implements GameNetwork {
    readonly kind = 'websocket' as const;
    readonly sent$: Observable<WireMessage> = NEVER;
    readonly received$: Observable<WireMessage>;
    private readonly state = new BehaviorSubject<NetState>('idle');
    readonly state$ = this.state.asObservable();
    private readonly client: NetworkClient;

    constructor(server: string, code: string) {
        this.client = new NetworkClient({ url: server + '?watch', reconnect: { maxDelay: 5_000 } });
        this.received$ = this.client.events.on('message');
        this.client.events.on('state').subscribe((state) => {
            this.state.next(state);
            // the game has made its table empty first
            if (state === 'open') this.client.send('watch:join', { code });
        });
        // the table is over: no way back to it
        this.messages('watch:over').subscribe(() => this.client.disconnect());
    }

    connect(): Promise<void> {
        return this.client.connect();
    }

    request<T = unknown>(): Promise<T> {
        return Promise.resolve(undefined as T);
    }

    send(): void {
        // nothing to say
    }

    messages<T = unknown>(type: string): Observable<T> {
        return this.client.messages<T>(type);
    }

    drop(): void {
        this.client.drop();
    }

    destroy(): void {
        this.client.destroy();
        this.state.complete();
    }
}
