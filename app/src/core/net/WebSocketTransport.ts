import { Transport } from './Transport';
import { decode, encode, type Message } from './protocol';

/**
 * The address to connect to: a page served over HTTPS may only open `wss://` (the browser blocks `ws://`
 * as mixed content), so `ws://` becomes `wss://` there – except for a server on this machine.
 */
export function secureSocketUrl(url: string, pageProtocol = globalThis.location?.protocol ?? ''): string {
    const local = /^ws:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/.test(url);
    return pageProtocol === 'https:' && url.startsWith('ws://') && !local ? `wss://${url.slice(5)}` : url;
}

/** Real WebSocket connection to the backend. */
export class WebSocketTransport extends Transport {
    readonly kind = 'websocket' as const;
    readonly url: string;
    private ws: WebSocket | null = null;

    constructor(
        url: string,
        private readonly protocols?: string | string[],
    ) {
        super();
        this.url = secureSocketUrl(url);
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

    drop(): void {
        if (!this.ws) return;
        this.detach();
        this.events.emit('close', { code: 4000, reason: 'Connection dropped', wasClean: false });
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
