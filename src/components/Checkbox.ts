import { Container, Graphics, Rectangle, Text } from 'pixi.js';
import { PressTracker } from './interaction';
import { theme, type ControlState } from './theme';

export interface CheckboxOptions {
    label?: string;
    checked?: boolean;
    disabled?: boolean;
    onChange?: (checked: boolean, checkbox: Checkbox) => void;
}

const BOX = 24;
const GAP = 12;

/** Checkbox with optional label. Tap the box or the label. */
export class Checkbox extends Container {
    onChange?: (checked: boolean, checkbox: Checkbox) => void;

    private _checked: boolean;
    private _disabled: boolean;
    private _state: ControlState = 'normal';
    private readonly box = new Graphics();
    private readonly text: Text | null;
    private readonly tracker: PressTracker;
    readonly rowWidth: number;
    readonly rowHeight = theme.touch;

    constructor(options: CheckboxOptions = {}) {
        super({ label: `Checkbox${options.label ? ':' + options.label : ''}` });
        this._checked = options.checked ?? false;
        this._disabled = options.disabled ?? false;
        this.onChange = options.onChange;

        this.text = options.label
            ? new Text({ text: options.label, style: { fontFamily: theme.font, fontSize: 17, fill: theme.text } })
            : null;
        this.addChild(this.box);
        if (this.text) {
            this.text.anchor.set(0, 0.5);
            this.text.position.set(BOX + GAP, this.rowHeight / 2);
            this.addChild(this.text);
        }
        this.rowWidth = Math.ceil(BOX + (this.text ? GAP + this.text.width : 0));
        this.hitArea = new Rectangle(-6, 0, this.rowWidth + 12, this.rowHeight);

        this.tracker = new PressTracker(this, {
            onChange: () => this.refresh(),
            onRelease: (inside) => inside && this.toggle(),
        });
        this.applyInteractivity();
        this.refresh(true);
    }

    get checked(): boolean {
        return this._checked;
    }

    /** Set from code (no onChange). */
    set checked(v: boolean) {
        this._checked = v;
        this.refresh(true);
    }

    get disabled(): boolean {
        return this._disabled;
    }

    set disabled(v: boolean) {
        this._disabled = v;
        this.applyInteractivity();
        this.refresh(true);
    }

    get state(): ControlState {
        return this._state;
    }

    toggle(): void {
        if (this._disabled) return;
        this._checked = !this._checked;
        this.refresh(true);
        this.onChange?.(this._checked, this);
    }

    override destroy(options?: Parameters<Container['destroy']>[0]): void {
        this.tracker.destroy();
        super.destroy(options);
    }

    private applyInteractivity(): void {
        this.eventMode = this._disabled ? 'none' : 'static';
        this.cursor = this._disabled ? 'default' : 'pointer';
        if (this._disabled) this.tracker?.reset();
    }

    private refresh(force = false): void {
        const s = this.tracker.state(this._disabled);
        if (!force && s === this._state) return;
        this._state = s;
        this.draw();
    }

    private draw(): void {
        const s = this._state;
        const disabled = s === 'disabled';
        const y = (this.rowHeight - BOX) / 2;
        const g = this.box.clear();

        if (s === 'hover' || s === 'pressed') {
            g.roundRect(-6, y - 6, BOX + 12, BOX + 12, 10).fill({ color: theme.accent, alpha: s === 'pressed' ? 0.25 : 0.14 });
        }
        if (this._checked) {
            g.roundRect(0, y, BOX, BOX, 6).fill(disabled ? theme.disabledText : s === 'pressed' ? theme.accentPressed : theme.accent);
            g.moveTo(6, y + 12.5)
                .lineTo(10.5, y + 17)
                .lineTo(18.5, y + 7.5)
                .stroke({ width: 3, color: disabled ? theme.disabledFill : theme.onAccent, cap: 'round', join: 'round' });
        } else {
            const border = disabled ? theme.disabledText : s === 'normal' ? theme.muted : theme.accent;
            g.roundRect(0, y, BOX, BOX, 6).fill(theme.panel).stroke({ width: 2.5, color: border, alignment: 1 });
        }

        if (this.text) this.text.style.fill = disabled ? theme.disabledText : theme.text;
        this.alpha = disabled ? theme.disabledAlpha + 0.25 : 1;
    }
}
