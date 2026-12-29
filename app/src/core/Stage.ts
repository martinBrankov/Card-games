import { Application, BitmapText, CanvasTextMetrics, Container, Graphics, HTMLText, Mesh, NineSliceSprite, ParticleContainer, Text, TilingSprite, UPDATE_PRIORITY, type ColorSource, type Ticker } from 'pixi.js';
import { FrameWatch, sharpenTexts, steadyRounding } from './sharpness';

export interface StageOptions {
    background?: ColorSource;
    /** Cap of the device pixel ratio. Default 3, the screens of most phones; a slow device goes down to 2 by itself. */
    maxResolution?: number;
    /**
     * Parts blur what lies behind them (glass panes, the Emerald header): the renderer keeps a back buffer.
     * True on a play page with glass or the Emerald table (`pageLook`).
     */
    backdrops?: boolean;
}

/** What a device that can't keep up at its full density draws at. */
const SLOW_RESOLUTION = 2;
/** Every so many frames the visible texts are checked for sharpness. */
const SHARPEN_EVERY = 10;

export type ResizeListener = (width: number, height: number) => void;

/**
 * Pixi registers the render pipe of these classes when their module loads, and a renderer only knows the pipes
 * that were registered before it was created. Games come later in their own chunks (`GAME_ENTRIES`), so a game
 * whose first `Mesh` or `TilingSprite` arrives with it would crash the renderer ("reading 'validateRenderable'").
 * Referencing the classes here loads them with core, before `Application.init`.
 */
const RENDERABLES = [Graphics, Text, BitmapText, HTMLText, Mesh, NineSliceSprite, TilingSprite, ParticleContainer];

/**
 * Pixi draws a text on a canvas of the page but measures it on an `OffscreenCanvas`, which has no language. In a page
 * with `lang="bg"` Lora uses its Bulgarian letters, which are wider: the text was measured too narrow and its last letter
 * was cut („приклякан(“). Measuring on a canvas of the page gives the width that is drawn.
 */
function measureInPageLanguage(): void {
    const metrics = CanvasTextMetrics as unknown as { __canvas?: HTMLCanvasElement; __context?: unknown };
    metrics.__canvas = document.createElement('canvas');
    metrics.__context = undefined; // made again from the canvas above
}

/**
 * Owns the Pixi Application and its <canvas>.
 * Mounts into a host element and keeps the renderer sized to it.
 *
 * ```ts
 * const stage = await Stage.create(document.getElementById('stage')!);
 * stage.root.addChild(mySprite);
 * stage.onResize((w, h) => mySprite.position.set(w / 2, h / 2));
 * ```
 */
export class Stage {
    readonly app = new Application();
    /** Put your scenes / components in here. */
    readonly root = new Container({ label: 'root' });
    /** Always above `root`: virtual keyboard, dropdown lists, popups. */
    readonly overlay = new Container({ label: 'overlay' });

    private readonly resizeListeners = new Set<ResizeListener>();
    private observer: ResizeObserver | null = null;

    static async create(host: HTMLElement, options: StageOptions = {}): Promise<Stage> {
        const stage = new Stage();
        await stage.init(host, options);
        return stage;
    }

    private constructor() {}

    private wantsBackdrops = false;

    private async init(host: HTMLElement, options: StageOptions): Promise<void> {
        this.wantsBackdrops = Boolean(options.backdrops);
        if (RENDERABLES.some((type) => typeof type !== 'function')) throw new Error('Pixi renderables are missing');
        measureInPageLanguage();
        steadyRounding();
        const resolution = Math.min(window.devicePixelRatio || 1, options.maxResolution ?? 3);

        await this.app.init({
            resizeTo: host,
            background: options.background ?? '#0f1720',
            antialias: true,
            // Glass panes and the Emerald header blur what lies behind them (filters with `blendRequired`).
            useBackBuffer: Boolean(options.backdrops),
            autoDensity: true,
            resolution,
        });

        host.appendChild(this.app.canvas);
        this.app.stage.addChild(this.root, this.overlay);

        // Make the whole screen hit-testable, so components can detect taps on empty space
        // (e.g. a TextInput blurs, a Dropdown closes). app.screen is resized in place.
        this.app.stage.eventMode = 'static';
        this.app.stage.hitArea = this.app.screen;

        // Pixi only listens to window resize; also follow the host element itself
        // (toolbar / log panel changes, mobile address bar, rotation...).
        this.observer = new ResizeObserver(() => this.app.queueResize());
        this.observer.observe(host);

        this.app.renderer.on('resize', (w: number, h: number) => this.notifyResize(w, h));

        this.keepSharp();

        // Expose for the PixiJS devtools browser extension
        (globalThis as { __PIXI_APP__?: Application }).__PIXI_APP__ = this.app;
    }

    /** Draws texts pixel for pixel, and fewer pixels of everything on a device that is too slow for them. */
    private keepSharp(): void {
        const { app } = this;
        const watch = new FrameWatch();
        let frame = 0;
        app.ticker.add((ticker) => {
            if (frame++ % SHARPEN_EVERY === 0) sharpenTexts(app.stage, app.renderer.resolution);
            if (app.renderer.resolution > SLOW_RESOLUTION && watch.add(ticker.elapsedMS)) {
                app.renderer.resize(this.width, this.height, SLOW_RESOLUTION);
            }
        });
    }

    /** Ask before every frame whether it may be drawn; a frame that may not leaves the last picture on the canvas. */
    drawWhen(allowed: () => boolean): void {
        const { app } = this;
        const draw = app.render.bind(app);
        app.ticker.remove(app.render, app);
        // Pixi also draws by itself after a resize: the same question there.
        app.render = () => {
            if (allowed()) draw();
        };
        app.ticker.add(app.render, app, UPDATE_PRIORITY.LOW);
    }

    get width(): number {
        return this.app.screen.width;
    }

    get height(): number {
        return this.app.screen.height;
    }

    get ticker(): Ticker {
        return this.app.ticker;
    }

    get canvas(): HTMLCanvasElement {
        return this.app.canvas;
    }

    /** Filters may read what is behind them (`blendRequired`): WebGL with the back buffer. */
    get backdrops(): boolean {
        return this.app.renderer.name === 'webgl' && this.wantsBackdrops;
    }

    /** Called right away with the current size, then on every resize. Returns an unsubscribe function. */
    onResize(fn: ResizeListener): () => void {
        this.resizeListeners.add(fn);
        fn(this.width, this.height);
        return () => this.resizeListeners.delete(fn);
    }

    destroy(): void {
        this.observer?.disconnect();
        this.observer = null;
        this.resizeListeners.clear();
        this.app.destroy({ removeView: true }, { children: true });
    }

    private notifyResize(width: number, height: number): void {
        for (const fn of [...this.resizeListeners]) fn(width, height);
    }
}
