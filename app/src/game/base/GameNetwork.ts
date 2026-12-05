import type { Observable } from 'rxjs';

/**
 * One frame on the wire – the same shape as core's `Message` (`core/net/protocol.ts`):
 * a request has `id`, its reply `replyTo` (and `error` when it failed), a push has neither.
 */
export interface WireMessage<T = unknown> {
    type: string;
    payload?: T;
    id?: string;
    replyTo?: string;
    error?: string;
    ts: number;
}

export type NetState = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'closed';

/** The client end of a connection a server talks to. */
export interface ServerPeer {
    send(message: WireMessage): void;
}

/** The server end of one connection. */
export interface ServerSession {
    receive(message: WireMessage): void;
    /** The connection is gone (closed or lost). */
    close(): void;
}

/**
 * A game server that can run inside the page (the demo without a backend): core's mock transport
 * hands every connection to it instead of a socket. The same class runs behind the real WebSocket server.
 */
export interface LocalServer {
    connect(peer: ServerPeer): ServerSession;
}

export interface GameNetworkOptions {
    /** `wss://…` of the real server; null = run `localServer` in the page. */
    url: string | null;
    /** The server for the demo (used when `url` is null). */
    localServer?: LocalServer;
    /** Time to wait for a reply, ms. */
    requestTimeout?: number;
}

/**
 * The connection a game gets from its host (core implements it with `NetworkClient`).
 * Requests reject with an `Error` whose message is the server's error code.
 */
export interface GameNetwork {
    readonly kind: 'websocket' | 'mock';
    /** The current state on subscribe, then every change. */
    readonly state$: Observable<NetState>;
    connect(): Promise<void>;
    request<T = unknown>(type: string, payload?: unknown): Promise<T>;
    send(type: string, payload?: unknown): void;
    /** Server pushes of one type. */
    messages<T = unknown>(type: string): Observable<T>;
    /** Every frame that left (for the message log in tests). */
    readonly sent$: Observable<WireMessage>;
    /** Every frame that arrived. */
    readonly received$: Observable<WireMessage>;
    /** Drop the connection as if the network failed (it reconnects by itself) – for tests. */
    drop(): void;
    destroy(): void;
}
