import { h } from './dom';

/** How long Google has to show its own bar before ours comes. */
const WAIT = 8000;
/** Google's bar slides in after its attributes change. */
const SETTLE = 1000;

export interface HouseAnchorOptions {
    /** Loads Google's script (false = it did not come); null = Google is off, ours comes at once. */
    google: (() => Promise<boolean>) | null;
    banner: () => HTMLElement;
}

/**
 * Our own bar at the bottom of the screen, for a visitor to whom Google shows none.
 * Google's bar always wins: ours is never put over it, and goes away for the visit when Google's comes later.
 * Closing it holds until the page is opened again; nothing is stored.
 */
export class HouseAnchor {
    private bar?: HTMLElement;
    private started = false;
    private over = false;
    private allowed = false;

    constructor(private readonly options: HouseAnchorOptions) {}

    /** The tab changed; `allowed` = it may have ads (the children's games may not). */
    tab(allowed: boolean): void {
        this.allowed = allowed;
        if (allowed && !this.started) {
            this.started = true;
            void this.start();
        }
        this.update();
    }

    private async start(): Promise<void> {
        const { google, banner } = this.options;
        if (google) {
            this.watchGoogle();
            if (await google()) await new Promise(resolve => setTimeout(resolve, WAIT));
        }
        if (this.over) return;
        const close = h('button', { class: 'house-anchor-close', type: 'button', 'aria-label': 'Затвори рекламата' }, '×');
        close.onclick = () => this.end();
        this.bar = h('aside', { class: 'house-anchor', 'aria-label': 'Реклама' }, h('div', { class: 'house-anchor-box' }, banner(), close));
        document.body.append(this.bar);
        this.update();
    }

    /** Google documents no mark for its bar, so it is known by what it is: a visible unit of Google's outside our places. */
    private watchGoogle(): void {
        const seen = new WeakSet<Element>();
        const check = (unit: Element) => {
            const { height, top, bottom } = unit.getBoundingClientRect();
            if (height > 0 && bottom > 0 && top < innerHeight && getComputedStyle(unit).visibility !== 'hidden') this.end();
        };
        const find = () => {
            for (const unit of document.querySelectorAll('body > ins.adsbygoogle')) {
                if (seen.has(unit)) continue;
                seen.add(unit);
                const later = () => { check(unit); setTimeout(check, SETTLE, unit); };
                new MutationObserver(later).observe(unit, { attributes: true });
                later();
            }
        };
        new MutationObserver(find).observe(document.body, { childList: true });
        find();
    }

    private end(): void {
        this.over = true;
        this.bar?.remove();
        this.update();
    }

    private update(): void {
        const shown = !!this.bar && !this.over && this.allowed;
        if (this.bar) this.bar.hidden = !shown;
        document.body.classList.toggle('with-house-anchor', shown);
    }
}
