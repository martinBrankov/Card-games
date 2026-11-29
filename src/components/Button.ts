import { Container, Graphics, Text, type FederatedPointerEvent } from 'pixi.js';

export type ButtonVariant = 'primary' | 'secondary' | 'danger';

export interface ButtonOptions {
    label: string;
    width?: number;
    height?: number;
    variant?: ButtonVariant;
    disabled?: boolean;
    onPress?: () => void;
}

const COLORS: Record<ButtonVariant, { fill: number; pressed: number; text: number }> = {
    primary: { fill: 0xf5b642, pressed: 0xd99a24, text: 0x1a1200 },
    secondary: { fill: 0x2a3b4e, pressed: 0x1f2c3a, text: 0xe6edf3 },
    danger: { fill: 0xda3633, pressed: 0xb62324, text: 0xffffff },
};

/**
 * Touch-friendly button. Fires `onPress` on pointer-up inside the button
 * (dragging the finger out cancels, like native buttons).
 */
export class Button extends Container {
    onPress?: () => void;

    private readonly bg = new Graphics();
    private readonly text: Text;
    private readonly w: number;
    private readonly h: number;
    private variant: ButtonVariant;
    private _disabled = false;
    private pressed = false;

    constructor(options: ButtonOptions) {
        super({ label: `Button:${options.label}` });
        this.w = options.width ?? 180;
        this.h = options.height ?? 56;
        this.variant = options.variant ?? 'primary';
        this.onPress = options.onPress;

        this.text = new Text({
            text: options.label,
            style: { fontFamily: 'system-ui, sans-serif', fontSize: 20, fontWeight: '600', fill: 0xffffff },
        });
        this.text.anchor.set(0.5);
        this.text.position.set(this.w / 2, this.h / 2);
        this.addChild(this.bg, this.text);

        this.eventMode = 'static';
        this.cursor = 'pointer';
        this.on('pointerdown', this.handleDown, this);
        this.on('pointerup', this.handleUp, this);
        this.on('pointerupoutside', this.handleCancel, this);
        this.on('pointerleave', this.handleCancel, this);

        this.disabled = options.disabled ?? false;
    }

    /** Text shown on the button. (`label` is Pixi's debug name, so this is `caption`.) */
    get caption(): string {
        return this.text.text;
    }

    set caption(value: string) {
        this.text.text = value;
    }

    get disabled(): boolean {
        return this._disabled;
    }

    set disabled(value: boolean) {
        this._disabled = value;
        this.eventMode = value ? 'none' : 'static';
        this.pressed = false;
        this.redraw();
    }

    setVariant(variant: ButtonVariant): void {
        this.variant = variant;
        this.redraw();
    }

    private handleDown(e: FederatedPointerEvent): void {
        e.stopPropagation();
        this.pressed = true;
        this.redraw();
    }

    private handleUp(): void {
        if (!this.pressed) return;
        this.pressed = false;
        this.redraw();
        this.onPress?.();
    }

    private handleCancel(): void {
        if (!this.pressed) return;
        this.pressed = false;
        this.redraw();
    }

    private redraw(): void {
        const c = COLORS[this.variant];
        const offset = this.pressed ? 2 : 0;

        this.bg.clear();
        // shadow
        if (!this.pressed) this.bg.roundRect(0, 4, this.w, this.h, 12).fill({ color: 0x000000, alpha: 0.35 });
        this.bg.roundRect(0, offset, this.w, this.h, 12).fill(this.pressed ? c.pressed : c.fill);

        this.text.style.fill = c.text;
        this.text.y = this.h / 2 + offset;
        this.alpha = this._disabled ? 0.45 : 1;
    }
}
