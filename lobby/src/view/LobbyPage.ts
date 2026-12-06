/**
 * The lobby page: a title, tabs for the kinds of games („Всички“ + one per kind) and the banners.
 *
 * „Всички“ shows every kind as its own section (heading + grid); a kind's tab shows only that
 * section. The chosen tab is in the address (`#cards`) and remembered for the visit, so „‹ Игри“
 * in a game comes back to the same tab.
 */
import type { LobbyCategory, LobbyConfig } from '../model/lobby';
import { BentoGrid } from './BentoGrid';
import { gamesCount, h } from './dom';

const ALL = 'all';
const STORAGE_KEY = 'lobby.tab';

interface Section {
    category: LobbyCategory;
    element: HTMLElement;
    grid: BentoGrid;
}

export class LobbyPage {
    readonly sections: Section[];
    private readonly tabs = new Map<string, HTMLButtonElement>();
    private current = ALL;

    constructor(
        root: HTMLElement,
        categories: readonly LobbyCategory[],
        config: LobbyConfig,
        version: string | null,
    ) {
        const total = categories.reduce((n, c) => n + c.games.length, 0);
        const nav = h('div', { class: 'tabs' });
        for (const [id, name, count] of [[ALL, config.allLabel, total] as const, ...categories.map((c) => [c.id, c.name, c.games.length] as const)]) {
            const tab = h('button', { class: 'tab', type: 'button', 'data-tab': id }, h('span', {}, name), h('span', { class: 'tab-count' }, String(count)));
            tab.addEventListener('click', () => this.show(id));
            this.tabs.set(id, tab);
            nav.append(tab);
        }
        this.sections = categories.map((category) => {
            const grid = new BentoGrid(category.games, version);
            const element = h(
                'section',
                { class: 'kind', 'data-kind': category.id },
                h('h2', { class: 'kind-title' }, h('span', {}, category.name), h('span', { class: 'kind-count' }, gamesCount(category.games.length))),
                grid.element,
            );
            return { category, element, grid };
        });
        const header = h(
            'header',
            { class: 'top' },
            h('h1', { class: 'title' }, h('span', { class: 'title-line', 'aria-hidden': 'true' }), h('span', {}, config.title), h('span', { class: 'title-line', 'aria-hidden': 'true' })),
            h('p', { class: 'subtitle' }, gamesCount(total)),
            h('nav', { class: 'tabs-bar', 'aria-label': 'Видове игри' }, nav),
        );
        root.replaceChildren(header, h('main', { class: 'kinds' }, ...this.sections.map((s) => s.element)));
        window.addEventListener('hashchange', () => this.show(this.fromHash(), false));
        // fade the edge where more tabs are hidden (a phone does not fit all of them)
        const more = () => {
            const left = nav.scrollLeft > 4;
            const right = nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 4;
            nav.dataset.more = left && right ? 'both' : left ? 'left' : right ? 'right' : '';
        };
        nav.addEventListener('scroll', more, { passive: true });
        new ResizeObserver(more).observe(nav);
        this.show(this.fromHash() ?? sessionStorage.getItem(STORAGE_KEY) ?? ALL, false);
    }

    /** Shows one kind (`id`) or every kind (`all`). */
    show(id: string | null, scroll = true): void {
        const known = id === ALL || this.sections.some((s) => s.category.id === id);
        this.current = known && id ? id : ALL;
        for (const [tabId, tab] of this.tabs) tab.setAttribute('aria-pressed', String(tabId === this.current));
        for (const section of this.sections) section.element.hidden = this.current !== ALL && section.category.id !== this.current;
        sessionStorage.setItem(STORAGE_KEY, this.current);
        const hash = this.current === ALL ? '' : `#${this.current}`;
        if (location.hash !== hash) history.replaceState(null, '', `${location.pathname}${location.search}${hash}`);
        this.tabs.get(this.current)?.scrollIntoView({ block: 'nearest', inline: 'center' });
        if (scroll) window.scrollTo({ top: 0 });
    }

    private fromHash(): string | null {
        return decodeURIComponent(location.hash.replace(/^#\/?/, '')) || null;
    }
}
