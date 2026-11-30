import { Container, Graphics, Text, type FederatedPointerEvent } from 'pixi.js';
import { Element, type Settings } from './base/Element';
import type { ElementContext } from './base/context';
import { rootOf } from './base/PressTracker';
import { tween } from './base/tween';

export interface TooltipConfig {
    texts: { text: string };
    /** What the tooltip is about. It shows above this object. */
    target: Container | null;
    /** Wrap width. */
    maxWidth: number;
    /** Long-press time on touch screens (ms). */
    longPress: number;
    /** Hover delay with a mouse (ms). */
    hoverDelay: number;
    background: number;
}

export interface TooltipCommands {
    show: void;
    hide: void;
    setText: string;
}

export interface TooltipOutput {
    show: void;
    hide: void;
}

const DEFAULTS: TooltipConfig = { texts: { text: '' }, target: null, maxWidth: 220, longPress: 450, hoverDelay: 300, background: 0x2a3a4c };

/**
 * Hint bubble above a target: on mouse hover, or long-press with a finger.
 * The tooltip draws itself in the overlay layer while shown.
 */
export class Tooltip extends Element<TooltipConfig, TooltipCommands, TooltipOutput> {
    private readonly bg = new Graphics();
    private readonly text = new Text({ text: '' });
    private timer: ReturnType<typeof setTimeout> | null = null;
    private target: Container | null = null;

    constructor(settings?: Settings<TooltipConfig>, context?: ElementContext) {
        super('Tooltip', DEFAULTS, settings, context);
        this.text.anchor.set(0.5);
        this.addChild(this.bg, this.text);
        this.eventMode = 'none';
        this.visible = false;

        this.onCommand('show', () => this.show());
        this.onCommand('hide', () => this.hide());
        this.onCommand('setText', (t) => this.configure({ texts: { text: t } }));
        this.render();
    }

    get isShown(): boolean {
        return this.visible;
    }

    override destroy(options?: Parameters<Container['destroy']>[0]): void {
        this.unwatch();
        this.clearTimer();
        super.destroy(options);
    }

    protected override onConfigure(): void {
        this.watch(this.config.target);
    }

    protected render(): void {
        if (this.target !== this.config.target) this.watch(this.config.target);
        const theme = this.context.theme;
        this.text.style = { fontFamily: theme.font, fontSize: 14, fill: theme.text, wordWrap: true, wordWrapWidth: this.config.maxWidth, align: 'center' };
        this.text.text = this.config.texts.text;
        const w = this.text.width + 20;
        const h = this.text.height + 12;
        const color = this.config.background;
        this.bg
            .clear()
            .roundRect(-w / 2, -h / 2 + 3, w, h, 8)
            .fill({ color: 0x000000, alpha: 0.35 })
            .roundRect(-w / 2, -h / 2, w, h, 8)
            .fill(color)
            .poly([-6, h / 2 - 1, 6, h / 2 - 1, 0, h / 2 + 6])
            .fill(color);
    }

    // ---------------------------------------------------------------- showing

    private show(): void {
        this.clearTimer();
        const target = this.target;
        if (!target || target.destroyed || !target.parent) return;
        const overlay = this.context.overlay ?? rootOf(target);
        overlay.addChild(this);
        this.placeAbove(target, overlay);
        this.visible = true;
        this.alpha = 0;
        tween<Container>(this, { alpha: 1 }, 120);
        this.notify('show');
    }

    private hide(): void {
        this.clearTimer();
        if (!this.visible) return;
        this.visible = false;
        this.parent?.removeChild(this);
        this.notify('hide');
    }

    /** Above the target, kept on screen; below it if there's no room above. */
    private placeAbove(target: Container, overlay: Container): void {
        const b = target.getBounds();
        const h = this.text.height + 12;
        const w = this.text.width + 20;
        const top = overlay.toLocal({ x: b.x + b.width / 2, y: b.y });
        const screenW = overlay.hitArea && 'width' in overlay.hitArea ? (overlay.hitArea as { width: number }).width : window.innerWidth;
        const x = Math.max(w / 2 + 6, Math.min(screenW - w / 2 - 6, top.x));
        let y = top.y - h / 2 - 10;
        if (y - h / 2 < 4) y = overlay.toLocal({ x: 0, y: b.y + b.height }).y + h / 2 + 10;
        this.position.set(x, y);
    }

    // ---------------------------------------------------------------- target events

    private watch(target: Container | null): void {
        this.unwatch();
        this.target = target;
        if (!target) return;
        if (target.eventMode === 'passive' || target.eventMode === 'auto' || target.eventMode === 'none') target.eventMode = 'static';
        target.on('pointerover', this.handleOver, this);
        target.on('pointerout', this.hide, this);
        target.on('pointerdown', this.handleDown, this);
        target.on('pointerup', this.hide, this);
        target.on('pointerupoutside', this.hide, this);
    }

    private unwatch(): void {
        const t = this.target;
        if (!t) return;
        t.off('pointerover', this.handleOver, this);
        t.off('pointerout', this.hide, this);
        t.off('pointerdown', this.handleDown, this);
        t.off('pointerup', this.hide, this);
        t.off('pointerupoutside', this.hide, this);
        this.target = null;
    }

    private handleOver(e: FederatedPointerEvent): void {
        if (e.pointerType !== 'mouse') return;
        this.clearTimer();
        this.timer = setTimeout(() => this.show(), this.config.hoverDelay);
    }

    private handleDown(e: FederatedPointerEvent): void {
        if (e.pointerType === 'mouse') return this.hide();
        this.clearTimer();
        this.timer = setTimeout(() => this.show(), this.config.longPress);
    }

    private clearTimer(): void {
        if (this.timer) clearTimeout(this.timer);
        this.timer = null;
    }
}
