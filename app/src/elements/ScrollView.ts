import { Container, Graphics, Rectangle, Ticker, type FederatedPointerEvent, type FederatedWheelEvent } from 'pixi.js';
import { Element, type Settings } from './base/Element';
import type { ElementContext } from './base/context';
import { sizeOf } from './base/layout';

export interface ScrollViewConfig {
    width: number;
    height: number;
    /** Extra space under the content. */
    paddingBottom: number;
    scrollBar: boolean;
    /** Keep the thumb visible as a cue for long text. */
    persistentBar?: boolean;
}

export interface ScrollViewCommands {
    scrollTo: { y: number; animate?: boolean };
    scrollToBottom: { animate?: boolean };
    /** Content changed – recompute the scroll range. */
    refresh: void;
    setSize: { width: number; height: number };
}

export interface ScrollViewOutput {
    scroll: number;
}

const DEFAULTS: ScrollViewConfig = { width: 300, height: 300, paddingBottom: 0, scrollBar: true, persistentBar: false };
const DRAG_THRESHOLD = 8;
const STOP_MS = 100;

/**
 * Vertical scroll area. Put things into `content`, then send `refresh`.
 * Finger drag with inertia and rubber band, mouse wheel, animated scrollTo.
 * A drag cancels taps on buttons inside, so scrolling never presses one by accident.
 */
export class ScrollView extends Element<ScrollViewConfig, ScrollViewCommands, ScrollViewOutput> {
    /** Slot for the scrolled content. */
    readonly content = new Container({ label: 'scrollContent' });

    private readonly clip = new Graphics();
    private readonly bar = new Graphics();
    private scrollY = 0;
    private maxScroll = 0;
    private pointerId: number | null = null;
    private startY = 0;
    private startScroll = 0;
    private dragging = false;
    private lastY = 0;
    private lastT = 0;
    private velocity = 0;
    private target: number | null = null;
    private barAlpha = 0;

    constructor(settings?: Settings<ScrollViewConfig>, context?: ElementContext) {
        super('ScrollView', DEFAULTS, settings, context);
        this.content.mask = this.clip;
        this.addChild(this.clip, this.content, this.bar);
        this.eventMode = 'static';
        this.listenPointer();
        this.registerCommands();
        Ticker.shared.add(this.tick, this);
        this.render();
    }

    get scrollPosition(): number {
        return this.scrollY;
    }

    get isAtBottom(): boolean {
        return this.scrollY >= this.maxScroll - 2;
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.height;
    }

    /** Bottom edge of the lowest child (content.height is clipped by the mask). */
    get contentHeight(): number {
        let bottom = 0;
        for (const c of this.content.children) {
            if (c.visible) bottom = Math.max(bottom, c.y + sizeOf(c).height * c.scale.y);
        }
        return bottom;
    }

    override destroy(options?: Parameters<Container['destroy']>[0]): void {
        Ticker.shared.remove(this.tick, this);
        super.destroy(options);
    }

    // ---------------------------------------------------------------- commands

    private registerCommands(): void {
        this.onCommand('scrollTo', ({ y, animate }) => this.scrollTo(y, animate ?? true));
        this.onCommand('scrollToBottom', ({ animate }) => {
            this.refresh();
            this.scrollTo(this.maxScroll, animate ?? true);
        });
        this.onCommand('refresh', () => this.refresh());
        this.onCommand('setSize', (s) => this.configure(s));
    }

    private refresh(): void {
        this.maxScroll = Math.max(0, this.contentHeight + this.config.paddingBottom - this.config.height);
        this.setScroll(this.scrollY);
        this.drawBar();
    }

    private scrollTo(y: number, animate: boolean): void {
        this.velocity = 0;
        const clamped = Math.max(0, Math.min(this.maxScroll, y));
        if (animate) this.target = clamped;
        else {
            this.target = null;
            this.setScroll(clamped);
        }
    }

    protected render(): void {
        const { width, height } = this.config;
        this.hitArea = new Rectangle(0, 0, width, height);
        this.clip.clear().rect(0, 0, width, height).fill(0xffffff);
        this.refresh();
    }

    // ---------------------------------------------------------------- input

    private listenPointer(): void {
        this.on('pointerdown', this.down, this);
        this.on('globalpointermove', this.move, this);
        this.on('pointerup', this.up, this);
        this.on('pointerupoutside', this.up, this);
        this.on('pointercancel', this.up, this);
        this.on('wheel', (e: FederatedWheelEvent) => {
            this.target = null;
            this.velocity = 0;
            this.setScroll(this.scrollY + e.deltaY);
        });
    }

    private down(e: FederatedPointerEvent): void {
        if (this.pointerId !== null) return;
        this.pointerId = e.pointerId;
        this.startY = this.lastY = e.global.y;
        this.startScroll = this.scrollY;
        this.lastT = performance.now();
        this.velocity = 0;
        this.target = null;
        this.dragging = false;
    }

    private move(e: FederatedPointerEvent): void {
        if (e.pointerId !== this.pointerId) return;
        const dy = e.global.y - this.startY;
        if (!this.dragging && Math.abs(dy) > DRAG_THRESHOLD && this.maxScroll > 0) {
            this.dragging = true;
            this.content.interactiveChildren = false; // buttons under the finger get "upoutside"
        }
        if (!this.dragging) return;
        this.trackVelocity(e.global.y);
        this.setScroll(this.rubberBand(this.startScroll - dy), true);
    }

    private up(e: FederatedPointerEvent): void {
        if (e.pointerId !== this.pointerId) return;
        this.pointerId = null;
        if (!this.dragging) return;
        this.dragging = false;
        this.content.interactiveChildren = true;
        if (performance.now() - this.lastT > STOP_MS) this.velocity = 0; // finger stopped before release
    }

    private trackVelocity(y: number): void {
        const now = performance.now();
        const dt = Math.max(1, now - this.lastT);
        this.velocity = 0.8 * ((this.lastY - y) / dt) + 0.2 * this.velocity;
        this.lastY = y;
        this.lastT = now;
    }

    private rubberBand(y: number): number {
        if (y < 0) return y / 3;
        if (y > this.maxScroll) return this.maxScroll + (y - this.maxScroll) / 3;
        return y;
    }

    // ---------------------------------------------------------------- motion

    private tick(ticker: Ticker): void {
        if (this.dragging) return;
        const dt = ticker.deltaMS;
        if (this.target !== null) this.animateToTarget(dt);
        else if (Math.abs(this.velocity) > 0.02) this.coast(dt);
        else if (this.scrollY < 0 || this.scrollY > this.maxScroll) this.springBack(dt);
        this.fadeBar(dt);
    }

    private animateToTarget(dt: number): void {
        const d = this.target! - this.scrollY;
        if (Math.abs(d) < 0.5) {
            this.setScroll(this.target!);
            this.target = null;
        } else this.setScroll(this.scrollY + d * Math.min(1, dt / 90));
    }

    private coast(dt: number): void {
        this.setScroll(this.scrollY + this.velocity * dt, true);
        this.velocity *= Math.pow(0.995, dt);
        if (this.scrollY <= 0 || this.scrollY >= this.maxScroll) this.velocity *= 0.5;
    }

    private springBack(dt: number): void {
        const to = this.scrollY < 0 ? 0 : this.maxScroll;
        const d = to - this.scrollY;
        this.setScroll(Math.abs(d) < 0.5 ? to : this.scrollY + d * Math.min(1, dt / 70), true);
    }

    private setScroll(y: number, allowOverscroll = false): void {
        const v = allowOverscroll ? y : Math.max(0, Math.min(this.maxScroll, y));
        if (v === this.scrollY && this.content.y === -Math.round(v)) return;
        this.scrollY = v;
        this.content.y = -Math.round(v);
        this.barAlpha = 1;
        this.drawBar();
        this.notify('scroll', v);
    }

    private fadeBar(dt: number): void {
        if (this.barAlpha <= 0 || Math.abs(this.velocity) >= 0.02 || this.target !== null) return;
        this.barAlpha = Math.max(0, this.barAlpha - dt / 600);
        this.drawBar();
    }

    private drawBar(): void {
        this.bar.clear();
        const { width, height, scrollBar, persistentBar } = this.config;
        const alpha = persistentBar ? 1 : this.barAlpha;
        if (!scrollBar || this.maxScroll <= 0 || alpha <= 0 || height < 12) return;
        const track = height - 8;
        const barH = Math.min(track, Math.max(24, (track * height) / (height + this.maxScroll)));
        const clamped = Math.max(0, Math.min(this.maxScroll, this.scrollY));
        const y = 4 + (track - barH) * (clamped / this.maxScroll);
        this.bar.roundRect(width - 6, y, 3, barH, 1.5).fill({ color: this.context.theme.muted, alpha: 0.75 * alpha });
    }
}
