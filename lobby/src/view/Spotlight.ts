/**
 * The big banner at the top: one game at a time (`spotlightGames`), changing by itself every
 * `intervalMs` – the new game fades in over the old one, whose picture keeps zooming until it is
 * covered (no jump) while its texts fade away; the new texts slide in, a golden bar under it fills
 * up until the next game. Swipe or the dots change it by hand; holding a finger / the mouse
 * on it pauses it. The whole banner opens the game (with the flourish of `leave.ts`).
 * Every change is told to `onChange` (the header shows the scene of the game's kind).
 */
import { pickBanner, pictureUrl } from '../model/banners';
import { gameUrl, type LobbyGame } from '../model/lobby';
import { reducedMotion } from '../fx/motion';
import { h } from './dom';

const DEFAULT_INTERVAL = 5500;
/** The widest the page gets (styles.css --page), px. */
const PAGE_WIDTH = 1280;
const SWIPE_PX = 40;
/** How long the old game stays under the new one (= the fade in styles.css). */
const LEAVE_MS = 900;
/** A little longer, so the new game is fully drawn before the old one goes. */
const LEAVE_MARGIN_MS = 250;

export class Spotlight {
    readonly element: HTMLElement;
    private readonly stage: HTMLElement;
    private readonly dots: HTMLElement;
    private games: LobbyGame[] = [];
    private slides: HTMLElement[] = [];
    private index = 0;
    private timer = 0;
    private leaveTimer = 0;
    private paused = false;
    private running = true;
    /** Called with the game shown, on every change (also the first). */
    onChange: ((game: LobbyGame) => void) | null = null;

    constructor(
        private readonly play: string,
        private readonly version: string | null,
        private readonly interval = DEFAULT_INTERVAL,
    ) {
        this.stage = h('div', { class: 'spot-stage' });
        this.dots = h('div', { class: 'spot-dots', role: 'tablist' });
        this.element = h('section', { class: 'spotlight', 'aria-roledescription': 'carousel', 'aria-label': 'Препоръчани игри' }, this.stage, this.dots);
        this.element.style.setProperty('--interval', `${interval}ms`);
        this.listen();
    }

    /** Shows these games, from the first. */
    setGames(games: readonly LobbyGame[]): void {
        this.games = [...games];
        this.index = 0;
        this.slides = this.games.map((game, i) => this.makeSlide(game, i));
        this.stage.replaceChildren(...this.slides, h('span', { class: 'ring', 'aria-hidden': 'true' }));
        this.dots.replaceChildren(
            ...this.games.map((game, i) => {
                const dot = h('button', { class: 'spot-dot', type: 'button', role: 'tab', 'aria-label': game.name }, h('span', { class: 'spot-dot-fill' }));
                dot.addEventListener('click', () => this.go(i));
                return dot;
            }),
        );
        this.element.hidden = this.games.length === 0;
        this.go(0);
    }

    /** The game on show; null when there is none. */
    get current(): LobbyGame | null {
        return this.games[this.index] ?? null;
    }

    /** Only the spotlight of the page on screen changes by itself; the others wait. */
    setRunning(running: boolean): void {
        if (running === this.running) return;
        this.running = running;
        this.element.classList.toggle('stopped', !running);
        if (running) this.go(this.index);
        else clearTimeout(this.timer);
    }

    next(step = 1): void {
        if (this.games.length) this.go((this.index + step + this.games.length) % this.games.length);
    }

    private go(i: number): void {
        const leaving = i !== this.index ? this.slides[this.index] : undefined;
        this.index = i;
        // the old game stays opaque under the new one (its zoom goes on) until the new one has faded in
        clearTimeout(this.leaveTimer);
        this.slides.forEach((slide) => slide !== leaving && slide.classList.remove('is-leaving'));
        if (leaving) {
            leaving.classList.add('is-leaving');
            this.leaveTimer = window.setTimeout(() => leaving.classList.remove('is-leaving'), LEAVE_MS + LEAVE_MARGIN_MS);
        }
        this.slides.forEach((slide, n) => {
            slide.classList.toggle('is-active', n === i);
            slide.setAttribute('aria-hidden', String(n !== i));
            slide.tabIndex = n === i ? 0 : -1;
        });
        [...this.dots.children].forEach((dot, n) => {
            dot.classList.remove('is-active');
            dot.setAttribute('aria-selected', String(n === i));
        });
        const dot = this.dots.children[i] as HTMLElement | undefined;
        if (dot) {
            void dot.offsetWidth; // restart the fill animation
            dot.classList.add('is-active');
        }
        // the next picture is decoded before its turn, so it does not pop in
        this.slides[(i + 1) % this.slides.length]?.querySelector('img')?.decode().catch(() => undefined);
        this.schedule();
        const game = this.games[i];
        if (game) this.onChange?.(game);
    }

    private schedule(): void {
        clearTimeout(this.timer);
        if (this.paused || !this.running || this.games.length < 2 || reducedMotion() || document.hidden) return;
        this.timer = window.setTimeout(() => this.next(), this.interval);
    }

    private setPaused(paused: boolean): void {
        this.paused = paused;
        this.element.classList.toggle('paused', paused);
        if (paused) clearTimeout(this.timer);
        else this.go(this.index); // the bar starts again
    }

    private listen(): void {
        let start: { x: number; y: number } | null = null;
        let swiped = false;
        this.stage.addEventListener('pointerdown', (e) => {
            start = { x: e.clientX, y: e.clientY };
            swiped = false;
            this.setPaused(true);
        });
        this.stage.addEventListener('pointerup', (e) => {
            if (start && Math.abs(e.clientX - start.x) > SWIPE_PX && Math.abs(e.clientX - start.x) > Math.abs(e.clientY - start.y)) {
                swiped = true;
                this.paused = false;
                this.element.classList.remove('paused');
                this.next(e.clientX < start.x ? 1 : -1);
            } else if (e.pointerType !== 'mouse') this.setPaused(false);
            start = null;
        });
        this.stage.addEventListener('pointercancel', () => {
            start = null;
            this.setPaused(false);
        });
        this.stage.addEventListener('pointerleave', (e) => {
            if (e.pointerType === 'mouse') this.setPaused(false);
        });
        this.stage.addEventListener('pointerenter', (e) => {
            if (e.pointerType === 'mouse') this.setPaused(true);
        });
        // a swipe is not a tap on the game
        this.stage.addEventListener('click', (e) => {
            if (!swiped) return;
            e.preventDefault();
            e.stopImmediatePropagation();
            swiped = false;
        }, true);
        document.addEventListener('visibilitychange', () => this.schedule());
    }

    private makeSlide(game: LobbyGame, i: number): HTMLElement {
        // the frame is 16:10 on a phone, 21:8 from 600 px (styles.css → .spot-stage), about as wide as the screen
        const aspect = matchMedia('(min-width: 600px)').matches ? 21 / 8 : 16 / 10;
        const width = Math.min(window.innerWidth, PAGE_WIDTH);
        const dpr = window.devicePixelRatio || 1;
        const banner = pickBanner(game.banners, aspect);
        const url = banner && pictureUrl(game.banners, banner.kind, width, width / aspect, dpr);
        // the logo: clamp(72px, 23vw, 190px) high, at most 55 % wide (styles.css → .spot-logo)
        const logoHeight = Math.min(190, Math.max(72, window.innerWidth * 0.23));
        const logo = pictureUrl(game.banners, 'logo', width * 0.55, logoHeight, dpr, 'contain');
        const art = url
            ? h('img', { class: 'spot-img', src: url, alt: '', decoding: 'async', draggable: 'false', loading: i < 2 ? 'eager' : 'lazy' })
            : h('div', { class: 'spot-img spot-placeholder' }, h('span', { class: 'tile-mark' }, game.mark));
        if (url && game.focus) art.style.objectPosition = game.focus;
        const illustrated = game.badge === '3D' && !logo;
        const kicker = game.badge && !game.kind.startsWith(game.badge) ? `${game.badge} · ${game.kind}` : game.kind;
        const slide = h(
            'a',
            { class: illustrated ? 'spot-slide spot-cover' : 'spot-slide', href: gameUrl(game.id, this.version), 'data-leave': '', 'data-game': game.id, 'aria-label': `${game.name} – ${game.tagline}` },
            h('div', { class: 'spot-art' }, art),
            h('div', { class: 'spot-shade' }),
            // a logo sits in the top-left corner; without one the name is written above the tagline
            logo ? h('img', { class: 'spot-logo', src: logo, alt: game.name, decoding: 'async', draggable: 'false' }) : null,
            h(
                'div',
                { class: 'spot-text' },
                h('span', { class: 'spot-kicker' }, kicker),
                game.banners.logo ? null : h('span', { class: 'spot-name' }, game.name),
                h('span', { class: 'spot-tagline' }, game.tagline),
                h('span', { class: 'spot-play' }, h('span', { class: 'spot-play-icon', 'aria-hidden': 'true' }, '▶'), this.play),
            ),
        );
        slide.style.setProperty('--tile-color', game.color);
        if (game.banners.logo) slide.classList.add('has-logo');
        return slide;
    }
}
