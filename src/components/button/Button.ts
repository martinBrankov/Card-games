import { Container, Graphics, Rectangle, type FederatedPointerEvent } from 'pixi.js';
import { BUTTON_SKINS, type ButtonSkin, type ButtonState, type ButtonStateStyle, type ButtonVariant } from './skins';

export interface ButtonOptions {
    /** Default 56. */
    width?: number;
    /** Default 56. */
    height?: number;
    /** Color preset. Default "primary". Ignored if `skin` is given. */
    variant?: ButtonVariant;
    /** Full custom look. */
    skin?: ButtonSkin;
    /** Active = lit / selected / "on". Inactive = dimmed but clickable. Default true. */
    active?: boolean;
    disabled?: boolean;
    /** Each press flips `active` (on/off switch). Default false. */
    toggle?: boolean;
    /** Anything to show inside (icon...). Draw it in WHITE – it gets tinted per state. Centered. */
    content?: Container;
    onPress?: (button: Button) => void;
    onToggle?: (active: boolean, button: Button) => void;
}

/**
 * Button without text. Base class for {@link TextButton}.
 *
 * States: normal · hover (mouse only) · pressed · disabled, each in an active and an inactive look.
 *
 * Touch behaviour is like a native button: press shows on touch, sliding the finger off
 * cancels the pressed look, sliding back restores it, the press fires only on release inside.
 */
export class Button extends Container {
    /** Called for every button press in the app (e.g. to play a click sound). */
    static onAnyPress?: (button: Button) => void;

    onPress?: (button: Button) => void;
    onToggle?: (active: boolean, button: Button) => void;
    /** Called whenever the visible state changes. */
    onStateChange?: (state: ButtonState, active: boolean, button: Button) => void;

    /** Put icons / labels in here. Origin is the button's center. */
    readonly content = new Container({ label: 'content' });
    /** Each press flips `active`. */
    toggle: boolean;

    protected readonly bg = new Graphics();
    protected skin: ButtonSkin;
    protected w: number;
    protected h: number;

    private _active: boolean;
    private _disabled: boolean;
    private _forcedState: ButtonState | null = null;
    private _state: ButtonState = 'normal';

    // input tracking
    private isDown = false;
    private isOver = false;
    private overIsMouse = false;

    constructor(options: ButtonOptions = {}) {
        super({ label: 'Button' });
        this.w = options.width ?? 56;
        this.h = options.height ?? 56;
        this.skin = options.skin ?? BUTTON_SKINS[options.variant ?? 'primary'];
        this._active = options.active ?? true;
        this._disabled = options.disabled ?? false;
        this.toggle = options.toggle ?? false;
        this.onPress = options.onPress;
        this.onToggle = options.onToggle;

        if (options.content) this.content.addChild(options.content);
        this.addChild(this.bg, this.content);

        this.cursor = 'pointer';
        this.on('pointerover', this.handleOver, this);
        this.on('pointerout', this.handleOut, this);
        this.on('pointerdown', this.handleDown, this);
        this.on('pointerup', this.handleUp, this);
        this.on('pointerupoutside', this.handleUpOutside, this);

        this.updateHitArea();
        this.updateInteractivity();
        this.refresh(true);
    }

    // ------------------------------------------------------------------ public API

    /** Current visible state. */
    get state(): ButtonState {
        return this._state;
    }

    get active(): boolean {
        return this._active;
    }

    set active(value: boolean) {
        if (value === this._active) return;
        this._active = value;
        this.refresh(true);
    }

    get disabled(): boolean {
        return this._disabled;
    }

    set disabled(value: boolean) {
        if (value === this._disabled) return;
        this._disabled = value;
        this.isDown = false;
        this.updateInteractivity();
        this.refresh();
    }

    /**
     * Show a state regardless of input (for previews / showcase). `null` = normal behaviour.
     * Hover can't be produced on touch screens, so this is how you check it on a phone.
     */
    get forcedState(): ButtonState | null {
        return this._forcedState;
    }

    set forcedState(value: ButtonState | null) {
        this._forcedState = value;
        this.refresh();
    }

    get buttonWidth(): number {
        return this.w;
    }

    get buttonHeight(): number {
        return this.h;
    }

    setSize(width: number, height = this.h): void {
        this.w = width;
        this.h = height;
        this.updateHitArea();
        this.refresh(true);
    }

    setSkin(skin: ButtonSkin | ButtonVariant): void {
        this.skin = typeof skin === 'string' ? BUTTON_SKINS[skin] : skin;
        this.refresh(true);
    }

    /** Trigger a press from code (same as a tap). Does nothing when disabled. */
    press(): void {
        if (this._disabled) return;
        Button.onAnyPress?.(this);
        if (this.toggle) {
            this.active = !this._active;
            this.onToggle?.(this._active, this);
        }
        this.onPress?.(this);
    }

    // ------------------------------------------------------------------ input

    private handleOver(e: FederatedPointerEvent): void {
        this.isOver = true;
        this.overIsMouse = e.pointerType === 'mouse';
        this.refresh();
    }

    private handleOut(): void {
        this.isOver = false;
        this.refresh();
    }

    private handleDown(e: FederatedPointerEvent): void {
        if (e.button !== 0 && e.pointerType === 'mouse') return; // left mouse button only
        this.isDown = true;
        this.isOver = true;
        this.refresh();
    }

    private handleUp(): void {
        const wasDown = this.isDown;
        this.isDown = false;
        this.refresh();
        if (wasDown) this.press();
    }

    private handleUpOutside(): void {
        this.isDown = false;
        this.isOver = false;
        this.refresh();
    }

    // ------------------------------------------------------------------ drawing

    /** Which state the input currently means. */
    private computeState(): ButtonState {
        if (this._forcedState) return this._forcedState;
        if (this._disabled) return 'disabled';
        if (this.isDown && this.isOver) return 'pressed';
        if (this.isOver && this.overIsMouse && !this.isDown) return 'hover';
        return 'normal';
    }

    /** Redraw if the state changed (or always with `force`). */
    protected refresh(force = false): void {
        const next = this.computeState();
        if (!force && next === this._state) return;
        this._state = next;
        this.draw(this.currentStyle());
        this.onStateChange?.(next, this._active, this);
    }

    protected currentStyle(): ButtonStateStyle {
        return (this._active ? this.skin.active : this.skin.inactive)[this._state];
    }

    /** Draw the background and place the content. Subclasses can extend this. */
    protected draw(style: ButtonStateStyle): void {
        const { w, h } = this;
        const r = Math.min(this.skin.radius, h / 2);
        const dy = style.offsetY ?? 0;

        this.bg.clear();
        if (style.shadow) {
            this.bg.roundRect(0, 4, w, h, r).fill({ color: 0x000000, alpha: 0.35 });
        }
        this.bg.roundRect(0, dy, w, h, r).fill({ color: style.fill, alpha: style.fillAlpha ?? 1 });
        if (style.border !== undefined && style.borderWidth) {
            this.bg.roundRect(0, dy, w, h, r).stroke({ width: style.borderWidth, color: style.border, alignment: 1 });
        }

        this.content.position.set(w / 2, h / 2 + dy);
        this.content.tint = style.content;
        this.alpha = style.alpha ?? 1;
    }

    private updateHitArea(): void {
        // Fixed hit area, so the pressed offset / shadow don't change what can be tapped
        this.hitArea = new Rectangle(0, 0, this.w, this.h);
    }

    private updateInteractivity(): void {
        this.eventMode = this._disabled ? 'none' : 'static';
        this.cursor = this._disabled ? 'default' : 'pointer';
        if (this._disabled) {
            this.isDown = false;
            this.isOver = false;
        }
    }
}
