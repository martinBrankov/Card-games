/**
 * The lobby page: a title, tabs for the kinds of games („Всички“ + one per kind), the spotlight and
 * the banners.
 *
 * „Всички“ shows every kind as its own section (heading + grid); a kind's tab shows only that
 * section, and the spotlight shows that kind's games. The chosen tab is in the address (`#cards`)
 * and remembered for the visit, so „‹ Игри“ in a game comes back to the same tab.
 *
 * Effects: the title's letters drop in and shimmer, the count runs up, a golden pill glides to the
 * chosen tab, switching tabs is a View Transition (banners glide to their new places), headings and
 * banners enter as they scroll into view (`Reveal`), opening a game bursts into gold (`leave.ts`).
 */
import { leaveOnClick } from '../fx/leave';
import { reducedMotion, withViewTransition } from '../fx/motion';
import { Reveal } from '../fx/reveal';
import { spotlightGames, type LobbyCategory, type LobbyConfig } from '../model/lobby';
import { BentoGrid } from './BentoGrid';
import { gamesCount, h } from './dom';
import { Spotlight } from './Spotlight';

const ALL = 'all';
const STORAGE_KEY = 'lobby.tab';
const COUNT_UP_MS = 1100;
const SUITS = ['♠', '♥', '♦', '♣'];

interface Section {
    category: LobbyCategory;
    element: HTMLElement;
    grid: BentoGrid;
}

export class LobbyPage {
    readonly sections: Section[];
    readonly spotlight: Spotlight;
    private readonly tabs = new Map<string, HTMLButtonElement>();
    private readonly tabRow: HTMLElement;
    private readonly glider: HTMLElement;
    private current = ALL;

    constructor(
        root: HTMLElement,
        private readonly categories: readonly LobbyCategory[],
        private readonly config: LobbyConfig,
        version: string | null,
    ) {
        const total = categories.reduce((n, c) => n + c.games.length, 0);
        const reveal = new Reveal();
        this.glider = h('span', { class: 'tab-glider', 'aria-hidden': 'true' });
        this.tabRow = h('div', { class: 'tabs' }, this.glider);
        for (const [id, name, count] of [[ALL, config.allLabel, total] as const, ...categories.map((c) => [c.id, c.name, c.games.length] as const)]) {
            const tab = h('button', { class: 'tab', type: 'button', 'data-tab': id }, h('span', {}, name), h('span', { class: 'tab-count' }, String(count)));
            tab.addEventListener('click', () => this.show(id));
            this.tabs.set(id, tab);
            this.tabRow.append(tab);
        }
        this.spotlight = new Spotlight(config.play, version, config.spotlight?.intervalMs);
        this.sections = categories.map((category) => {
            const grid = new BentoGrid(category.games, version, reveal);
            const title = h('h2', { class: 'kind-title' }, h('span', {}, category.name), h('span', { class: 'kind-count' }, gamesCount(category.games.length)));
            reveal.watch(title);
            const element = h('section', { class: 'kind', 'data-kind': category.id }, title, grid.element);
            return { category, element, grid };
        });
        const subtitle = h('p', { class: 'subtitle' }, gamesCount(total));
        const header = h(
            'header',
            { class: 'top' },
            h('div', { class: 'top-rays', 'aria-hidden': 'true' }),
            h(
                'h1',
                { class: 'title', 'aria-label': config.title },
                h('span', { class: 'title-line', 'aria-hidden': 'true' }),
                h('span', { class: 'title-word', 'aria-hidden': 'true' }, ...[...config.title].map((letter, i) => this.letter(letter, i))),
                h('span', { class: 'title-line', 'aria-hidden': 'true' }),
            ),
            h('div', { class: 'title-suits', 'aria-hidden': 'true' }, ...SUITS.map((suit, i) => h('span', { style: `--i: ${i}` }, suit))),
            subtitle,
        );
        root.replaceChildren(
            header,
            h('nav', { class: 'tabs-bar', 'aria-label': 'Видове игри' }, this.tabRow),
            h('main', { class: 'kinds' }, this.spotlight.element, ...this.sections.map((s) => s.element)),
        );
        leaveOnClick(root);
        this.countUp(subtitle, total);
        this.watchTabs();
        window.addEventListener('hashchange', () => this.show(this.fromHash(), false));
        this.apply(this.fromHash() ?? sessionStorage.getItem(STORAGE_KEY) ?? ALL);
    }

    /** Shows one kind (`id`) or every kind (`all`), with a View Transition. */
    show(id: string | null, scroll = true): void {
        const target = this.known(id);
        if (target === this.current) return;
        withViewTransition(() => this.apply(target));
        if (scroll) window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
    }

    private apply(id: string): void {
        this.current = this.known(id);
        for (const [tabId, tab] of this.tabs) tab.setAttribute('aria-pressed', String(tabId === this.current));
        for (const section of this.sections) section.element.hidden = this.current !== ALL && section.category.id !== this.current;
        this.spotlight.setGames(spotlightGames(this.categories, this.config.spotlight, this.current));
        sessionStorage.setItem(STORAGE_KEY, this.current);
        const hash = this.current === ALL ? '' : `#${this.current}`;
        if (location.hash !== hash) history.replaceState(null, '', `${location.pathname}${location.search}${hash}`);
        this.tabs.get(this.current)?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
        this.moveGlider();
    }

    private known(id: string | null): string {
        return id && (id === ALL || this.sections.some((s) => s.category.id === id)) ? id : ALL;
    }

    /** The golden pill under the chosen tab (it glides: CSS transition on left / width). */
    private moveGlider(): void {
        const tab = this.tabs.get(this.current);
        if (!tab) return;
        this.glider.style.transform = `translateX(${tab.offsetLeft}px)`;
        this.glider.style.width = `${tab.offsetWidth}px`;
    }

    /** Fades the edges of the tab row where more tabs are hidden; keeps the pill in place on resize. */
    private watchTabs(): void {
        const row = this.tabRow;
        const more = () => {
            const left = row.scrollLeft > 4;
            const right = row.scrollLeft + row.clientWidth < row.scrollWidth - 4;
            row.dataset.more = left && right ? 'both' : left ? 'left' : right ? 'right' : '';
        };
        row.addEventListener('scroll', more, { passive: true });
        new ResizeObserver(() => {
            more();
            this.moveGlider();
        }).observe(row);
        document.fonts?.ready.then(() => this.moveGlider());
        // the bar gets a glow once the page scrolls under it
        const bar = row.parentElement!;
        const onScroll = () => bar.classList.toggle('stuck', window.scrollY > bar.offsetTop - 1);
        window.addEventListener('scroll', onScroll, { passive: true });
        onScroll();
    }

    private letter(letter: string, i: number): HTMLElement {
        return h('span', { class: 'title-letter', style: `--i: ${i}` }, letter === ' ' ? ' ' : letter);
    }

    /** „0 игри“ → „21 игри“. */
    private countUp(element: HTMLElement, total: number): void {
        if (reducedMotion()) return;
        const start = performance.now();
        const tick = (now: number) => {
            const t = Math.min(1, (now - start) / COUNT_UP_MS);
            element.textContent = gamesCount(Math.round(total * (1 - Math.pow(1 - t, 3))));
            if (t < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
    }

    private fromHash(): string | null {
        return decodeURIComponent(location.hash.replace(/^#\/?/, '')) || null;
    }
}
