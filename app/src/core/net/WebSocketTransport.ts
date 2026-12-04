import { Transport } from './Transport';
import { decode, encode, type Message } from './protocol';

/**
 * Checks a server address before it is used: only `ws:` / `wss:`, and a page served over HTTPS may only use
 * `wss:` (a browser blocks `ws:` there anyway) – except for localhost, where plain `ws:` is fine for development.
 * Returns the cleaned URL; throws an Error with a message for the player otherwise.
 */
export function resolveSocketUrl(input: string, pageProtocol: string = typeof location === 'undefined' ? 'http:' : location.protocol): string {
    let url: URL;
    try {
        url = new URL(input);
    } catch {
        throw new Error('Невалиден адрес на сървъра.');
    }
    if (url.protocol !== 'ws:' && url.protocol !== 'wss:') throw new Error('Адресът на сървъра трябва да започва с wss://.');
    const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '[::1]';
    if (url.protocol === 'ws:' && pageProtocol === 'https:' && !local) throw new Error('От HTTPS страница се ползва само wss:// (защитена връзка).');
    return url.toString();
}

/** Real WebSocket connection to the backend. */
export class WebSocketTransport extends Transport {
    readonly kind = 'websocket' as const;
    private ws: WebSocket | null = null;

    constructor(
        readonly url: string,
        private readonly protocols?: string | string[],
    ) {
        super();
    }

    get isOpen(): boolean {
        return this.ws?.readyState === WebSocket.OPEN;
    }

    connect(): void {
        this.detach();

        let ws: WebSocket;
        try {
            ws = new WebSocket(this.url, this.protocols);
        } catch (err) {
            // Invalid URL etc. Report as a failed (unclean) close so Core can react.
            this.events.emit('error', err instanceof Error ? err : new Error(String(err)));
            queueMicrotask(() => this.events.emit('close', { code: 1006, reason: 'Invalid WebSocket URL', wasClean: false }));
            return;
        }
        this.ws = ws;

        ws.onopen = () => this.events.emit('open');

        ws.onmessage = (event: MessageEvent) => {
            if (typeof event.data !== 'string') {
                this.events.emit('error', new Error('Binary frames are not supported'));
                return;
            }
            const msg = decode(event.data);
            if (msg) this.events.emit('message', msg);
            else this.events.emit('error', new Error(`Invalid frame: ${event.data.slice(0, 120)}`));
        };

        ws.onerror = () => this.events.emit('error', new Error('WebSocket error'));

        ws.onclose = (event: CloseEvent) => {
            if (this.ws === ws) this.ws = null;
            this.events.emit('close', { code: event.code, reason: event.reason, wasClean: event.wasClean });
        };
    }

    send(msg: Message): void {
        if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
            throw new Error('WebSocket is not open');
        }
        this.ws.send(encode(msg));
    }

    close(code = 1000, reason = 'Client closed'): void {
        this.ws?.close(code, reason);
    }

    /** Drop the current socket silently (no events), used before reconnecting. */
    private detach(): void {
        const ws = this.ws;
        if (!ws) return;
        ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null;
        if (ws.readyState === WebSocket.CONNECTING || ws.readyState === WebSocket.OPEN) ws.close();
        this.ws = null;
    }
}
