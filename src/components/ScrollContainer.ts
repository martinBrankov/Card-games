import { Container, Graphics, Rectangle, Ticker, type FederatedPointerEvent, type FederatedWheelEvent } from 'pixi.js';
import { sizeOf } from './layout';
import { theme } from './theme';

export interface ScrollContainerOptions {
    width: number;
    height: number;
    /** Extra space below the content. Default 0. */
    paddingBottom?: number;
    /** Show the scroll bar. Default true. */
    scrollBar?: boolean;
}

const DRAG_THRESHOLD = 8;

/**
 * Vertical scroll area. Put things in `content`, then call `refresh()` when its size changes.
 * Drag with a finger (with inertia), mouse wheel, or scrollTo() from code.
 * A drag cancels taps on buttons inside, so scrolling never presses a button by accident.
 */
export class ScrollContainer extends Container {
    readonly content = new Container({ label: 'scrollContent' });
    onScroll?: (y: number) => void;

    private w: number;
    private h: number;
    private readonly paddingBottom: number;
    private readonly maskG = new Graphics();
    private readonly bar = new Graphics();
    private readonly showBar: boolean;
    private _scrollY = 0;
    private maxScroll = 0;

    private pointerId: number | null = null;
    private startY = 0;
    private startScroll = 0;
    private dragging = false;
    private lastY = 0;
    private lastT = 0;
    private velocity = 0;
    private animTarget: number | null = null;
    private barAlpha = 0;

    constructor(options: ScrollContainerOptions) {
        super({ label: 'ScrollContainer' });
        this.w = options.width;
        this.h = options.height;
        this.paddingBottom = options.paddingBottom ?? 0;
        this.showBar = options.scrollBar ?? true;

        this.content.mask = this.maskG;
        this.addChild(this.maskG, this.content, this.bar);

        this.eventMode = 'static';
        this.on('pointerdown', this.down, this);
        this.on('globalpointermove', this.move, this);
        this.on('pointerup', this.up, this);
        this.on('pointerupoutside', this.up, this);
        this.on('wheel', (e: FederatedWheelEvent) => {
            this.animTarget = null;
            this.velocity = 0;
            this.setScroll(this._scrollY + e.deltaY);
            this.flashBar();
        });

        Ticker.shared.add(this.tick, this);
        this.setSize(this.w, this.h);
    }

    get layoutWidth(): number {
        return this.w;
    }

    get layoutHeight(): number {
        return this.h;
    }

    get scrollY(): number {
        return this._scrollY;
    }

    get maxScrollY(): number {
        return this.maxScroll;
    }

    get isAtBottom(): boolean {
        return this._scrollY >= this.maxScroll - 2;
    }

    setSize(width: number, height: number): void {
        this.w = width;
        this.h = height;
        this.hitArea = new Rectangle(0, 0, width, height);
        this.maskG.clear().rect(0, 0, width, height).fill(0xffffff);
        this.refresh();
    }

    /** Height of the content (bottom edge of the lowest child). */
    get contentHeight(): number {
        // Not content.height: the mask clips the bounds to the visible area
        let bottom = 0;
        for (const c of this.content.children) {
            if (!c.visible) continue;
            bottom = Math.max(bottom, c.y + sizeOf(c).height * c.scale.y);
        }
        return bottom;
    }

    /** Recompute the scroll range after the content changed. */
    refresh(): void {
        const contentH = this.contentHeight + this.paddingBottom;
        this.maxScroll = Math.max(0, contentH - this.h);
        this.setScroll(this._scrollY);
    }

    /** Scroll to a position (animated by default). */
    scrollTo(y: number, animate = true): void {
        this.velocity = 0;
        const target = Math.max(0, Math.min(this.maxScroll, y));
        if (animate) this.animTarget = target;
        else {
            this.animTarget = null;
            this.setScroll(target);
        }
    }

    scrollToBottom(animate = true): void {
        this.refresh();
        this.scrollTo(this.maxScroll, animate);
    }

    override destroy(options?: Parameters<Container['destroy']>[0]): void {
        Ticker.shared.remove(this.tick, this);
        super.destroy(options);
    }

    // ---------------------------------------------------------------- input

    private down(e: FederatedPointerEvent): void {
        if (this.pointerId !== null) return;
        this.pointerId = e.pointerId;
        this.startY = this.lastY = e.global.y;
        this.startScroll = this._scrollY;
        this.lastT = performance.now();
        this.velocity = 0;
        this.animTarget = null;
        this.dragging = false;
    }

    private move(e: FederatedPointerEvent): void {
        if (e.pointerId !== this.pointerId) return;
        const dy = e.global.y - this.startY;
        if (!this.dragging && Math.abs(dy) > DRAG_THRESHOLD && this.maxScroll > 0) {
            this.dragging = true;
            // Buttons under the finger get "pointerupoutside" instead of a press
            this.content.interactiveChildren = false;
        }
        if (!this.dragging) return;

        const now = performance.now();
        const dt = Math.max(1, now - this.lastT);
        this.velocity = 0.8 * ((this.lastY - e.global.y) / dt) + 0.2 * this.velocity; // px per ms
        this.lastY = e.global.y;
        this.lastT = now;

        let next = this.startScroll - dy;
        // rubber band past the edges
        if (next < 0) next = next / 3;
        else if (next > this.maxScroll) next = this.maxScroll + (next - this.maxScroll) / 3;
        this.setScroll(next, true);
    }

    private up(e: FederatedPointerEvent): void {
        if (e.pointerId !== this.pointerId) return;
        this.pointerId = null;
        if (this.dragging) {
            this.dragging = false;
            this.content.interactiveChildren = true;
            if (performance.now() - this.lastT > 100) this.velocity = 0; // finger stopped before release
        }
    }

    // ---------------------------------------------------------------- motion

    private tick(ticker: Ticker): void {
        const dt = ticker.deltaMS;
        if (this.dragging) return;

        if (this.animTarget !== null) {
            const d = this.animTarget - this._scrollY;
            if (Math.abs(d) < 0.5) {
                this.setScroll(this.animTarget);
                this.animTarget = null;
            } else this.setScroll(this._scrollY + d * Math.min(1, dt / 90));
        } else if (Math.abs(this.velocity) > 0.02) {
            this.setScroll(this._scrollY + this.velocity * dt, true);
            this.velocity *= Math.pow(0.995, dt);
            if (this._scrollY <= 0 || this._scrollY >= this.maxScroll) this.velocity *= 0.5;
        } else if (this._scrollY < 0 || this._scrollY > this.maxScroll) {
            // spring back from the rubber band
            const target = this._scrollY < 0 ? 0 : this.maxScroll;
            const d = target - this._scrollY;
            this.setScroll(Math.abs(d) < 0.5 ? target : this._scrollY + d * Math.min(1, dt / 70), true);
        }

        if (this.barAlpha > 0 && !this.dragging && Math.abs(this.velocity) < 0.02 && this.animTarget === null) {
            this.barAlpha = Math.max(0, this.barAlpha - dt / 600);
            this.drawBar();
        }
    }

    private setScroll(y: number, allowOverscroll = false): void {
        const v = allowOverscroll ? y : Math.max(0, Math.min(this.maxScroll, y));
        if (v === this._scrollY && this.content.y === -v) return;
        this._scrollY = v;
        this.content.y = -Math.round(v);
        this.flashBar();
        this.onScroll?.(v);
    }

    private flashBar(): void {
        if (!this.showBar || this.maxScroll <= 0) return;
        this.barAlpha = 1;
        this.drawBar();
    }

    private drawBar(): void {
        this.bar.clear();
        if (!this.showBar || this.maxScroll <= 0 || this.barAlpha <= 0) return;
        const track = this.h - 8;
        const barH = Math.max(24, (track * this.h) / (this.h + this.maxScroll));
        const clamped = Math.max(0, Math.min(this.maxScroll, this._scrollY));
        const y = 4 + (track - barH) * (clamped / this.maxScroll);
        this.bar.roundRect(this.w - 6, y, 3, barH, 1.5).fill({ color: theme.muted, alpha: 0.75 * this.barAlpha });
    }
}
