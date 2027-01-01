import { BehaviorSubject, filter, type Observable } from 'rxjs';
import type { GameNetwork, GameNetworkOptions, NetState, WireMessage } from '../../game';
import { MatchPanel } from './MatchPanel';
import { TableShare } from './TableShare';
import { roster } from './tableFriends';
import { isGameServer } from '../../../../shared/gameServers';
import { NetworkClient, RequestError } from './NetworkClient';

/** Our servers answer every message at once; this long without a word and the connection is dead. */
const SILENCE_MS = 5_000;

/**
 * Core's side of `GameNetwork` (game/base): a NetworkClient to the real server (`url`) or, without one,
 * to the game's own server run in the page through the mock transport. Server errors come back as
 * `Error(code)`; a lost connection as `Error('disconnected')`, a timeout as `Error('timeout')`.
 */
export class GameNetworkClient implements GameNetwork {
    readonly kind: 'websocket' | 'mock';
    readonly state$: Observable<NetState>;
    readonly sent$: Observable<WireMessage>;
    readonly received$: Observable<WireMessage>;
    private readonly client: NetworkClient;
    private readonly match: MatchPanel | null = null;
    private readonly share: TableShare | null = null;
    private readonly state = new BehaviorSubject<NetState>('idle');

    constructor(options: GameNetworkOptions) {
        this.client = options.url
            ? new NetworkClient({ url: options.url, requestTimeout: options.requestTimeout, reconnect: { maxDelay: 5_000 }, silence: SILENCE_MS })
            : new NetworkClient({ mock: { server: options.localServer ?? null, latency: [15, 45], connectDelay: 120 }, requestTimeout: options.requestTimeout });
        this.kind = this.client.transport.kind;
        this.client.events.on('state').subscribe((s) => this.state.next(s));
        this.state$ = this.state.asObservable();
        this.sent$ = this.client.events.on('sent');
        this.received$ = this.client.events.on('message');
        if (options.url) {
            this.match = new MatchPanel(this);
            this.received$.subscribe((message) => this.match!.receive(message));
            this.share = new TableShare(this);
            this.received$.subscribe((message) => this.share!.receive(message));
            this.received$.subscribe((message) => this.move(message));
        }
        if (options.url && isGameServer(options.url) && !new URLSearchParams(location.search).has('private')) {
            this.received$.subscribe(roster);
        }
    }

    /**
     * This server gets a new version or is full: the next game is on another one. The address comes with a one-time
     * ticket, so the player stays who they are. Only a server of ours may be named.
     */
    private move({ type, payload }: WireMessage): void {
        const url = (payload as { url?: unknown } | undefined)?.url;
        if (type === 'server:move' && typeof url === 'string' && isGameServer(url, undefined, true)) location.replace(url);
    }

    connect(): Promise<void> {
        return this.client.connect();
    }

    async request<T = unknown>(type: string, payload?: unknown): Promise<T> {
        try {
            return await this.client.request<T>(type, payload);
        } catch (err) {
            if (err instanceof RequestError) throw new Error(err.code === 'server' ? err.message : err.code);
            throw err;
        }
    }

    send(type: string, payload?: unknown): void {
        this.client.send(type, payload);
    }

    messages<T = unknown>(type: string): Observable<T> {
        const messages = this.client.messages<T>(type);
        // the list of waiting players asks this question itself (`MatchPanel`)
        return type.endsWith(':botOffer') ? messages.pipe(filter(() => !this.match?.searching)) : messages;
    }

    drop(): void {
        this.client.drop();
    }

    destroy(): void {
        this.match?.destroy();
        this.share?.destroy();
        this.client.destroy();
        this.state.complete();
    }
}
