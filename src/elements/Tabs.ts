import { Container, Graphics, Rectangle, Text } from 'pixi.js';
import { Element, type Settings } from './base/Element';
import type { ElementContext } from './base/context';
import { mergeConfig, type DeepPartial } from './base/config';
import { SkinView, type SkinAsset } from './base/skin';
import { PressTracker } from './base/PressTracker';
import type { ControlState, Theme } from './base/theme';
import { ease, tween, type TweenHandle } from './base/tween';

export interface TabItem {
    value: string;
    label: string;
    disabled?: boolean;
    /** Number in a small badge (0 = hidden). */
    badge?: number;
}

export interface TabsAssets {
    track: SkinAsset;
    /** The sliding highlight. */
    pill: SkinAsset;
    text: number;
    textSelected: number;
    textDisabled: number;
    badge: number;
}

export interface TabsConfig {
    items: TabItem[];
    value: string | null;
    width: number;
    height: number;
    assets: DeepPartial<TabsAssets>;
}

export interface TabsCommands {
    setValue: string;
    setBadge: { value: string; count: number };
}

export interface TabsOutput {
    change: string;
}

const DEFAULTS: TabsConfig = { items: [], value: null, width: 320, height: 44, assets: {} };

function themeAssets(theme: Theme): TabsAssets {
    return {
        track: { fill: theme.panel, border: theme.border, borderWidth: 1.5 },
        pill: { fill: theme.accent },
        text: theme.text,
        textSelected: theme.onAccent,
        textDisabled: theme.disabledText,
        badge: 0xe5484d,
    };
}

interface TabView {
    item: TabItem;
    hit: Container;
    hover: Graphics;
    label: Text;
    badge: Container;
    badgeBg: Graphics;
    badgeText: Text;
    tracker: PressTracker;
}

/** Segmented tabs; the highlight slides to the selected tab. */
export class Tabs extends Element<TabsConfig, TabsCommands, TabsOutput> {
    private value: string;
    private readonly track: SkinView;
    private readonly pill: SkinView;
    private readonly views: TabView[] = [];
    private pillAnimation: TweenHandle | null = null;

    constructor(settings?: Settings<TabsConfig>, context?: ElementContext) {
        super('Tabs', DEFAULTS, settings, context);
        if (this.config.items.length === 0) throw new Error('Tabs: no items');
        this.value = this.config.value ?? this.config.items[0].value;
        this.track = new SkinView(this.context.assets);
        this.pill = new SkinView(this.context.assets);
        this.addChild(this.track, this.pill);
        this.buildTabs();

        this.onCommand('setValue', (v) => this.select(v, false));
        this.onCommand('setBadge', ({ value, count }) => this.setBadge(value, count));
        this.render();
        this.movePill(false);
    }

    get selected(): string {
        return this.value;
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.height;
    }

    override destroy(options?: Parameters<Container['destroy']>[0]): void {
        this.pillAnimation?.stop();
        this.views.forEach((v) => v.tracker.destroy());
        super.destroy(options);
    }

    private tabWidth(): number {
        return this.config.width / this.config.items.length;
    }

    private buildTabs(): void {
        const theme = this.context.theme;
        const tw = this.tabWidth();
        const h = this.config.height;
        this.config.items.forEach((item, i) => {
            const hit = new Container({ label: `Tab:${item.label}` });
            hit.x = i * tw;
            hit.hitArea = new Rectangle(0, 0, tw, h);
            hit.eventMode = item.disabled ? 'none' : 'static';
            hit.cursor = 'pointer';
            const hover = new Graphics();
            const label = new Text({ text: item.label, style: { fontFamily: theme.font, fontSize: 16, fontWeight: '600', fill: 0xffffff } });
            label.anchor.set(0.5);
            label.position.set(tw / 2, h / 2);
            const badge = new Container();
            const badgeBg = new Graphics();
            const badgeText = new Text({ text: '', style: { fontFamily: theme.font, fontSize: 11, fontWeight: '700', fill: 0xffffff } });
            badgeText.anchor.set(0.5);
            badge.addChild(badgeBg, badgeText);
            badge.position.set(tw / 2 + label.width / 2 + 12, h / 2 - 9);
            hit.addChild(hover, label, badge);
            this.addChild(hit);

            const view: TabView = { item, hit, hover, label, badge, badgeBg, badgeText, tracker: null as unknown as PressTracker };
            view.tracker = new PressTracker(hit, {
                onChange: () => this.drawTab(view, view.tracker.state(!!item.disabled)),
                onRelease: (inside) => inside && this.select(item.value, true),
            });
            this.views.push(view);
            this.drawBadge(view);
        });
    }

    private select(value: string, user: boolean): void {
        if (value === this.value || !this.config.items.some((i) => i.value === value)) return;
        this.value = value;
        this.movePill(true);
        this.render();
        if (user) this.notify('change', value);
    }

    private setBadge(value: string, count: number): void {
        const view = this.views.find((v) => v.item.value === value);
        if (!view) return;
        view.item = { ...view.item, badge: count };
        this.drawBadge(view);
    }

    private movePill(animate: boolean): void {
        const i = Math.max(0, this.config.items.findIndex((it) => it.value === this.value));
        const x = i * this.tabWidth() + 3;
        this.pillAnimation?.stop();
        if (animate) this.pillAnimation = tween(this.pill, { x }, 220, ease.outBack);
        else this.pill.x = x;
    }

    protected render(): void {
        const assets = mergeConfig(themeAssets(this.context.theme), this.config.assets);
        const { width, height } = this.config;
        this.track.draw(assets.track, width, height, height / 2);
        this.pill.y = 3;
        this.pill.draw(assets.pill, this.tabWidth() - 6, height - 6, (height - 6) / 2);
        this.views.forEach((v) => this.drawTab(v, v.item.disabled ? 'disabled' : v.tracker.state(false)));
    }

    private drawTab(view: TabView, state: ControlState): void {
        const assets = mergeConfig(themeAssets(this.context.theme), this.config.assets);
        const selected = view.item.value === this.value;
        const h = this.config.height;
        view.hover.clear();
        if (!selected && (state === 'hover' || state === 'pressed')) {
            view.hover.roundRect(3, 3, this.tabWidth() - 6, h - 6, (h - 6) / 2).fill({ color: assets.text, alpha: state === 'pressed' ? 0.12 : 0.06 });
        }
        view.label.tint = state === 'disabled' ? assets.textDisabled : selected ? assets.textSelected : assets.text;
    }

    private drawBadge(view: TabView): void {
        const count = view.item.badge ?? 0;
        view.badge.visible = count > 0;
        if (!count) return;
        const assets = mergeConfig(themeAssets(this.context.theme), this.config.assets);
        view.badgeText.text = count > 99 ? '99+' : String(count);
        const w = Math.max(18, view.badgeText.width + 10);
        view.badgeBg.clear().roundRect(-w / 2, -9, w, 18, 9).fill(assets.badge).stroke({ width: 2, color: this.context.theme.bg, alignment: 0 });
        view.badge.scale.set(1.3);
        tween(view.badge.scale, { x: 1, y: 1 }, 220, ease.outBack);
    }
}
