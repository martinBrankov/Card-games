/**
 * Knows when the lobby scrolls: `is-scrolling` on `<html>` from the first scroll event of the page or
 * of the pager until `IDLE_MS` after the last one, and listeners are told. Meanwhile the endless
 * decorations hold still (styles.css) and the gold dust stops drawing (`Backdrop`), so a phone spends
 * its frames on the scroll itself. A class on `<html>` costs one style pass at the start and the end of
 * a scroll, not one per frame.
 */

/** Ms without a scroll event after which the scroll counts as over. */
const IDLE_MS = 180;

const listeners = new Set<(scrolling: boolean) => void>();
let scrolling = false;
let timer = 0;

/** Calls `listener(true)` when a scroll starts and `listener(false)` when it is over. */
export function onScrolling(listener: (scrolling: boolean) => void): void {
    listeners.add(listener);
}

/** Watches the scroll events of `target` (the window, the pager). */
export function watchScrolling(target: EventTarget): void {
    target.addEventListener(
        'scroll',
        () => {
            if (!scrolling) set(true);
            clearTimeout(timer);
            timer = window.setTimeout(() => set(false), IDLE_MS);
        },
        { passive: true },
    );
}

function set(value: boolean): void {
    scrolling = value;
    document.documentElement.classList.toggle('is-scrolling', value);
    for (const listener of listeners) listener(value);
}
