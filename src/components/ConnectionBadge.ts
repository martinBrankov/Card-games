import { Container, Graphics, Text, type DestroyOptions } from 'pixi.js';
import type { Core } from '../core/Core';
import type { ConnectionState } from '../net/protocol';

const STATE_COLOR: Record<ConnectionState, number> = {
    idle: 0x8b9bab,
    connecting: 0xd29922,
    open: 0x3fb950,
    reconnecting: 0xd29922,
    closed: 0xf85149,
};

const STATE_LABEL: Record<ConnectionState, string> = {
    idle: 'Не е свързан',
    connecting: 'Свързване…',
    open: 'Свързан',
    reconnecting: 'Повторно свързване…',
    closed: 'Затворена връзка',
};

export interface ConnectionBadgeOptions {
    core: Core;
    /** Ping the server every N ms while open to show latency. 0 disables. Default 3000. */
    pingInterval?: number;
}

/** Shows the live connection state of a {@link Core} and the round-trip time. */
export class ConnectionBadge extends Container {
    private readonly core: Core;
    private readonly bg = new Graphics();
    private readonly dot = new Graphics();
    private readonly text: Text;
    private readonly unsubscribe: () => void;
    private pingTimer: ReturnType<typeof setInterval> | null = null;
    private rtt: number | null = null;

    constructor(options: ConnectionBadgeOptions) {
        super({ label: 'ConnectionBadge' });
        this.core = options.core;

        this.text = new Text({
            text: '',
            style: { fontFamily: 'system-ui, sans-serif', fontSize: 16, fill: 0xe6edf3 },
        });
        this.text.anchor.set(0, 0.5);
        this.text.position.set(34, 0);
        this.addChild(this.bg, this.dot, this.text);

        this.unsubscribe = this.core.on('state', () => this.refresh());

        const interval = options.pingInterval ?? 3000;
        if (interval > 0) {
            this.pingTimer = setInterval(() => void this.ping(), interval);
            void this.ping();
        }
        this.refresh();
    }

    /** Measure the round-trip time once. */
    async ping(): Promise<number | null> {
        if (!this.core.isOpen) return null;
        const t0 = performance.now();
        try {
            await this.core.request('ping', undefined, 5000);
            this.rtt = Math.round(performance.now() - t0);
        } catch {
            this.rtt = null;
        }
        if (!this.destroyed) this.refresh();
        return this.rtt;
    }

    override destroy(options?: DestroyOptions): void {
        this.unsubscribe();
        if (this.pingTimer) clearInterval(this.pingTimer);
        this.pingTimer = null;
        super.destroy(options);
    }

    private refresh(): void {
        const state = this.core.state;
        const kind = this.core.mock ? 'mock' : 'ws';
        const rtt = state === 'open' && this.rtt !== null ? ` · ${this.rtt} ms` : '';
        this.text.text = `${STATE_LABEL[state]} (${kind})${rtt}`;

        this.dot.clear().circle(18, 0, 7).fill(STATE_COLOR[state]);

        const w = this.text.x + this.text.width + 16;
        const h = 40;
        this.bg.clear().roundRect(0, -h / 2, w, h, h / 2).fill({ color: 0x17212c }).stroke({ width: 1, color: 0x2d3d4f });
        this.pivot.x = w / 2; // keep it centered on its position
    }
}
