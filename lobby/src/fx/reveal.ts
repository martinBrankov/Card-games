/**
 * Entrances and „only animate what is seen“, with one IntersectionObserver:
 *   - an element first coming into view gets `revealed` (CSS plays its entrance); elements that come
 *     in together get growing delays (`--reveal-delay`), top-left first, so the banners arrive in a wave;
 *   - `in-view` is on while it is on screen: the endless effects (slow zoom, shine, golden border)
 *     run only then (`animation-play-state`), which keeps phones cool.
 */
import { reducedMotion } from './motion';

const STEP_MS = 70;
const MAX_STEPS = 8;

export class Reveal {
    private readonly observer: IntersectionObserver;

    constructor() {
        this.observer = new IntersectionObserver((entries) => this.update(entries), { threshold: [0, 0.12] });
    }

    /** Watches an element (it starts hidden: class `pending`). */
    watch(element: HTMLElement): void {
        if (reducedMotion()) {
            element.classList.add('revealed', 'in-view');
            return;
        }
        element.classList.add('pending');
        this.observer.observe(element);
    }

    private update(entries: IntersectionObserverEntry[]): void {
        const arriving = entries
            .filter((e) => e.isIntersecting && e.intersectionRatio >= 0.12 && !e.target.classList.contains('revealed'))
            .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left);
        arriving.forEach((entry, i) => {
            const el = entry.target as HTMLElement;
            el.style.setProperty('--reveal-delay', `${Math.min(i, MAX_STEPS) * STEP_MS}ms`);
            el.classList.add('revealed');
            el.classList.remove('pending');
        });
        for (const entry of entries) entry.target.classList.toggle('in-view', entry.isIntersecting);
    }
}
