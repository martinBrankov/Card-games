import { glass as frosted } from '../../../shared/gameSkin';
import { ink } from '../elements/base/glass';
import { Graphics, Rectangle } from 'pixi.js';
import { Label, Panel, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export type LinkState = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'closed';

export interface ConnectionStatusConfig {
    texts: Record<LinkState, string>;
    /** Shown in brackets, e.g. "mock" or "ws". */
    kind: string;
    colors: Record<LinkState, number>;
}

export interface ConnectionStatusCommands {
    setState: LinkState;
    /** Round-trip time in ms (null = unknown). */
    setRtt: number | null;
    setKind: string;
}

export interface ConnectionStatusOutput {
    /** Tapped (e.g. to ping now). */
    tap: void;
}

const DEFAULTS: ConnectionStatusConfig = {
    texts: { idle: 'Не е свързан', connecting: 'Свързване…', open: 'Свързан', reconnecting: 'Повторно свързване…', closed: 'Затворена връзка' },
    kind: '',
    colors: { idle: 0x8b9bab, connecting: 0xd29922, open: 0x3fb950, reconnecting: 0xd29922, closed: 0xf85149 },
};

const H = 40;

/** Pill showing a connection state and latency. Fed with commands – knows nothing about networking. Origin = center. */
export class ConnectionStatus extends Component<ConnectionStatusConfig, ConnectionStatusCommands, ConnectionStatusOutput> {
    private state: LinkState = 'idle';
    private rtt: number | null = null;
    private readonly bg: Panel;
    private readonly dot = new Graphics();
    private readonly text: Label;

    constructor(settings?: Settings<ConnectionStatusConfig>, context?: ComponentContext) {
        super('ConnectionStatus', DEFAULTS, settings, context);
        this.bg = this.make(Panel, { control: true });
        this.text = this.make(Label, { size: 16, color: frosted ? ink : null, anchorY: 0.5 });
        this.addChild(this.bg, this.dot, this.text);
        this.eventMode = 'static';
        this.cursor = 'pointer';
        this.on('pointertap', () => this.notify('tap'));

        this.onCommand('setState', (s) => {
            this.state = s;
            this.render();
        });
        this.onCommand('setRtt', (ms) => {
            this.rtt = ms;
            this.render();
        });
        this.onCommand('setKind', (kind) => this.configure({ kind }));
        this.render();
    }

    protected render(): void {
        const { texts, kind, colors } = this.config;
        const rtt = this.state === 'open' && this.rtt !== null ? ` · ${this.rtt} ms` : '';
        const label = `${texts[this.state]}${kind ? ` (${kind})` : ''}${rtt}`;
        this.tell(this.text, 'setText', label);
        this.text.position.set(34, 0);
        this.dot.clear().circle(18, 0, 7).fill(colors[this.state]);

        const w = 34 + this.text.layoutWidth + 16;
        this.tell(this.bg, 'setSize', { width: w, height: H });
        this.bg.configure({ background: { fill: this.context.theme.panel, border: this.context.theme.border, borderWidth: 1, radius: H / 2 } });
        this.bg.y = -H / 2;
        this.pivot.x = w / 2;
        this.hitArea = new Rectangle(0, -H / 2, w, H);
    }
}
