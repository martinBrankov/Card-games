import type { Container, FederatedPointerEvent } from 'pixi.js';
import type { ControlState } from './theme';

export interface PressTrackerOptions {
    /** Something changed that affects the visible state. */
    onChange: () => void;
    /** Pointer released. `inside` = released over the target (a real "click"). */
    onRelease?: (inside: boolean, e: FederatedPointerEvent) => void;
    onDown?: (e: FederatedPointerEvent) => void;
}

/**
 * Tracks hover / press on a container with native-button semantics:
 * hover only for mouse, sliding off while pressed cancels the pressed look,
 * release outside is not a click.
 */
export class PressTracker {
    isOver = false;
    isDown = false;
    private overIsMouse = false;

    constructor(
        private readonly target: Container,
        private readonly opts: PressTrackerOptions,
    ) {
        target.on('pointerover', this.over, this);
        target.on('pointerout', this.out, this);
        target.on('pointerdown', this.down, this);
        target.on('pointerup', this.up, this);
        target.on('pointerupoutside', this.upOutside, this);
    }

    state(disabled: boolean): ControlState {
        if (disabled) return 'disabled';
        if (this.isDown && this.isOver) return 'pressed';
        if (this.isOver && this.overIsMouse && !this.isDown) return 'hover';
        return 'normal';
    }

    reset(): void {
        this.isDown = false;
        this.isOver = false;
        this.opts.onChange();
    }

    destroy(): void {
        this.target.off('pointerover', this.over, this);
        this.target.off('pointerout', this.out, this);
        this.target.off('pointerdown', this.down, this);
        this.target.off('pointerup', this.up, this);
        this.target.off('pointerupoutside', this.upOutside, this);
    }

    private over(e: FederatedPointerEvent): void {
        this.isOver = true;
        this.overIsMouse = e.pointerType === 'mouse';
        this.opts.onChange();
    }

    private out(): void {
        this.isOver = false;
        this.opts.onChange();
    }

    private down(e: FederatedPointerEvent): void {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        this.isDown = true;
        this.isOver = true;
        this.opts.onDown?.(e);
        this.opts.onChange();
    }

    private up(e: FederatedPointerEvent): void {
        const was = this.isDown;
        this.isDown = false;
        this.opts.onChange();
        if (was) this.opts.onRelease?.(true, e);
    }

    private upOutside(e: FederatedPointerEvent): void {
        const was = this.isDown;
        this.isDown = false;
        this.isOver = false;
        this.opts.onChange();
        if (was) this.opts.onRelease?.(false, e);
    }
}

/** Topmost ancestor (normally `app.stage`). */
export function rootOf(node: Container): Container {
    let n = node;
    while (n.parent) n = n.parent;
    return n;
}

/** True if `node` is `ancestor` or inside it. */
export function isInside(node: Container | null | undefined, ancestor: Container): boolean {
    for (let n = node; n; n = n.parent) if (n === ancestor) return true;
    return false;
}
