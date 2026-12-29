/**
 * The room behind the lobby: every kind's picture (`lobby/banners/section-<kind>-panorama.webp`) as a
 * fixed layer that fills the screen, in the black of the interface (styles.css), over the glow and under the gold dust. The kind being looked
 * at fades in and the others out: on a kind's tab it is that kind (it changes while the pages slide);
 * on „Всички“ it is the last section that reaches into the top half of the screen (an
 * IntersectionObserver: nothing is measured while scrolling), or the last one when the end of the page
 * is in sight (a short last section never gets that high) – none above the first one, so the title
 * and the spotlight keep the plain black room.
 *
 * A picture is loaded when its kind first shows, the rest a moment after the start.
 */
import type { LobbyCategory } from '../model/lobby';
import { h } from './dom';

/** Ms after the start when the pictures not shown yet are loaded. */
const PRELOAD_MS = 1500;
/** A section counts as looked at when it reaches into the top half of the screen. */
const LOOKED_AT = '0px 0px -50% 0px';

export class KindBackdrop {
    readonly element: HTMLElement;
    private readonly layers = new Map<string, { element: HTMLElement; url: string }>();
    /** The kinds of „Всички“ in order, and those reaching into the top half of the screen. */
    private order: string[] = [];
    private readonly seen = new Set<string>();
    /** The end of „Всички“ is on screen. */
    private atEnd = false;
    /** The kind of the tab on screen; null = „Всички“. */
    private tab: string | null = null;
    private active: string | null = null;

    constructor(categories: readonly LobbyCategory[]) {
        for (const category of categories) {
            if (!category.background) continue;
            this.layers.set(category.id, { element: h('div', { class: 'kind-scene', 'data-kind': category.id }), url: category.background });
        }
        this.element = h('div', { class: 'kind-backdrop', 'aria-hidden': 'true' }, ...[...this.layers.values()].map((l) => l.element));
        window.setTimeout(() => this.layers.forEach((_, kind) => this.load(kind)), PRELOAD_MS);
    }

    /** Puts the layers behind everything else in `parent` (before the dust canvas). */
    mount(parent: HTMLElement): void {
        parent.prepend(this.element);
    }

    /** The sections of „Всички“, in order (kind id + element), and an element at the end of the page. */
    watch(sections: { kind: string; element: HTMLElement }[], end: HTMLElement): void {
        this.order = sections.map((s) => s.kind);
        const kindOf = new Map(sections.map((s) => [s.element, s.kind]));
        const observer = new IntersectionObserver(
            (entries) => {
                for (const entry of entries) {
                    const kind = kindOf.get(entry.target as HTMLElement)!;
                    if (entry.isIntersecting) this.seen.add(kind);
                    else this.seen.delete(kind);
                }
                this.refresh();
            },
            { rootMargin: LOOKED_AT },
        );
        for (const section of sections) observer.observe(section.element);
        new IntersectionObserver(([entry]) => {
            this.atEnd = entry.isIntersecting;
            this.refresh();
        }).observe(end);
    }

    /** The tab on screen: a kind's id, or null for „Всички“. */
    setTab(kind: string | null): void {
        this.tab = kind;
        this.refresh();
    }

    private refresh(): void {
        this.show(this.tab ?? this.sectionInView());
    }

    /** On „Всички“: the last section reaching into the top half of the screen, the last one at the end. */
    private sectionInView(): string | null {
        if (this.atEnd && this.order.length) return this.order[this.order.length - 1];
        return this.order.filter((kind) => this.seen.has(kind)).at(-1) ?? null;
    }

    private show(kind: string | null): void {
        if (kind === this.active) return;
        this.active = kind;
        if (kind) this.load(kind);
        this.layers.forEach((layer, id) => layer.element.classList.toggle('on', id === kind));
    }

    private load(kind: string): void {
        const layer = this.layers.get(kind);
        if (layer && !layer.element.style.backgroundImage) layer.element.style.backgroundImage = `url("${layer.url}")`;
    }
}
