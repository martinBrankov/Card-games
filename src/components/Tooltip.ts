import { Container, Graphics, Text, type FederatedPointerEvent } from 'pixi.js';
import { rootOf } from './interaction';
import { theme } from './theme';
import { tween } from '../utils/tween';

export interface TooltipOptions {
    /** Max text width before wrapping. Default 220. */
    maxWidth?: number;
    /** Long-press time on touch screens. Default 450 ms. */
    longPress?: number;
    /** Where to draw. Default: the top-level stage. */
    overlay?: Container;
}

/**
 * Small hint bubble above a target. Shows on mouse hover, or on long-press with a finger,
 * hides on leave / release.
 *
 * ```ts
 * Tooltip.attach(button, 'Раздай картите');
 * ```
 */
export class Tooltip {
    private bubble: Container | null = null;
    private timer: ReturnType<typeof setTimeout> | null = null;
    private readonly opts: Required<Omit<TooltipOptions, 'overlay'>> & Pick<TooltipOptions, 'overlay'>;

    static attach(target: Container, text: string, options: TooltipOptions = {}): Tooltip {
        return new Tooltip(target, text, options);
    }

    constructor(
        private readonly target: Container,
        public text: string,
        options: TooltipOptions = {},
    ) {
        this.opts = { maxWidth: 220, longPress: 450, ...options };
        if (target.eventMode === 'passive' || target.eventMode === 'auto' || target.eventMode === 'none') target.eventMode = 'static';
        target.on('pointerover', this.over, this);
        target.on('pointerout', this.hide, this);
        target.on('pointerdown', this.down, this);
        target.on('pointerup', this.hide, this);
        target.on('pointerupoutside', this.hide, this);
        target.on('destroyed', () => this.detach());
    }

    get isShown(): boolean {
        return this.bubble !== null;
    }

    show(): void {
        this.clearTimer();
        if (this.bubble || this.target.destroyed || !this.target.parent) return;
        const overlay = this.opts.overlay ?? rootOf(this.target);

        const text = new Text({
            text: this.text,
            style: { fontFamily: theme.font, fontSize: 14, fill: theme.text, wordWrap: true, wordWrapWidth: this.opts.maxWidth, align: 'center' },
        });
        text.anchor.set(0.5);
        const w = text.width + 20;
        const h = text.height + 12;
        const bg = new Graphics()
            .roundRect(-w / 2, -h / 2 + 3, w, h, 8)
            .fill({ color: 0x000000, alpha: 0.35 })
            .roundRect(-w / 2, -h / 2, w, h, 8)
            .fill(0x2a3a4c)
            .poly([-6, h / 2 - 1, 6, h / 2 - 1, 0, h / 2 + 6])
            .fill(0x2a3a4c);
        const bubble = new Container({ label: 'Tooltip' });
        bubble.addChild(bg, text);
        bubble.eventMode = 'none';

        // above the target, kept on screen
        const b = this.target.getBounds();
        const top = overlay.toLocal({ x: b.x + b.width / 2, y: b.y });
        const screenW = overlay.hitArea && 'width' in overlay.hitArea ? (overlay.hitArea as { width: number }).width : window.innerWidth;
        const x = Math.max(w / 2 + 6, Math.min(screenW - w / 2 - 6, top.x));
        let y = top.y - h / 2 - 10;
        if (y - h / 2 < 4) y = overlay.toLocal({ x: 0, y: b.y + b.height }).y + h / 2 + 10; // no room above
        bubble.position.set(x, y);
        bubble.alpha = 0;
        overlay.addChild(bubble);
        tween(bubble, { alpha: 1 }, 120);
        this.bubble = bubble;
    }

    hide(): void {
        this.clearTimer();
        this.bubble?.destroy({ children: true });
        this.bubble = null;
    }

    detach(): void {
        this.hide();
        this.target.off('pointerover', this.over, this);
        this.target.off('pointerout', this.hide, this);
        this.target.off('pointerdown', this.down, this);
        this.target.off('pointerup', this.hide, this);
        this.target.off('pointerupoutside', this.hide, this);
    }

    private over(e: FederatedPointerEvent): void {
        if (e.pointerType === 'mouse') {
            this.clearTimer();
            this.timer = setTimeout(() => this.show(), 300);
        }
    }

    private down(e: FederatedPointerEvent): void {
        if (e.pointerType === 'mouse') {
            this.hide();
            return;
        }
        this.clearTimer();
        this.timer = setTimeout(() => this.show(), this.opts.longPress);
    }

    private clearTimer(): void {
        if (this.timer) clearTimeout(this.timer);
        this.timer = null;
    }
}
