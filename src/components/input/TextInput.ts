import { Container, Graphics, Rectangle, Text, Ticker, type FederatedPointerEvent } from 'pixi.js';
import { PressTracker, isInside, rootOf } from '../interaction';
import { theme } from '../theme';
import { charLength, filterText, type Charset } from './charset';
import type { KeyboardTarget, VirtualKeyboard } from './VirtualKeyboard';

export type TextInputState = 'normal' | 'hover' | 'focused' | 'disabled';

export interface TextInputOptions {
    /** Default 280. */
    width?: number;
    /** Default 48. */
    height?: number;
    value?: string;
    placeholder?: string;
    /** Allowed characters. Default 'all'. */
    charset?: Charset;
    /** Max number of characters. Shows a counter while focused. */
    maxLength?: number;
    /** On-screen keyboard to open on focus. Without it only a physical keyboard works. */
    keyboard?: VirtualKeyboard;
    disabled?: boolean;
    fontSize?: number;
    onChange?: (value: string, input: TextInput) => void;
    /** Enter pressed. The input blurs afterwards. */
    onSubmit?: (value: string, input: TextInput) => void;
    onFocus?: (input: TextInput) => void;
    onBlur?: (input: TextInput) => void;
}

const PAD_X = 14;

/**
 * Single-line text field drawn in Pixi. Typing comes from a {@link VirtualKeyboard}
 * (and from a physical keyboard on desktop). Characters outside `charset`
 * or beyond `maxLength` are rejected with a short red flash.
 */
export class TextInput extends Container implements KeyboardTarget {
    /** The input that currently has focus (only one at a time). */
    static focused: TextInput | null = null;

    onChange?: (value: string, input: TextInput) => void;
    onSubmit?: (value: string, input: TextInput) => void;
    onFocus?: (input: TextInput) => void;
    onBlur?: (input: TextInput) => void;

    readonly charset: Charset;
    readonly maxLength: number;
    keyboard: VirtualKeyboard | null;
    /** Tapping these doesn't take the focus away (e.g. a "send" button next to the field). */
    focusGroup: Container[] = [];

    private _value = '';
    private _disabled: boolean;
    private _focused = false;
    private _state: TextInputState = 'normal';
    private errorUntil = 0;

    private w: number;
    private h: number;
    private readonly bg = new Graphics();
    private readonly textClip = new Graphics();
    private readonly textBox = new Container();
    private readonly valueText: Text;
    private readonly placeholderText: Text;
    private readonly counter: Text;
    private readonly caret = new Graphics();
    private readonly tracker: PressTracker;
    private caretTime = 0;
    private root: Container | null = null;

    constructor(options: TextInputOptions = {}) {
        super({ label: 'TextInput' });
        this.w = options.width ?? 280;
        this.h = options.height ?? 48;
        this.charset = options.charset ?? 'all';
        this.maxLength = options.maxLength ?? Infinity;
        this.keyboard = options.keyboard ?? null;
        this._disabled = options.disabled ?? false;
        this.onChange = options.onChange;
        this.onSubmit = options.onSubmit;
        this.onFocus = options.onFocus;
        this.onBlur = options.onBlur;

        const fontSize = options.fontSize ?? 18;
        this.valueText = new Text({ text: '', style: { fontFamily: theme.font, fontSize, fill: theme.text } });
        this.placeholderText = new Text({
            text: options.placeholder ?? '',
            style: { fontFamily: theme.font, fontSize, fill: theme.muted },
        });
        this.counter = new Text({ text: '', style: { fontFamily: theme.mono, fontSize: 12, fill: theme.muted } });
        for (const t of [this.valueText, this.placeholderText]) t.anchor.set(0, 0.5);
        this.counter.anchor.set(1, 0.5);

        // Text is clipped to the inside of the box
        this.textBox.addChild(this.placeholderText, this.valueText, this.caret);
        this.textBox.mask = this.textClip;
        this.addChild(this.bg, this.textClip, this.textBox, this.counter);

        this.hitArea = new Rectangle(0, 0, this.w, this.h);
        this.cursor = 'text';
        this.tracker = new PressTracker(this, { onChange: () => this.refresh() });
        // Focus on press-down, like native inputs
        this.on('pointerdown', (e: FederatedPointerEvent) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            this.focus();
        });

        this.value = options.value ?? '';
        this.applyInteractivity();
        this.refresh(true);
    }

    // ---------------------------------------------------------------- public API

    /** Height for layout (ignores halos / shadows). */
    get layoutHeight(): number {
        return this.h;
    }

    get value(): string {
        return this._value;
    }

    /** Set from code. Filtered by charset / maxLength. No onChange. */
    set value(v: string) {
        const { kept } = filterText(v, this.charset);
        this._value = [...kept].slice(0, this.maxLength).join('');
        this.layoutText();
    }

    get focused(): boolean {
        return this._focused;
    }

    get disabled(): boolean {
        return this._disabled;
    }

    set disabled(v: boolean) {
        if (v === this._disabled) return;
        this._disabled = v;
        if (v) this.blur();
        this.applyInteractivity();
        this.refresh(true);
    }

    get state(): TextInputState {
        return this._state;
    }

    setSize(width: number, height = this.h): void {
        this.w = width;
        this.h = height;
        this.hitArea = new Rectangle(0, 0, width, height);
        this.draw();
        this.layoutText();
    }

    focus(): void {
        if (this._focused || this._disabled) return;
        TextInput.focused?.blur();
        TextInput.focused = this;
        this._focused = true;

        // Tap anywhere else (except the keyboard) → blur
        this.root = rootOf(this);
        this.root.on('pointerdown', this.handleOutside, this);
        window.addEventListener('keydown', this.handleKeyDown);
        Ticker.shared.add(this.blink, this);
        this.caretTime = 0;

        this.keyboard?.attach(this);
        this.refresh(true);
        this.onFocus?.(this);
    }

    blur(): void {
        if (!this._focused) return;
        this._focused = false;
        if (TextInput.focused === this) TextInput.focused = null;

        this.root?.off('pointerdown', this.handleOutside, this);
        this.root = null;
        window.removeEventListener('keydown', this.handleKeyDown);
        Ticker.shared.remove(this.blink, this);

        this.keyboard?.detach(this);
        this.refresh(true);
        this.onBlur?.(this);
    }

    // ---------------------------------------------------------------- KeyboardTarget

    insert(text: string): void {
        if (!this._focused) return;
        const { kept, rejected } = filterText(text, this.charset);
        const room = this.maxLength - charLength(this._value);
        const accepted = [...kept].slice(0, Math.max(0, room)).join('');
        const overflow = charLength(kept) - charLength(accepted);

        if (rejected > 0 || overflow > 0) this.flashError();
        if (!accepted) return;
        this._value += accepted;
        this.changed();
    }

    backspace(): void {
        if (!this._focused || !this._value) return;
        this._value = [...this._value].slice(0, -1).join('');
        this.changed();
    }

    submit(): void {
        if (!this._focused) return;
        this.onSubmit?.(this._value, this);
        this.blur();
    }

    override destroy(options?: Parameters<Container['destroy']>[0]): void {
        this.blur();
        this.tracker.destroy();
        super.destroy(options);
    }

    // ---------------------------------------------------------------- internals

    private changed(): void {
        this.caretTime = 0;
        this.layoutText();
        this.onChange?.(this._value, this);
    }

    private flashError(): void {
        this.errorUntil = performance.now() + 350;
        this.draw();
        setTimeout(() => !this.destroyed && this.draw(), 360);
    }

    private handleOutside(e: FederatedPointerEvent): void {
        const target = e.target as Container | null;
        if (isInside(target, this)) return;
        if (this.keyboard && isInside(target, this.keyboard)) return;
        if (this.focusGroup.some((c) => isInside(target, c))) return;
        this.blur();
    }

    private readonly handleKeyDown = (e: KeyboardEvent): void => {
        if (!this._focused || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key === 'Backspace') this.backspace();
        else if (e.key === 'Enter') this.submit();
        else if (e.key === 'Escape') this.blur();
        else if (e.key.length === 1 || charLength(e.key) === 1) this.insert(e.key);
        else return;
        e.preventDefault();
    };

    private blink(ticker: Ticker): void {
        this.caretTime += ticker.deltaMS;
        this.caret.visible = Math.floor(this.caretTime / 530) % 2 === 0;
    }

    private applyInteractivity(): void {
        this.eventMode = this._disabled ? 'none' : 'static';
        if (this._disabled) this.tracker?.reset();
    }

    private refresh(force = false): void {
        let s: TextInputState;
        if (this._disabled) s = 'disabled';
        else if (this._focused) s = 'focused';
        else s = this.tracker.state(false) === 'hover' ? 'hover' : 'normal';
        if (!force && s === this._state) return;
        this._state = s;
        this.draw();
        this.layoutText();
    }

    private draw(): void {
        const s = this._state;
        const error = performance.now() < this.errorUntil;
        const border = error
            ? theme.error
            : s === 'focused'
              ? theme.accent
              : s === 'hover'
                ? theme.borderHover
                : s === 'disabled'
                  ? theme.disabledFill
                  : theme.border;

        this.bg
            .clear()
            .roundRect(0, 0, this.w, this.h, 10)
            .fill(s === 'disabled' ? 0x141b23 : theme.panel)
            .stroke({ width: s === 'focused' || error ? 2 : 1.5, color: border, alignment: 1 });

        this.valueText.style.fill = s === 'disabled' ? theme.disabledText : theme.text;
        this.alpha = s === 'disabled' ? 0.8 : 1;
    }

    private layoutText(): void {
        const showCounter = this._focused && Number.isFinite(this.maxLength);
        this.counter.visible = showCounter;
        if (showCounter) {
            this.counter.text = `${charLength(this._value)}/${this.maxLength}`;
            this.counter.position.set(this.w - PAD_X + 2, this.h / 2);
        }
        const rightPad = showCounter ? this.counter.width + PAD_X + 6 : PAD_X;
        const innerW = this.w - PAD_X - rightPad;

        this.textClip.clear().rect(PAD_X - 2, 2, innerW + 4, this.h - 4).fill(0xffffff);

        this.valueText.text = this._value;
        this.placeholderText.visible = this._value.length === 0;
        this.placeholderText.position.set(PAD_X, this.h / 2);

        // Keep the end (where the caret is) visible when the text is longer than the box
        const textW = this.valueText.width;
        const x = textW + 2 > innerW ? PAD_X + innerW - textW - 2 : PAD_X;
        this.valueText.position.set(x, this.h / 2);

        const fontSize = Number(this.valueText.style.fontSize);
        const caretX = this._value ? x + textW + 1 : PAD_X;
        this.caret.clear().rect(caretX, this.h / 2 - fontSize * 0.62, 2, fontSize * 1.24).fill(theme.accent);
        this.caret.visible = this._focused;
    }
}
