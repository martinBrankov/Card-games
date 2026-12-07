/**
 * The lobby's header: the title (the lobby's logo, or its letters) and the number of games, over scenes in
 * the theme (`headerScenes` – `header` in lobby.json, pictures `header-<scene>-panorama` / `-front`), one per
 * kind of games. The lobby page makes it follow „Препоръчани“ (`showKind`: the scene of the kind of the game
 * on show; `autoplay: false`); on its own it shows the next scene every `interval`. A scene comes in with its
 * transition (`HEADER_TRANSITIONS`):
 *
 * - `iris`   – a golden ring opens from the title and the new scene inside it;
 * - `blinds` – the new scene turns in on 3D slats, one after another, each with a flash of light;
 * - `sweep`  – a slanted beam of light wipes across and leaves the new scene behind it;
 * - `zoom`   – the old scene rushes towards the viewer and fades, the new one settles out of a glow.
 *
 * Meanwhile the scene drifts slowly (Ken Burns, four directions), its front objects fly in with a spring
 * and float, gold glints twinkle (`lobby-spark`, else drawn), the logo pulses and a glint runs over it on
 * every change, and on a computer / an Android phone the scene and its front shift apart with the
 * viewer's look (`Look`, parallax). A swipe changes the scene (or `onSwipe`: the spotlight). Everything sleeps while the header
 * is off screen or the page hidden (no timer, paused animations, no frames); with reduced motion it is
 * one still scene. Without scenes it is the plain title with slow rays.
 */
import type { Look } from '../fx/look';
import { clamp, reducedMotion } from '../fx/motion';
import { onScrolling } from '../fx/scrolling';
import { pictureUrl } from '../model/banners';
import { DEFAULT_HEADER_INTERVAL, sceneForKind, type HeaderScene, type HeaderTransition } from '../model/header';
import { gamesCount, h } from './dom';

const SUITS = ['♠', '♥', '♦', '♣'];
const COUNT_UP_MS = 1100;
/** Length of each transition (= its keyframes in styles.css, „header“), ms. */
const TRANSITION_MS: Record<HeaderTransition, number> = { iris: 1300, blinds: 1350, sweep: 1200, zoom: 1100 };
/** When the front objects start flying in after the change began, ms. */
const FRONT_DELAY_MS: Record<HeaderTransition, number> = { iris: 450, blinds: 900, sweep: 600, zoom: 350 };
const SLATS = 8;
const SPARKS = 9;
const SWIPE_PX = 40;
/** Horizontal slant of the sweep's edge over the header's height, px (= `--mh-edge` in styles.css). */
const SWEEP_EDGE = 140;
/** Where the iris opens and the flash glows: the title, as parts of the header (= `--mh-cx` / `--mh-cy`). */
const FOCUS = { x: 0.5, y: 0.62 };
/** How far the scene and its front objects shift at full look (parallax), px. */
const PARALLAX = { back: 8, front: 18 };
const PARALLAX_FPS = 30;
/** After the first scene is there, the others load (any of them may come next), ms. */
const PRELOAD_DELAY_MS = 1500;
/** A picture not decoded after this long is shown anyway (it then appears when it arrives), ms. */
const DECODE_WAIT_MS = 1500;

interface Scene {
    data: HeaderScene;
    element: HTMLElement;
    /** Parallax layer of the scene (moved by the script). */
    back: HTMLElement;
    /** The slow drift (CSS); the blinds' slats go in here too, so they drift with it. */
    pan: HTMLElement;
    image: HTMLImageElement;
    url: string | null;
    /** Parallax layer of the front objects. */
    front: HTMLElement | null;
    frontImage: HTMLImageElement | null;
    frontUrl: string | null;
    ready: Promise<void> | null;
}

export interface MastheadOptions {
    /** The lobby's name („Игри“): the letters when there is no logo, and the heading's label. */
    title: string;
    /** Number of games, counted up under the title. */
    total: number;
    /** The lobby's logo (`lobby-logo`); null = the letters. */
    logo: string | null;
    scenes: readonly HeaderScene[];
    /** Time per scene, ms (with `autoplay`; it also sets how long a scene drifts). */
    interval?: number;
    /** The next scene comes by itself every `interval`; false = only `showKind` / a swipe change it. Default true. */
    autoplay?: boolean;
    /** The kind of games whose scene is shown first (`sceneForKind`); default the first scene. */
    kind?: string | null;
    /** A swipe on the header calls this (1 = next, -1 = back) instead of changing the scene itself. */
    onSwipe?: ((step: number) => void) | null;
    /** A glint picture (`lobby-spark`, transparent); null = drawn ones. */
    spark?: string | null;
    /** The gold ornament along the bottom edge (`lobby-divider`); null = a thin gold line. */
    divider?: string | null;
    /** Where the viewer looks from (the backdrop eases it), for the parallax; null = none. */
    look?: Look | null;
}

export class Masthead {
    readonly element: HTMLElement;
    private readonly stage: HTMLElement | null = null;
    private readonly scenes: Scene[] = [];
    private readonly sparks: HTMLElement[] = [];
    private readonly logoBox: HTMLElement | null;
    private readonly interval: number;
    private readonly autoplay: boolean;
    private readonly look: Look | null;
    private readonly onSwipe: ((step: number) => void) | null;
    private index = 0;
    /** Counts the changes, so a picture that finishes decoding late does not start an old one. */
    private turn = 0;
    private timer = 0;
    private endTimer = 0;
    private ending: (() => void) | null = null;
    private visible = true;
    private scrolling = false;
    private frame = 0;
    private lastFrame = 0;
    private shift = { x: NaN, y: NaN };

    constructor(options: MastheadOptions) {
        this.interval = options.interval ?? DEFAULT_HEADER_INTERVAL;
        this.autoplay = options.autoplay ?? true;
        this.look = options.look ?? null;
        this.onSwipe = options.onSwipe ?? null;
        this.index = sceneForKind(options.scenes, options.kind);
        const subtitle = h('p', { class: 'subtitle' }, gamesCount(options.total));
        this.logoBox = options.logo
            ? h(
                  'span',
                  { class: 'title-logo-box', style: `--logo: url("${options.logo}")` },
                  h('img', { class: 'title-logo', src: options.logo, alt: '', decoding: 'async', draggable: 'false' }),
                  h('span', { class: 'title-glint', 'aria-hidden': 'true' }, h('span', { class: 'title-glint-band' })),
              )
            : null;
        const heading = h(
            'h1',
            { class: options.logo ? 'title has-logo' : 'title', 'aria-label': options.title },
            h('span', { class: 'title-line', 'aria-hidden': 'true' }),
            this.logoBox,
            options.logo ? null : h('span', { class: 'title-word', 'aria-hidden': 'true' }, ...[...options.title].map((letter, i) => h('span', { class: 'title-letter', style: `--i: ${i}` }, letter === ' ' ? ' ' : letter))),
            h('span', { class: 'title-line', 'aria-hidden': 'true' }),
        );
        // the logo already has the suits
        const suits = options.logo ? null : h('div', { class: 'title-suits', 'aria-hidden': 'true' }, ...SUITS.map((suit, i) => h('span', { style: `--i: ${i}` }, suit)));

        if (options.scenes.length) {
            this.scenes = options.scenes.map((scene, i) => this.makeScene(scene, i));
            this.sparks = Array.from({ length: SPARKS }, () => h('span', { class: options.spark ? 'mh-spark has-picture' : 'mh-spark' }));
            this.stage = h(
                'div',
                { class: 'mh-stage', 'aria-hidden': 'true', style: options.spark ? `--spark: url("${options.spark}")` : null },
                ...this.scenes.map((s) => s.element),
                h('div', { class: 'mh-shade' }),
                h('span', { class: 'mh-ring' }),
                h('span', { class: 'mh-beam' }),
                h('span', { class: 'mh-flash' }),
                h('div', { class: 'mh-sparks' }, ...this.sparks),
            );
        }
        const divider = this.stage && options.divider ? h('img', { class: 'mh-divider', src: options.divider, alt: '', decoding: 'async', draggable: 'false', 'aria-hidden': 'true' }) : null;
        this.element = h(
            'header',
            { class: this.stage ? `top masthead${divider ? ' has-divider' : ''}` : 'top' },
            this.stage ?? h('div', { class: 'top-rays', 'aria-hidden': 'true' }),
            heading,
            suits,
            subtitle,
            divider,
        );
        this.countUp(subtitle, options.total);
        if (this.stage) this.start();
    }

    /** Shows the scene of this kind of games (the first scene for a kind without one). */
    showKind(kind: string | null | undefined): void {
        // always through `show`: it also cancels a change still waiting for its picture
        if (this.scenes.length) void this.show(sceneForKind(this.scenes.map((s) => s.data), kind));
    }

    /** Shows the next scene (`step` 1) or the one before (-1). */
    next(step = 1): void {
        const n = this.scenes.length;
        if (n > 1) void this.show((this.index + step + n) % n);
    }

    // ---------------------------------------------------------------- scenes

    private makeScene(data: HeaderScene, i: number): Scene {
        // the small copy is sharp enough on a phone (the bleed of the parallax does not need full detail)
        const { width, height } = this.size();
        const dpr = window.devicePixelRatio || 1;
        const url = pictureUrl(data.pictures, 'panorama', width, height, dpr);
        const frontUrl = pictureUrl(data.pictures, 'front', width, height, dpr);
        const image = h('img', { class: 'mh-img', alt: '', decoding: 'async', draggable: 'false' });
        const frontImage = frontUrl ? h('img', { class: 'mh-front-img', alt: '', decoding: 'async', draggable: 'false' }) : null;
        if (data.focus) {
            image.style.objectPosition = data.focus;
            if (frontImage) frontImage.style.objectPosition = data.focus;
        }
        const pan = h('div', { class: 'mh-pan' }, image);
        const back = h('div', { class: 'mh-back' }, pan);
        const front = frontImage ? h('div', { class: 'mh-front' }, frontImage) : null;
        // each scene drifts its own way; it drifts until it is covered by the next one
        const element = h('div', { class: 'mh-scene', 'data-scene': data.id, 'data-drift': String(i % 4), style: `--mh-scene-ms: ${this.interval * 2 + 2000}ms` }, back, front);
        return { data, element, back, pan, image, url, front, frontImage, frontUrl, ready: null };
    }

    /** Loads and decodes scene `i`'s pictures (once). */
    private prepare(i: number): Promise<void> {
        const scene = this.scenes[i];
        if (!scene) return Promise.resolve();
        scene.ready ??= Promise.all(
            [
                [scene.image, scene.url],
                [scene.frontImage, scene.frontUrl],
            ].map(([image, url]) => {
                if (!(image instanceof HTMLImageElement) || typeof url !== 'string') return undefined;
                image.src = url;
                return image.decode().catch(() => undefined);
            }),
        ).then(() => undefined);
        return scene.ready;
    }

    private async show(next: number): Promise<void> {
        const turn = ++this.turn;
        await Promise.race([this.prepare(next), new Promise((done) => setTimeout(done, DECODE_WAIT_MS))]);
        if (turn === this.turn && next !== this.index) this.change(next);
    }

    /** The change itself: classes for the CSS transitions, slats for the blinds, sparks, the logo's glint. */
    private change(next: number): void {
        const stage = this.stage;
        if (!stage) return;
        if (this.ending) {
            this.finish();
            void stage.offsetWidth; // the same transition again starts from its beginning
        }
        const from = this.scenes[this.index];
        const to = this.scenes[next];
        const type = to.data.transition;
        this.index = next;
        from.element.classList.remove('is-active');
        from.element.classList.add('is-leaving', `leave-${type}`);
        to.element.style.setProperty('--mh-front-delay', `${FRONT_DELAY_MS[type]}ms`);
        to.element.classList.add('is-active', `enter-${type}`);
        const slats = type === 'blinds' ? this.addSlats(to) : null;
        stage.classList.add(`fx-${type}`);
        this.shift = { x: NaN, y: NaN };
        this.scatterSparks();
        this.glint();
        this.ending = () => {
            from.element.classList.remove('is-leaving', `leave-${type}`);
            from.back.style.transform = '';
            if (from.front) from.front.style.transform = '';
            to.element.classList.remove(`enter-${type}`);
            slats?.remove();
            stage.classList.remove(`fx-${type}`);
        };
        this.endTimer = window.setTimeout(() => this.finish(), TRANSITION_MS[type]);
        this.schedule();
        if (this.autoplay) void this.prepare((next + 1) % this.scenes.length); // ready before its turn
    }

    /** Ends the running transition now (its end classes, the slats). */
    private finish(): void {
        clearTimeout(this.endTimer);
        const end = this.ending;
        this.ending = null;
        end?.();
    }

    /** The blinds: the new picture cut into slats that turn in one after another. */
    private addSlats(scene: Scene): HTMLElement {
        const slats = h(
            'div',
            { class: 'mh-slats', style: `--n: ${SLATS}` },
            ...Array.from({ length: SLATS }, (_, i) => {
                const image = h('img', { src: scene.image.currentSrc || scene.url || '', alt: '', draggable: 'false' });
                image.style.objectPosition = scene.image.style.objectPosition;
                return h('span', { class: 'mh-slat', style: `--i: ${i}` }, image);
            }),
        );
        scene.pan.append(slats);
        return slats;
    }

    /** The glints move to new places in the upper part (not over the title). */
    private scatterSparks(): void {
        for (const spark of this.sparks) {
            const left = Math.random() < 0.5 ? 4 + Math.random() * 30 : 66 + Math.random() * 30;
            spark.style.left = `${left.toFixed(1)}%`;
            spark.style.top = `${(8 + Math.random() * 52).toFixed(1)}%`;
            spark.style.setProperty('--s', `${Math.round(12 + Math.random() * 18)}px`);
            spark.style.setProperty('--d', `${(2.2 + Math.random() * 2.4).toFixed(2)}s`);
            spark.style.setProperty('--w', `${(Math.random() * 2.5).toFixed(2)}s`);
        }
    }

    /** A glint runs over the logo and it pulses (the class is put back to start them again). */
    private glint(): void {
        const box = this.logoBox;
        if (!box) return;
        box.classList.remove('is-glinting');
        void box.offsetWidth;
        box.classList.add('is-glinting');
    }

    // ---------------------------------------------------------------- running

    private start(): void {
        const stage = this.stage;
        if (!stage) return;
        const first = this.scenes[this.index];
        // the first scene now, the others once it is there (any of them may come next)
        void this.prepare(this.index).then(() => window.setTimeout(() => this.scenes.forEach((_, i) => void this.prepare(i)), PRELOAD_DELAY_MS));
        first.element.style.setProperty('--mh-front-delay', `${FRONT_DELAY_MS.zoom + 500}ms`);
        first.element.classList.add('is-active', 'enter-zoom');
        stage.classList.add('fx-zoom');
        this.ending = () => {
            first.element.classList.remove('enter-zoom');
            stage.classList.remove('fx-zoom');
        };
        this.endTimer = window.setTimeout(() => this.finish(), TRANSITION_MS.zoom);
        this.scatterSparks();
        this.measure();
        new ResizeObserver(() => this.measure()).observe(this.element);
        new IntersectionObserver(([entry]) => {
            this.visible = entry.isIntersecting;
            this.element.classList.toggle('is-asleep', !this.visible);
            this.schedule();
            this.loop();
        }).observe(this.element);
        document.addEventListener('visibilitychange', () => {
            this.schedule();
            this.loop();
        });
        onScrolling((scrolling) => {
            this.scrolling = scrolling;
            this.loop();
        });
        this.listen();
        this.schedule();
    }

    private schedule(): void {
        clearTimeout(this.timer);
        if (!this.autoplay || !this.visible || document.hidden || reducedMotion() || this.scenes.length < 2) return;
        this.timer = window.setTimeout(() => this.next(), this.interval);
    }

    /** Sizes the effects need in px: the iris's radius (centre → farthest corner), the sweep's slant and width. */
    private measure(): void {
        const stage = this.stage;
        if (!stage) return;
        const w = stage.clientWidth || 1;
        const h = stage.clientHeight || 1;
        const r = Math.hypot(Math.max(FOCUS.x, 1 - FOCUS.x) * w, Math.max(FOCUS.y, 1 - FOCUS.y) * h);
        stage.style.setProperty('--mh-r', `${Math.ceil(r)}px`);
        stage.style.setProperty('--mh-w', `${w}px`);
        stage.style.setProperty('--mh-slant', `${(-Math.atan(SWEEP_EDGE / h)).toFixed(4)}rad`);
    }

    /** A horizontal swipe on the header changes the scene. */
    private listen(): void {
        let start: { x: number; y: number } | null = null;
        this.element.addEventListener('pointerdown', (e) => (start = { x: e.clientX, y: e.clientY }));
        this.element.addEventListener('pointerup', (e) => {
            if (start && Math.abs(e.clientX - start.x) > SWIPE_PX && Math.abs(e.clientX - start.x) > Math.abs(e.clientY - start.y)) {
                const step = e.clientX < start.x ? 1 : -1;
                if (this.onSwipe) this.onSwipe(step);
                else this.next(step);
            }
            start = null;
        });
        this.element.addEventListener('pointercancel', () => (start = null));
    }

    /** Parallax: the current scene and its front objects shift apart with the look, at most `PARALLAX_FPS` times a second, only while it shows and the page rests. */
    private loop(): void {
        const run = !!this.look && this.visible && !this.scrolling && !document.hidden && !reducedMotion();
        if (!run) {
            cancelAnimationFrame(this.frame);
            this.frame = 0;
            return;
        }
        if (this.frame) return;
        const tick = (now: number) => {
            this.frame = requestAnimationFrame(tick);
            if (now - this.lastFrame < 1000 / PARALLAX_FPS - 2) return;
            this.lastFrame = now;
            this.parallax();
        };
        this.frame = requestAnimationFrame(tick);
    }

    private parallax(): void {
        const look = this.look;
        if (!look) return;
        const x = Math.round(clamp(look.x, -1, 1) * 20) / 20;
        const y = Math.round(clamp(look.y, -1, 1) * 20) / 20;
        if (x === this.shift.x && y === this.shift.y) return;
        this.shift = { x, y };
        const scene = this.scenes[this.index];
        scene.back.style.transform = `translate3d(${(-x * PARALLAX.back).toFixed(1)}px, ${(-y * PARALLAX.back * 0.6).toFixed(1)}px, 0)`;
        if (scene.front) scene.front.style.transform = `translate3d(${(x * PARALLAX.front).toFixed(1)}px, ${(y * PARALLAX.front * 0.5).toFixed(1)}px, 0)`;
    }

    /** The header's size in CSS px (= `--mh-height` in styles.css), before it is laid out: for choosing the pictures. */
    private size(): { width: number; height: number } {
        const width = window.innerWidth || 390;
        return { width, height: width >= 600 ? 360 : clamp(width * 0.72, 260, 310) };
    }

    /** „0 игри“ → „32 игри“. */
    private countUp(element: HTMLElement, total: number): void {
        if (reducedMotion()) return;
        const start = performance.now();
        const tick = (now: number) => {
            const k = Math.min(1, (now - start) / COUNT_UP_MS);
            element.textContent = gamesCount(Math.round(total * (1 - Math.pow(1 - k, 3))));
            if (k < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
    }
}
