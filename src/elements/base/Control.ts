import type { FederatedPointerEvent } from 'pixi.js';
import { Element, type Settings } from './Element';
import type { ElementContext } from './context';
import { PressTracker } from './PressTracker';
import type { SignalMap } from './SignalBus';
import type { ControlState } from './theme';

/** Commands every interactive element understands. */
export interface ControlCommands {
    setDisabled: boolean;
}

/** Output every interactive element sends. */
export interface ControlOutput {
    /** normal / hover / pressed / disabled changed. */
    stateChange: ControlState;
}

/** Config every interactive element has. */
export interface ControlConfig {
    /** Start disabled. */
    disabled: boolean;
}

/**
 * Base for elements you can tap: tracks hover / pressed / disabled with native-button
 * behaviour (hover only with a mouse, sliding off cancels, release outside isn't a tap).
 *
 * Subclasses read `this.state` in `render()`, and override `onTap()` / `onPressStart()`.
 */
export abstract class Control<
    C extends ControlConfig,
    Cmd extends ControlCommands & SignalMap,
    Out extends ControlOutput & SignalMap,
> extends Element<C, Cmd, Out> {
    /** Current interaction state. */
    protected state: ControlState = 'normal';
    protected disabled: boolean;
    protected readonly pointer: PressTracker;

    protected constructor(kind: string, defaults: C, settings: Settings<C> | undefined, context: ElementContext | undefined) {
        super(kind, defaults, settings, context);
        this.disabled = this.config.disabled;
        this.pointer = new PressTracker(this, {
            onChange: () => this.refreshState(),
            onDown: (e) => this.onPressStart(e),
            onRelease: (inside, e) => {
                if (inside && !this.disabled) this.onTap(e);
                this.onPressEnd(inside, e);
            },
        });
        this.onCommand('setDisabled', (v) => this.setDisabled(Boolean(v)));
    }

    get isDisabled(): boolean {
        return this.disabled;
    }

    get currentState(): ControlState {
        return this.state;
    }

    override destroy(options?: Parameters<Element<C, Cmd, Out>['destroy']>[0]): void {
        this.pointer.destroy();
        super.destroy(options);
    }

    // ---------------------------------------------------------------- for subclasses

    /** Call at the end of the subclass constructor: enables input and draws the first frame. */
    protected ready(): void {
        this.applyInteractivity();
        this.refreshState(true);
    }

    /** A tap (press + release inside). */
    protected onTap(_e: FederatedPointerEvent): void {}

    /** Finger / mouse went down. */
    protected onPressStart(_e: FederatedPointerEvent): void {}

    /** Finger / mouse went up (inside or not). */
    protected onPressEnd(_inside: boolean, _e: FederatedPointerEvent): void {}

    /** Which state to show. Override to add rules (e.g. "dragging" counts as pressed). */
    protected computeState(): ControlState {
        return this.pointer.state(this.disabled);
    }

    protected setDisabled(disabled: boolean): void {
        if (disabled === this.disabled) return;
        this.disabled = disabled;
        this.applyInteractivity();
        this.refreshState(true);
    }

    /** Enable / disable pointer events according to `disabled`. Call once the hit area is set. */
    protected applyInteractivity(): void {
        this.eventMode = this.disabled ? 'none' : 'static';
        this.cursor = this.disabled ? 'default' : this.cursorStyle();
        if (this.disabled) this.pointer.reset();
    }

    protected cursorStyle(): string {
        return 'pointer';
    }

    /** Recompute the state; redraw + notify if it changed (or always with `force`). */
    protected refreshState(force = false): void {
        const next = this.computeState();
        if (!force && next === this.state) return;
        const changed = next !== this.state;
        this.state = next;
        this.render();
        if (changed) (this.output as unknown as { emit(t: string, p: ControlState): void }).emit('stateChange', next);
    }
}
