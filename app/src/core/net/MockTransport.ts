import type { LocalServer, ServerSession } from '../../game';
import { Transport } from './Transport';
import { decode, encode, type Message } from './protocol';

export interface MockContext {
    /** The raw incoming message. */
    msg: Message;
    /** Push a server-initiated message to the client. */
    push(type: string, payload?: unknown): void;
}

/**
 * Fake server handler. Return a value (or a Promise) to reply to a request;
 * throw to reply with an error. Return value is ignored for fire-and-forget messages.
 */
export type MockHandler = (payload: any, ctx: MockContext) => unknown | Promise<unknown>;

export interface MockOptions {
    /** One-way network latency in ms. A tuple gives a random range. Default [20, 80]. */
    latency?: number | [min: number, max: number];
    /** Time until the connection opens. Default 300 ms. */
    connectDelay?: number;
    /** Make every connect attempt fail (to test reconnecting). */
    failConnect?: boolean;
    /**
     * A whole game server run in the page: every frame goes to it instead of the handlers
     * (a new session per connection, closed when the connection closes or drops).
     */
    server?: LocalServer | null;
}

/**
 * In-memory stand-in for the backend. Behaves like a WebSocket:
 * async open, latency on every frame, JSON round-trip of every message.
 *
 * Add fake server logic with {@link handle}:
 * ```ts
 * core.mock?.handle('room:join', (p) => ({ roomId: 'r1', players: [p.name] }));
 * ```
 */
export class MockTransport extends Transport {
    readonly kind = 'mock' as const;
    readonly options: Required<MockOptions>;

    private open = false;
    private session: ServerSession | null = null;
    private readonly handlers = new Map<string, MockHandler>();
    private readonly timers = new Set<ReturnType<typeof setTimeout>>();
    private sessionCounter = 0;

    constructor(options: MockOptions = {}) {
        super();
        this.options = {
            latency: options.latency ?? [20, 80],
            connectDelay: options.connectDelay ?? 300,
            failConnect: options.failConnect ?? false,
            server: options.server ?? null,
        };
        this.installDefaultHandlers();
    }

    get isOpen(): boolean {
        return this.open;
    }

    /** Register (or replace) a fake server handler for a message type. */
    handle(type: string, handler: MockHandler): this {
        this.handlers.set(type, handler);
        return this;
    }

    connect(): void {
        this.clearTimers();
        this.open = false;
        this.later(this.options.connectDelay, () => {
            if (this.options.failConnect) {
                this.events.emit('close', { code: 1006, reason: 'Mock: connection refused', wasClean: false });
                return;
            }
            this.open = true;
            this.events.emit('open');
            if (this.options.server) {
                this.session = this.options.server.connect({ send: (msg) => this.deliver(msg) });
                return;
            }
            this.push('welcome', { sessionId: `mock-${++this.sessionCounter}`, serverTime: Date.now() });
        });
    }

    send(msg: Message): void {
        if (!this.open) throw new Error('Mock transport is not open');
        // JSON round-trip, exactly like a real socket would do
        const received = decode(encode(msg));
        if (!received) return;
        const session = this.session;
        if (session) this.later(this.latency(), () => this.open && session === this.session && session.receive(received));
        else this.later(this.latency(), () => void this.serve(received));
    }

    close(code = 1000, reason = 'Client closed'): void {
        if (!this.open) return;
        this.open = false;
        this.clearTimers();
        this.endSession();
        this.later(0, () => this.events.emit('close', { code, reason, wasClean: true }));
    }

    /** Server-initiated message (broadcast, game event...). */
    push(type: string, payload?: unknown): void {
        if (!this.open) return;
        this.deliver({ type, payload, ts: Date.now() });
    }

    /** Simulate a network drop (unclean close). Core will try to reconnect. */
    drop(): void {
        if (!this.open) return;
        this.open = false;
        this.clearTimers();
        this.endSession();
        this.events.emit('close', { code: 1006, reason: 'Mock: connection lost', wasClean: false });
    }

    private endSession(): void {
        const session = this.session;
        this.session = null;
        session?.close();
    }

    // ------------------------------------------------------------------

    private async serve(msg: Message): Promise<void> {
        if (!this.open) return;
        const handler = this.handlers.get(msg.type);
        const ctx: MockContext = { msg, push: (type, payload) => this.push(type, payload) };

        if (!handler) {
            if (msg.id) this.reply(msg, undefined, `Mock: no handler for "${msg.type}"`);
            return;
        }

        try {
            const result = await handler(msg.payload, ctx);
            if (msg.id) this.reply(msg, result);
        } catch (err) {
            if (msg.id) this.reply(msg, undefined, err instanceof Error ? err.message : String(err));
        }
    }

    private reply(request: Message, payload: unknown, error?: string): void {
        const msg: Message = { type: request.type, replyTo: request.id, ts: Date.now() };
        if (error !== undefined) msg.error = error;
        else if (payload !== undefined) msg.payload = payload;
        this.deliver(msg);
    }

    private deliver(msg: Message): void {
        const frame = encode(msg);
        this.later(this.latency(), () => {
            if (!this.open) return;
            const decoded = decode(frame);
            if (decoded) this.events.emit('message', decoded);
        });
    }

    private installDefaultHandlers(): void {
        this.handle('ping', (_p, { msg }) => ({ clientTs: msg.ts, serverTs: Date.now() }));
        this.handle('echo', (payload) => payload);
        this.handle('broadcast', (payload, { push }) => {
            push('broadcast', payload);
            return { delivered: true };
        });
    }

    private latency(): number {
        const l = this.options.latency;
        if (typeof l === 'number') return l;
        const [min, max] = l;
        return min + Math.random() * (max - min);
    }

    private later(ms: number, fn: () => void): void {
        const t = setTimeout(() => {
            this.timers.delete(t);
            fn();
        }, ms);
        this.timers.add(t);
    }

    private clearTimers(): void {
        for (const t of this.timers) clearTimeout(t);
        this.timers.clear();
    }
}
