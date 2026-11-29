import { Emitter } from './Emitter';
import type { ConnectionState, Message } from '../net/protocol';
import type { Transport } from '../net/Transport';
import { WebSocketTransport } from '../net/WebSocketTransport';
import { MockTransport, type MockOptions } from '../net/MockTransport';

export interface ReconnectOptions {
    /** First retry delay in ms. Doubles every attempt. Default 500. */
    baseDelay?: number;
    /** Upper bound for the delay in ms. Default 10 000. */
    maxDelay?: number;
    /** Give up after this many failed attempts in a row. Default Infinity. */
    maxAttempts?: number;
}

export interface CoreOptions {
    /** Backend WebSocket URL, e.g. "wss://api.example.com/ws". Required unless `mock` is set. */
    url?: string;
    /** Use the in-memory fake server instead of a real socket. `true` or mock options. */
    mock?: boolean | MockOptions;
    /** Reconnect automatically after an unexpected disconnect. Default true. */
    autoReconnect?: boolean;
    reconnect?: ReconnectOptions;
    /** Default timeout for {@link Core.request} in ms. Default 10 000. */
    requestTimeout?: number;
    /** Log traffic to the console. */
    debug?: boolean;
}

export type CoreEvents = {
    /** Connection state changed. */
    state: ConnectionState;
    /** Every incoming message (after reply matching). */
    message: Message;
    /** Every outgoing message, at the moment it hits the transport. */
    sent: Message;
    error: Error;
};

export type MessageHandler<T = any> = (payload: T, msg: Message<T>) => void;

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
 * Central client object. Owns the backend connection and is shared by every game.
 *
 * ```ts
 * const core = new Core({ mock: true });          // or { url: 'wss://…' }
 * await core.connect();
 *
 * core.subscribe('turn', (p) => console.log('my turn', p));   // server pushes
 * core.send('game:move', { card: 'AS' });                      // fire-and-forget
 * const res = await core.request('ping');                      // request / reply
 * ```
 *
 * - Messages sent while offline are queued and flushed on (re)connect.
 * - Unexpected disconnects reconnect with exponential back-off.
 * - Pending requests are rejected when the connection drops.
 */
export class Core extends Emitter<CoreEvents> {
    readonly transport: Transport;
    /** The fake server when running in mock mode, otherwise null. */
    readonly mock: MockTransport | null;

    private _state: ConnectionState = 'idle';
    private readonly opts: Required<Pick<CoreOptions, 'autoReconnect' | 'requestTimeout' | 'debug'>> & {
        reconnect: Required<ReconnectOptions>;
    };
    private readonly queue: Message[] = [];
    private readonly pending = new Map<string, PendingRequest>();
    private readonly handlers = new Map<string, Set<MessageHandler>>();
    private reconnectAttempts = 0;
    private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    private wantOpen = false;
    private nextId = 1;
    private destroyed = false;

    constructor(options: CoreOptions = {}) {
        super();
        this.opts = {
            autoReconnect: options.autoReconnect ?? true,
            requestTimeout: options.requestTimeout ?? 10_000,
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
            if (!options.url) throw new Error('Core: either `url` or `mock` must be provided');
            this.mock = null;
            this.transport = new WebSocketTransport(options.url);
        }

        this.transport.on('open', () => this.onOpen());
        this.transport.on('close', (info) => this.onClose(info.wasClean, `${info.code} ${info.reason}`.trim()));
        this.transport.on('message', (msg) => this.onMessage(msg));
        this.transport.on('error', (err) => this.fail(err));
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
            const off = this.on('state', (s) => {
                if (s === 'open') {
                    off();
                    resolve();
                } else if (s === 'closed') {
                    off();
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

    /** Disconnect and release everything. The instance can't be used afterwards. */
    destroy(): void {
        if (this.destroyed) return;
        this.disconnect();
        this.rejectAll('destroyed', 'Core destroyed', true);
        this.queue.length = 0;
        this.handlers.clear();
        this.destroyed = true;
        this.transport.removeAllListeners();
        this.removeAllListeners();
    }

    // ------------------------------------------------------------- messaging

    /** Fire-and-forget. Queued if the connection is not open yet. */
    send<T = unknown>(type: string, payload?: T): void {
        this.assertAlive();
        this.dispatch(this.makeMessage(type, payload));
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

    /**
     * Listen for server messages of one type (pushes, not replies).
     * Use "*" to receive every push. Returns an unsubscribe function.
     */
    subscribe<T = any>(type: string, handler: MessageHandler<T>): () => void {
        let set = this.handlers.get(type);
        if (!set) {
            set = new Set();
            this.handlers.set(type, set);
        }
        set.add(handler as MessageHandler);
        return () => {
            set.delete(handler as MessageHandler);
            if (set.size === 0) this.handlers.delete(type);
        };
    }

    // -------------------------------------------------------------- internals

    private makeMessage<T>(type: string, payload?: T): Message<T> {
        const msg: Message<T> = { type, ts: Date.now() };
        if (payload !== undefined) msg.payload = payload;
        return msg;
    }

    private dispatch(msg: Message): void {
        if (this._state === 'open' && this.transport.isOpen) {
            try {
                this.transport.send(msg);
                this.log('→', msg);
                this.emit('sent', msg);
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

        if (msg.replyTo) {
            const req = this.pending.get(msg.replyTo);
            if (req) {
                this.pending.delete(msg.replyTo);
                clearTimeout(req.timer);
                if (msg.error) req.reject(new RequestError(msg.error, msg.type, 'server'));
                else req.resolve(msg.payload);
            }
            this.emit('message', msg);
            return;
        }

        this.emit('message', msg);
        for (const key of [msg.type, '*']) {
            const set = this.handlers.get(key);
            if (!set) continue;
            for (const fn of [...set]) {
                try {
                    fn(msg.payload, msg);
                } catch (err) {
                    console.error(`[Core] handler for "${key}" threw`, err);
                }
            }
        }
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
        this.emit('state', next);
    }

    private fail(err: Error): void {
        this.log('!', err.message);
        this.emit('error', err);
    }

    private assertAlive(): void {
        if (this.destroyed) throw new Error('Core has been destroyed');
    }

    private log(tag: string, data: unknown): void {
        if (this.opts.debug) console.debug(`[Core] ${tag}`, data);
    }
}
