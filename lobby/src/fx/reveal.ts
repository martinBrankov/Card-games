/**
 * Entrances and „only animate what is seen“, with two IntersectionObservers:
 *   - an element that comes into view while the page rests (the first screen, a tab's page sliding in)
 *     gets `revealed arrive`: CSS plays its entrance; elements that come in together get growing delays
 *     (`--reveal-delay`), top-left first, so the banners arrive in a wave;
 *   - below the screen nothing waits for the scroll: an element is shown (`revealed`, no entrance) when
 *     it gets within a screen under the visible part, and one reached during a fast scroll is shown at
 *     once too. A scroll never plays entrances: on a phone each one starts new layers while the page
 *     moves, and the banners arrived in jerks;
 *   - `in-view` is on while it is on screen: the endless effects (slow zoom, shine, golden border)
 *     run only then (`animation-play-state`), which keeps phones cool.
 */
import { reducedMotion } from './motion';

const STEP_MS = 70;
const MAX_STEPS = 8;
/** How far under the screen elements are shown ahead of the scroll. */
const AHEAD = '0px 0px 100% 0px';
/** The page counts as scrolling until this long after its last scroll event (ms). */
const SCROLL_IDLE_MS = 250;

export class Reveal {
    private readonly observer: IntersectionObserver;
    private readonly ahead: IntersectionObserver;
    private lastScroll = -Infinity;

    constructor() {
        this.observer = new IntersectionObserver((entries) => this.update(entries), { threshold: [0, 0.12] });
        this.ahead = new IntersectionObserver((entries) => this.prepare(entries), { rootMargin: AHEAD });
        window.addEventListener('scroll', () => (this.lastScroll = performance.now()), { passive: true });
    }

    /** Watches an element (it starts hidden: class `pending`). */
    watch(element: HTMLElement): void {
        if (reducedMotion()) {
            element.classList.add('revealed', 'in-view');
            return;
        }
        element.classList.add('pending');
        this.observer.observe(element);
        this.ahead.observe(element);
    }

    /** Elements under the screen, within a screen of it: shown now, without an entrance. */
    private prepare(entries: IntersectionObserverEntry[]): void {
        for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            this.ahead.unobserve(entry.target);
            // on screen already: `update` gives it its entrance
            if (entry.boundingClientRect.top < window.innerHeight) continue;
            this.show(entry.target as HTMLElement, false, 0);
        }
    }

    private update(entries: IntersectionObserverEntry[]): void {
        const entrance = performance.now() - this.lastScroll > SCROLL_IDLE_MS;
        const arriving = entries
            .filter((e) => e.isIntersecting && e.intersectionRatio >= 0.12 && e.target.classList.contains('pending'))
            .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left);
        arriving.forEach((entry, i) => this.show(entry.target as HTMLElement, entrance, i));
        for (const entry of entries) entry.target.classList.toggle('in-view', entry.isIntersecting);
    }

    /** Shows an element; with `entrance` it plays its entrance, the `step`-th of a wave. */
    private show(element: HTMLElement, entrance: boolean, step: number): void {
        if (!element.classList.contains('pending')) return;
        if (entrance) {
            element.style.setProperty('--reveal-delay', `${Math.min(step, MAX_STEPS) * STEP_MS}ms`);
            element.classList.add('arrive');
        }
        element.classList.add('revealed');
        element.classList.remove('pending');
        this.ahead.unobserve(element);
    }
}
