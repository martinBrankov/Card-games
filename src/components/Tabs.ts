import { Container, Graphics, Rectangle, Text } from 'pixi.js';
import { PressTracker } from './interaction';
import { theme, type ControlState } from './theme';
import { Badge } from './Badge';
import { ease, tween, type TweenHandle } from '../utils/tween';

export interface TabItem<V> {
    value: V;
    label: string;
    disabled?: boolean;
    /** Number shown in a small badge (0 = hidden). */
    badge?: number;
}

export interface TabsOptions<V> {
    items: TabItem<V>[];
    value?: V;
    /** Total width; tabs share it equally. Default 320. */
    width?: number;
    /** Default 44. */
    height?: number;
    onChange?: (value: V, tabs: Tabs<V>) => void;
}

/** Segmented tabs; the highlight slides to the selected tab. */
export class Tabs<V = string> extends Container {
    onChange?: (value: V, tabs: Tabs<V>) => void;

    private readonly items: TabItem<V>[];
    private _value: V;
    private readonly w: number;
    private readonly h: number;
    private readonly tabW: number;
    private readonly bg = new Graphics();
    private readonly pill = new Graphics();
    private readonly labels: Text[] = [];
    private readonly hovers: Graphics[] = [];
    private readonly badges: Badge[] = [];
    private readonly trackers: PressTracker[] = [];
    private pillAnim: TweenHandle | null = null;

    constructor(options: TabsOptions<V>) {
        super({ label: 'Tabs' });
        if (options.items.length === 0) throw new Error('Tabs: no items');
        this.items = options.items;
        this._value = options.value ?? options.items[0].value;
        this.w = options.width ?? 320;
        this.h = options.height ?? 44;
        this.tabW = this.w / this.items.length;
        this.onChange = options.onChange;

        this.bg.roundRect(0, 0, this.w, this.h, this.h / 2).fill(theme.panel).stroke({ width: 1.5, color: theme.border, alignment: 1 });
        this.pill.roundRect(3, 3, this.tabW - 6, this.h - 6, (this.h - 6) / 2).fill(theme.accent);
        this.addChild(this.bg, this.pill);

        this.items.forEach((item, i) => {
            const hit = new Container({ label: `Tab:${item.label}` });
            hit.x = i * this.tabW;
            hit.hitArea = new Rectangle(0, 0, this.tabW, this.h);
            hit.eventMode = item.disabled ? 'none' : 'static';
            hit.cursor = 'pointer';

            const hover = new Graphics();
            const text = new Text({ text: item.label, style: { fontFamily: theme.font, fontSize: 16, fontWeight: '600', fill: theme.text } });
            text.anchor.set(0.5);
            text.position.set(this.tabW / 2, this.h / 2);
            const badge = new Badge({ value: item.badge ?? 0, size: 18 });
            badge.position.set(this.tabW / 2 + text.width / 2 + 12, this.h / 2 - 9);
            hit.addChild(hover, text, badge);
            this.addChild(hit);

            const tracker = new PressTracker(hit, {
                onChange: () => this.drawTab(i, tracker.state(!!item.disabled)),
                onRelease: (inside) => inside && this.select(item.value, true),
            });
            this.labels.push(text);
            this.hovers.push(hover);
            this.badges.push(badge);
            this.trackers.push(tracker);
        });

        this.movePill(false);
        this.items.forEach((item, i) => this.drawTab(i, item.disabled ? 'disabled' : 'normal'));
    }

    get layoutWidth(): number {
        return this.w;
    }

    get layoutHeight(): number {
        return this.h;
    }

    get value(): V {
        return this._value;
    }

    /** Select from code (no onChange). */
    set value(v: V) {
        this.select(v, false);
    }

    setBadge(value: V, count: number): void {
        const i = this.items.findIndex((it) => it.value === value);
        if (i >= 0) this.badges[i].value = count;
    }

    override destroy(options?: Parameters<Container['destroy']>[0]): void {
        this.pillAnim?.stop();
        this.trackers.forEach((t) => t.destroy());
        super.destroy(options);
    }

    private select(v: V, user: boolean): void {
        if (v === this._value) return;
        this._value = v;
        this.movePill(true);
        this.items.forEach((item, i) => this.drawTab(i, item.disabled ? 'disabled' : this.trackers[i].state(false)));
        if (user) this.onChange?.(v, this);
    }

    private movePill(animate: boolean): void {
        const i = Math.max(0, this.items.findIndex((it) => it.value === this._value));
        const x = i * this.tabW;
        this.pillAnim?.stop();
        if (animate) this.pillAnim = tween(this.pill, { x }, 220, ease.outBack);
        else this.pill.x = x;
    }

    private drawTab(i: number, state: ControlState): void {
        const selected = this.items[i].value === this._value;
        const hover = this.hovers[i].clear();
        if (!selected && (state === 'hover' || state === 'pressed')) {
            hover.roundRect(3, 3, this.tabW - 6, this.h - 6, (this.h - 6) / 2).fill({ color: theme.text, alpha: state === 'pressed' ? 0.12 : 0.06 });
        }
        this.labels[i].style.fill = state === 'disabled' ? theme.disabledText : selected ? theme.onAccent : theme.text;
    }
}
