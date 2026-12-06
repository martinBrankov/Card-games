/**
 * The lobby page: a title, tabs for the kinds of games („Всички“ + one per kind) and, under them,
 * one page per tab side by side – the lobby moves between them horizontally.
 *
 * Pages: „Всички“ has the spotlight and every kind as its own section (heading + grid); a kind's
 * page has its own spotlight (its games) and its section. Behind them the screen shows the picture of
 * the kind being looked at (`KindBackdrop`). A swipe to the side or a tap on a tab
 * scrolls the pager (CSS scroll snap, one page per swipe); the golden pill under the tabs follows
 * the scroll position as it moves, and the pages next to the one on screen shrink and dim a little.
 * The pager is as tall as the page on screen. The chosen tab is in the address (`#cards`) and
 * remembered for the visit, so „‹ Игри“ in a game comes back to the same page.
 *
 * Effects: the title's letters (or the lobby's logo) drop in and shimmer, the count runs up, headings and banners enter
 * as they come into view (`Reveal` – also when a page slides in), opening a game bursts into gold
 * (`leave.ts`).
 */
import { leaveOnClick } from '../fx/leave';
import { clamp, reducedMotion } from '../fx/motion';
import { Reveal } from '../fx/reveal';
import { watchScrolling } from '../fx/scrolling';
import { spotlightGames, type LobbyCategory, type LobbyConfig } from '../model/lobby';
import { BentoGrid } from './BentoGrid';
import { gamesCount, h } from './dom';
import { KindBackdrop } from './KindBackdrop';
import { Spotlight } from './Spotlight';

const ALL = 'all';
const STORAGE_KEY = 'lobby.tab';
const COUNT_UP_MS = 1100;
const SETTLE_MS = 140;
const SUITS = ['♠', '♥', '♦', '♣'];

interface Section {
    category: LobbyCategory;
    element: HTMLElement;
    grid: BentoGrid;
}

/** One tab's page in the pager. */
interface Page {
    id: string;
    element: HTMLElement;
    spotlight: Spotlight;
    sections: Section[];
}

export class LobbyPage {
    readonly pages: Page[];
    private readonly tabs: HTMLButtonElement[] = [];
    private readonly tabRow: HTMLElement;
    private readonly glider: HTMLElement;
    private readonly pager: HTMLElement;
    private readonly bar: HTMLElement;
    private readonly reveal = new Reveal();
    /** The kinds' pictures behind the page; `main.ts` mounts it. */
    readonly scenes: KindBackdrop;
    private heights: number[] = [];
    private current = -1;
    private pressed = -1;
    private frame = 0;
    private settleTimer = 0;

    constructor(
        root: HTMLElement,
        private readonly categories: readonly LobbyCategory[],
        private readonly config: LobbyConfig,
        private readonly version: string | null,
        /** The lobby's own logo (`lobby/banners/lobby-logo.webp`): shown instead of the title's letters; null = the letters. */
        logo: string | null = null,
    ) {
        const total = categories.reduce((n, c) => n + c.games.length, 0);
        this.glider = h('span', { class: 'tab-glider', 'aria-hidden': 'true' });
        this.tabRow = h('div', { class: 'tabs', role: 'tablist' }, this.glider);
        const tabs: [string, string, number][] = [[ALL, config.allLabel, total], ...categories.map((c) => [c.id, c.name, c.games.length] as [string, string, number])];
        tabs.forEach(([id, name, count], i) => {
            const tab = h('button', { class: 'tab', type: 'button', role: 'tab', 'data-tab': id }, h('span', {}, name), h('span', { class: 'tab-count' }, String(count)));
            tab.addEventListener('click', () => this.go(i));
            this.tabs.push(tab);
            this.tabRow.append(tab);
        });
        this.pages = [this.makePage(ALL, categories), ...categories.map((c) => this.makePage(c.id, [c]))];
        this.scenes = new KindBackdrop(categories);
        const end = h('div', { class: 'page-end', 'aria-hidden': 'true' });
        this.pages[0].element.querySelector('.page-inner')?.append(end);
        this.scenes.watch(this.pages[0].sections.map((s) => ({ kind: s.category.id, element: s.element })), end);
        this.pager = h('main', { class: 'pager' }, ...this.pages.map((p) => p.element));
        this.bar = h('nav', { class: 'tabs-bar', 'aria-label': 'Видове игри' }, this.tabRow);

        const subtitle = h('p', { class: 'subtitle' }, gamesCount(total));
        const header = h(
            'header',
            { class: 'top' },
            h('div', { class: 'top-rays', 'aria-hidden': 'true' }),
            h(
                'h1',
                { class: logo ? 'title has-logo' : 'title', 'aria-label': config.title },
                h('span', { class: 'title-line', 'aria-hidden': 'true' }),
                logo ? h('img', { class: 'title-logo', src: logo, alt: '', decoding: 'async', draggable: 'false' }) : null,
                logo ? null : h('span', { class: 'title-word', 'aria-hidden': 'true' }, ...[...config.title].map((letter, i) => h('span', { class: 'title-letter', style: `--i: ${i}` }, letter === ' ' ? ' ' : letter))),
                h('span', { class: 'title-line', 'aria-hidden': 'true' }),
            ),
            // the logo already has the suits
            logo ? null : h('div', { class: 'title-suits', 'aria-hidden': 'true' }, ...SUITS.map((suit, i) => h('span', { style: `--i: ${i}` }, suit))),
            subtitle,
        );
        root.replaceChildren(header, this.bar, this.pager);
        leaveOnClick(root);
        this.countUp(subtitle, total);
        this.listen();
        window.addEventListener('hashchange', () => this.go(this.indexOf(this.fromHash())));
        const start = this.indexOf(this.fromHash() ?? sessionStorage.getItem(STORAGE_KEY));
        this.measure();
        this.pager.scrollLeft = start * this.pager.clientWidth;
        this.update();
        this.settle(false);
    }

    /** The current tab's id (`all` or a kind's id). */
    get tab(): string {
        return this.pages[Math.max(0, this.current)].id;
    }

    /** The sections of the „Всички“ page (one grid per kind). */
    get sections(): Section[] {
        return this.pages[0].sections;
    }

    /** Slides to the page of tab `i`. */
    go(i: number): void {
        const left = clamp(i, 0, this.pages.length - 1) * this.pager.clientWidth;
        this.pager.scrollTo({ left, behavior: reducedMotion() ? 'auto' : 'smooth' });
    }

    private makePage(id: string, categories: readonly LobbyCategory[]): Page {
        const spotlight = new Spotlight(this.config.play, this.version, this.config.spotlight?.intervalMs);
        spotlight.setGames(spotlightGames(this.categories, this.config.spotlight, id));
        const sections = categories.map((category) => {
            const grid = new BentoGrid(category.games, this.version, this.reveal);
            const title = h('h2', { class: 'kind-title' }, h('span', {}, category.name), h('span', { class: 'kind-count' }, gamesCount(category.games.length)));
            this.reveal.watch(title);
            const element = h('section', { class: 'kind', 'data-kind': category.id }, title, grid.element);
            return { category, element, grid };
        });
        const element = h(
            'section',
            { class: 'page', 'data-page': id, role: 'tabpanel' },
            h('div', { class: 'page-inner' }, spotlight.element, ...sections.map((s) => s.element)),
        );
        return { id, element, spotlight, sections };
    }

    private indexOf(id: string | null): number {
        return Math.max(0, this.pages.findIndex((p) => p.id === id));
    }

    private listen(): void {
        watchScrolling(this.pager);
        this.pager.addEventListener('scroll', () => {
            // the pages get their own layers only while they slide (will-change in styles.css)
            this.pager.classList.add('is-swiping');
            if (!this.frame) this.frame = requestAnimationFrame(() => this.update());
            clearTimeout(this.settleTimer);
            this.settleTimer = window.setTimeout(() => this.settle(true), SETTLE_MS);
        }, { passive: true });
        // the pages change height (columns, pictures): keep the pager as tall as the page on screen
        let width = this.pager.clientWidth;
        const resize = new ResizeObserver(() => {
            this.measure();
            // only a new width moves the pager back onto its page (its height changes while swiping)
            if (this.pager.clientWidth !== width && this.current >= 0) {
                width = this.pager.clientWidth;
                this.pager.scrollLeft = this.current * width;
            }
            this.update();
        });
        this.pages.forEach((p) => resize.observe(p.element));
        resize.observe(this.pager);
        // fade the edges of the tab row where more tabs are hidden
        const more = () => {
            const row = this.tabRow;
            const left = row.scrollLeft > 4;
            const right = row.scrollLeft + row.clientWidth < row.scrollWidth - 4;
            row.dataset.more = left && right ? 'both' : left ? 'left' : right ? 'right' : '';
        };
        this.tabRow.addEventListener('scroll', more, { passive: true });
        new ResizeObserver(more).observe(this.tabRow);
        document.fonts?.ready.then(() => this.update());
        // the bar gets a glow once the page scrolls under it = the header above it is out of sight
        const header = this.bar.previousElementSibling;
        if (header) new IntersectionObserver(([entry]) => this.bar.classList.toggle('stuck', !entry.isIntersecting)).observe(header);
    }

    private measure(): void {
        this.heights = this.pages.map((p) => p.element.offsetHeight);
    }

    /** Follows the horizontal position: the pill, the chosen tab, the pager's height, the side pages' look. */
    private update(): void {
        this.frame = 0;
        const width = this.pager.clientWidth || 1;
        const raw = clamp(this.pager.scrollLeft / width, 0, this.pages.length - 1);
        const pos = Math.abs(raw - Math.round(raw)) < 0.002 ? Math.round(raw) : raw;
        const from = Math.floor(pos);
        const to = Math.min(this.pages.length - 1, from + 1);
        const t = pos - from;
        const a = this.tabs[from];
        const b = this.tabs[to];
        this.glider.style.transform = `translateX(${a.offsetLeft + (b.offsetLeft - a.offsetLeft) * t}px)`;
        this.glider.style.width = `${a.offsetWidth + (b.offsetWidth - a.offsetWidth) * t}px`;
        const nearest = Math.round(pos);
        if (nearest !== this.pressed) {
            this.pressed = nearest;
            this.tabs.forEach((tab, i) => {
                tab.setAttribute('aria-pressed', String(i === nearest));
                tab.setAttribute('aria-selected', String(i === nearest));
            });
            this.tabs[nearest].scrollIntoView({ block: 'nearest', inline: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
            const id = this.pages[nearest].id;
            this.scenes.setTab(id === ALL ? null : id);
        }
        const height = t < 0.001 ? this.heights[from] : Math.max(this.heights[from], this.heights[to]);
        if (height) this.pager.style.height = `${height}px`;
        this.pages.forEach((page, i) => page.element.style.setProperty('--away', clamp(Math.abs(i - pos), 0, 1).toFixed(3)));
    }

    /** The scroll stopped on a page: it becomes the current one. */
    private settle(scrollUp: boolean): void {
        const index = Math.round(this.pager.scrollLeft / (this.pager.clientWidth || 1));
        this.pager.classList.remove('is-swiping');
        if (index === this.current) return;
        this.current = index;
        const page = this.pages[index];
        this.pages.forEach((p, i) => {
            p.spotlight.setRunning(i === index);
            p.element.inert = i !== index;
        });
        sessionStorage.setItem(STORAGE_KEY, page.id);
        const hash = page.id === ALL ? '' : `#${page.id}`;
        if (location.hash !== hash) history.replaceState(null, '', `${location.pathname}${location.search}${hash}`);
        // a new page starts at its top
        const top = this.pager.getBoundingClientRect().top + window.scrollY - this.bar.offsetHeight;
        if (scrollUp && window.scrollY > top + 4) window.scrollTo({ top, behavior: reducedMotion() ? 'auto' : 'smooth' });
    }

    /** „0 игри“ → „21 игри“. */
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

    private fromHash(): string | null {
        return decodeURIComponent(location.hash.replace(/^#\/?/, '')) || null;
    }
}
