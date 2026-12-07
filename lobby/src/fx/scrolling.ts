/**
 * Knows when the lobby scrolls: from the first scroll event of the page or of the pager until
 * `IDLE_MS` after the last one; listeners are told when it starts and ends. The gold dust stops
 * drawing meanwhile (`Backdrop`). Nothing on the page changes: a class on `<html>` (to pause the CSS
 * decorations) made the browser restyle the whole lobby right when a finger starts and stops a
 * scroll – a visible stutter on a phone. The CSS decorations animate only transform / opacity, so the
 * GPU runs them during a scroll at no cost.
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
    for (const listener of listeners) listener(value);
}
