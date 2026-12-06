/**
 * The room behind the lobby: every kind's picture (`lobby/banners/section-<kind>-panorama.webp`) as a
 * fixed layer that fills the screen, over the green glow and under the gold dust. The kind being looked
 * at fades in and the others out: on a kind's tab it is that kind (it changes while the pages slide);
 * on „Всички“ it is the section whose top has passed the middle of the screen – none above the first
 * one, so the title and the spotlight keep the plain green room.
 *
 * A picture is loaded when its kind first shows, the rest a moment after the start.
 */
import type { LobbyCategory } from '../model/lobby';
import { h } from './dom';

/** Ms after the start when the pictures not shown yet are loaded. */
const PRELOAD_MS = 1500;
/** Part of the screen's height a section's top must pass to count as looked at. */
const LINE = 0.5;

export class KindBackdrop {
    readonly element: HTMLElement;
    private readonly layers = new Map<string, { element: HTMLElement; url: string }>();
    private sections: { kind: string; element: HTMLElement }[] = [];
    /** The kind of the tab on screen; null = „Всички“. */
    private tab: string | null = null;
    private active: string | null = null;
    private frame = 0;

    constructor(categories: readonly LobbyCategory[]) {
        for (const category of categories) {
            if (!category.background) continue;
            this.layers.set(category.id, { element: h('div', { class: 'kind-scene', 'data-kind': category.id }), url: category.background });
        }
        this.element = h('div', { class: 'kind-backdrop', 'aria-hidden': 'true' }, ...[...this.layers.values()].map((l) => l.element));
        window.addEventListener('scroll', () => this.schedule(), { passive: true });
        window.addEventListener('resize', () => this.schedule(), { passive: true });
        window.setTimeout(() => this.layers.forEach((_, kind) => this.load(kind)), PRELOAD_MS);
    }

    /** Puts the layers behind everything else in `parent` (before the dust canvas). */
    mount(parent: HTMLElement): void {
        parent.prepend(this.element);
    }

    /** The sections of „Всички“, in order (kind id + element). */
    watch(sections: { kind: string; element: HTMLElement }[]): void {
        this.sections = sections;
        this.schedule();
    }

    /** The tab on screen: a kind's id, or null for „Всички“. */
    setTab(kind: string | null): void {
        this.tab = kind;
        this.refresh();
    }

    private schedule(): void {
        if (!this.frame) this.frame = requestAnimationFrame(() => this.refresh());
    }

    private refresh(): void {
        this.frame = 0;
        this.show(this.tab ?? this.sectionInView());
    }

    /** On „Всички“: the last section whose top is above the line. */
    private sectionInView(): string | null {
        const line = innerHeight * LINE;
        let kind: string | null = null;
        for (const section of this.sections) if (section.element.getBoundingClientRect().top <= line) kind = section.kind;
        return kind;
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
