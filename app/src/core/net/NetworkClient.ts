import { Subscription, filter, map, type Observable } from 'rxjs';
import { SignalBus } from '../../elements';
import type { ConnectionState, Message } from './protocol';
import type { Transport } from './Transport';
import { WebSocketTransport } from './WebSocketTransport';
import { MockTransport, type MockOptions } from './MockTransport';

export interface ReconnectOptions {
    /** First retry delay in ms. Doubles every attempt. Default 500. */
    baseDelay?: number;
    /** Upper bound for the delay in ms. Default 10 000. */
    maxDelay?: number;
    /** Give up after this many failed attempts in a row. Default Infinity. */
    maxAttempts?: number;
}

export interface NetworkOptions {
    /** Backend WebSocket URL, e.g. "wss://api.example.com/ws". Required unless `mock` is set. */
    url?: string;
    /** Use the in-memory fake server instead of a real socket. `true` or mock options. */
    mock?: boolean | MockOptions;
    /** Reconnect automatically after an unexpected disconnect. Default true. */
    autoReconnect?: boolean;
    reconnect?: ReconnectOptions;
    /** Default timeout for {@link NetworkClient.request} in ms. Default 10 000. */
    requestTimeout?: number;
    /**
     * Notice a dead connection that still looks open (a phone that slept or changed its network): when the server says
     * nothing at all for this long after a message, connect again. Only with a server that answers every `id`. 0 = off.
     */
    silence?: number;
    /** Log traffic to the console. */
    debug?: boolean;
}

export type NetworkEvents = {
    /** Connection state changed. */
    state: ConnectionState;
    /** Every incoming message (replies included). */
    message: Message;
    /** Server-initiated messages only (not replies). */
    push: Message;
    /** Every outgoing message, at the moment it hits the transport. */
    sent: Message;
    error: Error;
};

interface PendingRequest {
    type: string;
    resolve: (payload: any) => void;
    reject: (err: Error) => void;
    timer: ReturnType<typeof setTimeout>;
}

export class RequestError extends Error {
    constructor(
        message: string,
        readonly type: string,
        readonly code: 'timeout' | 'server' | 'disconnected' | 'destroyed',
    ) {
        super(message);
        this.name = 'RequestError';
    }
}

/**
 * The backend connection (WebSocket or mock). Lives in core; elements and components never see it.
 *
 * ```ts
 * const net = new NetworkClient({ mock: true });      // or { url: 'wss://…' }
 * await net.connect();
 * net.messages('turn').subscribe((p) => …);          // server pushes (RxJS)
 * net.send('game:move', { card: 'AS' });              // fire-and-forget
 * const res = await net.request('ping');              // request / reply
 * net.events.on('state').subscribe((s) => …);         // idle | connecting | open | reconnecting | closed
 * ```
 *
 * - Messages sent while offline are queued and flushed on (re)connect.
 * - Unexpected disconnects reconnect with exponential back-off.
 * - Requests already sent are rejected when the connection drops.
 */
export class NetworkClient {
    /** state / message / push / sent / error */
    readonly events = new SignalBus<NetworkEvents>();
    readonly transport: Transport;
    /** The fake server when running in mock mode, otherwise null. */
    readonly mock: MockTransport | null;

    private _state: ConnectionState = 'idle';
    private readonly opts: Required<Pick<NetworkOptions, 'autoReconnect' | 'requestTimeout' | 'silence' | 'debug'>> & {
        reconnect: Required<ReconnectOptions>;
    };
    private readonly queue: Message[] = [];
    private readonly pending = new Map<string, PendingRequest>();
    private readonly subscriptions = new Subscription();
    private reconnectAttempts = 0;
    private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    private wantOpen = false;
    /** Runs from a message until the server says anything. */
    private silenceTimer: ReturnType<typeof setTimeout> | null = null;
    /** The server has answered an `id` before: then its silence means something. */
    private answers = false;
    private nextId = 1;
    private destroyed = false;

    constructor(options: NetworkOptions = {}) {
        this.opts = {
            autoReconnect: options.autoReconnect ?? true,
            requestTimeout: options.requestTimeout ?? 10_000,
            silence: options.silence ?? 0,
            debug: options.debug ?? false,
            reconnect: {
                baseDelay: options.reconnect?.baseDelay ?? 500,
                maxDelay: options.reconnect?.maxDelay ?? 10_000,
                maxAttempts: options.reconnect?.maxAttempts ?? Infinity,
            },
        };

        if (options.mock) {
            this.mock = new MockTransport(options.mock === true ? {} : options.mock);
            this.transport = this.mock;
        } else {
            if (!options.url) throw new Error('NetworkClient: either `url` or `mock` must be provided');
            this.mock = null;
            this.transport = new WebSocketTransport(options.url);
        }

        const t = this.transport.events;
        this.subscriptions.add(t.on('open').subscribe(() => this.onOpen()));
        this.subscriptions.add(t.on('close').subscribe((info) => this.onClose(info.wasClean, `${info.code} ${info.reason}`.trim())));
        this.subscriptions.add(t.on('message').subscribe((msg) => this.onMessage(msg)));
        this.subscriptions.add(t.on('error').subscribe((err) => this.fail(err)));
        if (this.opts.silence && typeof document !== 'undefined') {
            document.addEventListener('visibilitychange', this.onVisible);
            this.subscriptions.add(() => document.removeEventListener('visibilitychange', this.onVisible));
        }
    }

    // ------------------------------------------------------------------ state

    get state(): ConnectionState {
        return this._state;
    }

    get isOpen(): boolean {
        return this._state === 'open';
    }

    /** Number of messages waiting for the connection. */
    get queuedCount(): number {
        return this.queue.length;
    }

    // ------------------------------------------------------------- lifecycle

    /**
     * Open the connection. Resolves once it is open.
     * Rejects only if the connection ends up `closed` (gave up or disconnect() was called).
     */
    connect(): Promise<void> {
        this.assertAlive();
        this.wantOpen = true;
        if (this._state === 'open') return Promise.resolve();

        const ready = new Promise<void>((resolve, reject) => {
            const sub = this.events.on('state').subscribe((s) => {
                if (s === 'open') {
                    sub.unsubscribe();
                    resolve();
                } else if (s === 'closed') {
                    sub.unsubscribe();
                    reject(new Error('Connection closed before it opened'));
                }
            });
        });

        if (this._state === 'idle' || this._state === 'closed') {
            this.reconnectAttempts = 0;
            this.setState('connecting');
            this.transport.connect();
        }
        return ready;
    }

    /** Close on purpose. No reconnect. Queued messages are kept until the next connect(). */
    disconnect(): void {
        this.wantOpen = false;
        this.clearReconnect();
        if (this.transport.isOpen) {
            this.transport.close(1000, 'Client disconnect');
        } else if (this._state !== 'closed' && this._state !== 'idle') {
            this.setState('closed');
        }
    }

    /** Lose the connection as a network failure would; it reconnects by itself (for tests and the demo). */
    drop(): void {
        this.transport.drop();
    }

    /** Disconnect and release everything. The instance can't be used afterwards. */
    destroy(): void {
        if (this.destroyed) return;
        this.disconnect();
        this.signOfLife();
        this.rejectAll('destroyed', 'Network client destroyed', true);
        this.queue.length = 0;
        this.destroyed = true;
        this.subscriptions.unsubscribe();
        this.transport.events.close();
        this.events.close();
    }

    // ------------------------------------------------------------- messaging

    /** Fire-and-forget. Queued if the connection is not open yet. */
    send<T = unknown>(type: string, payload?: T): void {
        this.assertAlive();
        const msg = this.makeMessage(type, payload);
        if (this.opts.silence) msg.id = `k${this.nextId++}`;
        this.dispatch(msg);
    }

    /**
     * Send a message and wait for the server's reply (matched by id).
     * Rejects with {@link RequestError} on timeout, server error or disconnect.
     */
    request<TRes = unknown, TReq = unknown>(type: string, payload?: TReq, timeout = this.opts.requestTimeout): Promise<TRes> {
        this.assertAlive();
        const msg = this.makeMessage(type, payload);
        msg.id = `c${this.nextId++}`;
        const id = msg.id;

        return new Promise<TRes>((resolve, reject) => {
            const timer = setTimeout(() => {
                this.pending.delete(id);
                // If it never left the queue, don't send it later
                const i = this.queue.findIndex((m) => m.id === id);
                if (i !== -1) this.queue.splice(i, 1);
                reject(new RequestError(`Request "${type}" timed out after ${timeout} ms`, type, 'timeout'));
            }, timeout);

            this.pending.set(id, { type, resolve, reject, timer });
            this.dispatch(msg);
        });
    }

    /** Server pushes of one type (not replies), as an RxJS stream of payloads. */
    messages<T = unknown>(type: string): Observable<T> {
        return this.events.on('push').pipe(
            filter((m) => m.type === type),
            map((m) => m.payload as T),
        );
    }

    // -------------------------------------------------------------- internals

    private makeMessage<T>(type: string, payload?: T): Message<T> {
        const msg: Message<T> = { type, ts: Date.now() };
        if (payload !== undefined) msg.payload = payload;
        return msg;
    }

    /** The page is looked at again: is the connection still alive? */
    private readonly onVisible = (): void => {
        if (!document.hidden && this.answers && this._state === 'open') this.send('ping');
    };

    private expectSign(): void {
        if (!this.opts.silence || !this.answers || this.silenceTimer) return;
        this.silenceTimer = setTimeout(() => {
            this.silenceTimer = null;
            this.log('…', 'the server is silent');
            this.transport.drop();
        }, this.opts.silence);
    }

    private signOfLife(): void {
        if (this.silenceTimer) clearTimeout(this.silenceTimer);
        this.silenceTimer = null;
    }

    private dispatch(msg: Message): void {
        if (this._state === 'open' && this.transport.isOpen) {
            try {
                this.transport.send(msg);
                this.log('→', msg);
                this.events.emit('sent', msg);
                this.expectSign();
                return;
            } catch (err) {
                this.fail(err instanceof Error ? err : new Error(String(err)));
            }
        }
        this.queue.push(msg);
    }

    private flushQueue(): void {
        const batch = this.queue.splice(0, this.queue.length);
        for (const msg of batch) this.dispatch(msg);
    }

    private onOpen(): void {
        if (!this.wantOpen || this.destroyed) {
            // disconnect() was called while we were still connecting
            this.transport.close(1000, 'Client disconnect');
            return;
        }
        this.reconnectAttempts = 0;
        this.clearReconnect();
        this.setState('open');
        this.flushQueue();
    }

    private onClose(wasClean: boolean, reason: string): void {
        this.signOfLife();
        this.log('×', `closed (${wasClean ? 'clean' : 'lost'}) ${reason}`);
        // Requests already on the wire can't be answered any more.
        // Requests still in the queue stay and go out after reconnecting.
        this.rejectAll('disconnected', `Connection closed: ${reason}`, false);

        const shouldRetry =
            this.wantOpen &&
            !this.destroyed &&
            this.opts.autoReconnect &&
            this.reconnectAttempts < this.opts.reconnect.maxAttempts;

        if (shouldRetry) this.scheduleReconnect();
        else {
            this.wantOpen = false;
            this.setState('closed');
        }
    }

    private onMessage(msg: Message): void {
        this.log('←', msg);
        this.signOfLife();
        if (msg.replyTo) this.answers = true;
        if (msg.replyTo) this.resolveReply(msg);
        this.events.emit('message', msg);
        if (!msg.replyTo) this.events.emit('push', msg);
    }

    private resolveReply(msg: Message): void {
        const req = this.pending.get(msg.replyTo!);
        if (!req) return;
        this.pending.delete(msg.replyTo!);
        clearTimeout(req.timer);
        if (msg.error) req.reject(new RequestError(msg.error, msg.type, 'server'));
        else req.resolve(msg.payload);
    }

    private scheduleReconnect(): void {
        const { baseDelay, maxDelay } = this.opts.reconnect;
        const exp = Math.min(maxDelay, baseDelay * 2 ** this.reconnectAttempts);
        const delay = Math.round(exp * (0.8 + Math.random() * 0.4)); // ±20% jitter
        this.reconnectAttempts++;
        this.setState('reconnecting');
        this.log('↻', `reconnect #${this.reconnectAttempts} in ${delay} ms`);
        this.clearReconnect();
        this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = null;
            if (this.wantOpen && !this.destroyed) this.transport.connect();
        }, delay);
    }

    private clearReconnect(): void {
        if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
    }

    private rejectAll(code: RequestError['code'], reason: string, includeQueued: boolean): void {
        const queued = new Set(this.queue.map((m) => m.id).filter(Boolean));
        for (const [id, req] of this.pending) {
            if (!includeQueued && queued.has(id)) continue;
            clearTimeout(req.timer);
            this.pending.delete(id);
            req.reject(new RequestError(reason, req.type, code));
        }
    }

    private setState(next: ConnectionState): void {
        if (next === this._state) return;
        this._state = next;
        this.log('●', next);
        this.events.emit('state', next);
    }

    private fail(err: Error): void {
        this.log('!', err.message);
        this.events.emit('error', err);
    }

    private assertAlive(): void {
        if (this.destroyed) throw new Error('Network client has been destroyed');
    }

    private log(tag: string, data: unknown): void {
        if (this.opts.debug) console.debug(`[Network] ${tag}`, data);
    }
}
