import type { Container } from 'pixi.js';

/** Something that can hold the keyboard focus (e.g. a TextInput). */
export interface Focusable {
    blur(): void;
}

const keepers = new WeakSet<Container>();

/**
 * Mark a container so that tapping it does NOT take the focus away from the focused input
 * (on-screen keyboard, "send" button next to a chat field…).
 */
export function keepsFocus(container: Container): void {
    keepers.add(container);
}

/** True if `node` or one of its parents was marked with keepsFocus(). */
export function isFocusKeeper(node: Container | null | undefined): boolean {
    for (let n = node; n; n = n.parent) if (keepers.has(n)) return true;
    return false;
}

/** Only one input has the focus at a time. */
export const focusManager = {
    current: null as Focusable | null,

    /** `f` takes the focus; the previous holder is blurred. */
    take(f: Focusable): void {
        if (this.current && this.current !== f) this.current.blur();
        this.current = f;
    },

    /** `f` gives the focus up (if it has it). */
    release(f: Focusable): void {
        if (this.current === f) this.current = null;
    },

    /** Blur whatever has the focus. */
    blurAll(): void {
        this.current?.blur();
        this.current = null;
    },
};
