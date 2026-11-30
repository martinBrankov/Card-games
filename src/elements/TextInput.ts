import { Container, Graphics, Rectangle, Text, Ticker, type FederatedPointerEvent } from 'pixi.js';
import { Control, type ControlCommands, type ControlConfig, type ControlOutput } from './base/Control';
import type { Settings } from './base/Element';
import type { ElementContext } from './base/context';
import { mergeConfig, type DeepPartial } from './base/config';
import { SkinView, type StateLook } from './base/skin';
import { charLength, filterText, type Charset } from './base/charset';
import { focusManager, isFocusKeeper, type Focusable } from './base/focus';
import { isInside, rootOf } from './base/PressTracker';
import type { Theme } from './base/theme';

export type TextInputLook = 'normal' | 'hover' | 'focused' | 'disabled' | 'error';

export interface TextInputConfig extends ControlConfig {
    texts: { placeholder: string };
    value: string;
    width: number;
    height: number;
    fontSize: number;
    /** Allowed characters: 'all' | 'letters' | 'digits' | RegExp. */
    charset: Charset;
    /** 0 = unlimited. Shows a counter while focused. */
    maxLength: number;
    /** Assets per look. Anything missing comes from the theme. */
    assets: DeepPartial<Record<TextInputLook, StateLook>>;
}

export interface TextInputCommands extends ControlCommands {
    setValue: string;
    setPlaceholder: string;
    focus: void;
    blur: void;
    /** Type text (from an on-screen keyboard). Filtered by charset / maxLength. */
    insert: string;
    backspace: void;
    /** Enter. */
    submit: void;
}

export interface TextInputOutput extends ControlOutput {
    change: string;
    submit: string;
    /** Got the focus – tells a keyboard which keys to offer. */
    focus: { charset: Charset };
    blur: void;
    /** Characters were refused (not allowed / too long). */
    rejected: string;
}

const DEFAULTS: TextInputConfig = {
    disabled: false,
    texts: { placeholder: '' },
    value: '',
    width: 280,
    height: 48,
    fontSize: 18,
    charset: 'all',
    maxLength: 0,
    assets: {},
};

const PAD_X = 14;
const BLINK_MS = 530;
const ERROR_MS = 350;

function themeLooks(theme: Theme): Record<TextInputLook, StateLook> {
    const box = (border: number, width = 1.5, fill = theme.panel) => ({ fill, border, borderWidth: width, radius: 10 });
    return {
        normal: { background: box(theme.border), content: theme.text },
        hover: { background: box(theme.borderHover), content: theme.text },
        focused: { background: box(theme.accent, 2), content: theme.text },
        disabled: { background: box(theme.disabledFill, 1.5, 0x141b23), content: theme.disabledText, alpha: 0.8 },
        error: { background: box(theme.error, 2), content: theme.text },
    };
}

/**
 * Single-line text field. It doesn't open any keyboard itself: on focus it sends
 * `focus { charset }`, and typing arrives as `insert` / `backspace` / `submit` commands
 * (from an on-screen keyboard), or from a physical keyboard on desktop.
 */
export class TextInput extends Control<TextInputConfig, TextInputCommands, TextInputOutput> implements Focusable {
    private value: string;
    private focused = false;
    private errorUntil = 0;
    private caretTime = 0;
    private outsideRoot: Container | null = null;

    private readonly skin: SkinView;
    private readonly clip = new Graphics();
    private readonly textBox = new Container();
    private readonly valueText = new Text({ text: '' });
    private readonly placeholderText = new Text({ text: '' });
    private readonly counter = new Text({ text: '' });
    private readonly caret = new Graphics();

    constructor(settings?: Settings<TextInputConfig>, context?: ElementContext) {
        super('TextInput', DEFAULTS, settings, context);
        this.value = '';
        this.skin = new SkinView(this.context.assets);
        this.valueText.anchor.set(0, 0.5);
        this.placeholderText.anchor.set(0, 0.5);
        this.counter.anchor.set(1, 0.5);
        this.textBox.addChild(this.placeholderText, this.valueText, this.caret);
        this.textBox.mask = this.clip;
        this.addChild(this.skin, this.clip, this.textBox, this.counter);

        this.registerCommands();
        this.applyStyles();
        this.setValue(this.config.value, false);
        this.ready();
    }

    get text(): string {
        return this.value;
    }

    get isFocused(): boolean {
        return this.focused;
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.height;
    }

    // ---------------------------------------------------------------- focus

    focus(): void {
        if (this.focused || this.disabled) return;
        focusManager.take(this);
        this.focused = true;
        this.listenOutside(true);
        this.listenKeyboard(true);
        this.caretTime = 0;
        this.refreshState(true);
        this.notify('focus', { charset: this.config.charset });
    }

    blur(): void {
        if (!this.focused) return;
        this.focused = false;
        focusManager.release(this);
        this.listenOutside(false);
        this.listenKeyboard(false);
        this.refreshState(true);
        this.notify('blur');
    }

    override destroy(options?: Parameters<Container['destroy']>[0]): void {
        this.blur();
        super.destroy(options);
    }

    // ---------------------------------------------------------------- typing

    private insert(text: string): void {
        if (!this.focused) return;
        const { kept, rejected } = filterText(text, this.config.charset);
        const room = this.config.maxLength > 0 ? this.config.maxLength - charLength(this.value) : Infinity;
        const accepted = [...kept].slice(0, Math.max(0, room)).join('');
        if (rejected > 0 || charLength(accepted) < charLength(kept)) this.flashError(text);
        if (accepted) this.setValue(this.value + accepted, true);
    }

    private backspace(): void {
        if (!this.focused || !this.value) return;
        this.setValue([...this.value].slice(0, -1).join(''), true);
    }

    private submit(): void {
        if (!this.focused) return;
        this.notify('submit', this.value);
        this.blur();
    }

    /** Set the text (filtered). `user` = typed → sends `change`. */
    private setValue(raw: string, user: boolean): void {
        const { kept } = filterText(raw, this.config.charset);
        const limited = this.config.maxLength > 0 ? [...kept].slice(0, this.config.maxLength).join('') : kept;
        this.value = limited;
        this.caretTime = 0;
        this.arrangeText();
        if (user) this.notify('change', this.value);
    }

    private flashError(attempt: string): void {
        this.errorUntil = performance.now() + ERROR_MS;
        this.render();
        setTimeout(() => !this.destroyed && this.render(), ERROR_MS + 10);
        this.notify('rejected', attempt);
    }

    // ---------------------------------------------------------------- commands & input

    private registerCommands(): void {
        this.onCommand('setValue', (v) => this.setValue(v, false));
        this.onCommand('setPlaceholder', (p) => this.configure({ texts: { placeholder: p } }));
        this.onCommand('focus', () => this.focus());
        this.onCommand('blur', () => this.blur());
        this.onCommand('insert', (t) => this.insert(t));
        this.onCommand('backspace', () => this.backspace());
        this.onCommand('submit', () => this.submit());
    }

    protected override onPressStart(_e: FederatedPointerEvent): void {
        this.focus(); // focus on press-down, like native inputs
    }

    protected override setDisabled(disabled: boolean): void {
        if (disabled) this.blur();
        super.setDisabled(disabled);
    }

    protected override cursorStyle(): string {
        return 'text';
    }

    protected override onConfigure(): void {
        this.applyStyles();
        this.setValue(this.value, false);
    }

    /** Tap anywhere else (except on "focus keepers" like the keyboard) → blur. */
    private listenOutside(on: boolean): void {
        if (on) {
            this.outsideRoot = this.context.screen ?? rootOf(this);
            this.outsideRoot.on('pointerdown', this.handleOutside, this);
        } else {
            this.outsideRoot?.off('pointerdown', this.handleOutside, this);
            this.outsideRoot = null;
        }
    }

    private handleOutside(e: FederatedPointerEvent): void {
        const target = e.target as Container | null;
        if (isInside(target, this) || isFocusKeeper(target)) return;
        this.blur();
    }

    private listenKeyboard(on: boolean): void {
        if (on) {
            window.addEventListener('keydown', this.handleKeyDown);
            Ticker.shared.add(this.blink, this);
        } else {
            window.removeEventListener('keydown', this.handleKeyDown);
            Ticker.shared.remove(this.blink, this);
        }
    }

    private readonly handleKeyDown = (e: KeyboardEvent): void => {
        if (!this.focused || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key === 'Backspace') this.backspace();
        else if (e.key === 'Enter') this.submit();
        else if (e.key === 'Escape') this.blur();
        else if (charLength(e.key) === 1) this.insert(e.key);
        else return;
        e.preventDefault();
    };

    private blink(ticker: Ticker): void {
        this.caretTime += ticker.deltaMS;
        this.caret.visible = Math.floor(this.caretTime / BLINK_MS) % 2 === 0;
    }

    // ---------------------------------------------------------------- drawing

    private currentLook(): TextInputLook {
        if (performance.now() < this.errorUntil) return 'error';
        if (this.disabled) return 'disabled';
        if (this.focused) return 'focused';
        return this.state === 'hover' ? 'hover' : 'normal';
    }

    private applyStyles(): void {
        const { fontSize, width, height, texts } = this.config;
        const theme = this.context.theme;
        this.valueText.style = { fontFamily: theme.font, fontSize, fill: 0xffffff };
        this.placeholderText.style = { fontFamily: theme.font, fontSize, fill: theme.muted };
        this.counter.style = { fontFamily: theme.mono, fontSize: 12, fill: theme.muted };
        this.placeholderText.text = texts.placeholder;
        this.hitArea = new Rectangle(0, 0, width, height);
    }

    protected render(): void {
        const looks = mergeConfig(themeLooks(this.context.theme), this.config.assets);
        const look = looks[this.currentLook()];
        this.skin.draw(look.background, this.config.width, this.config.height, 10, { fill: this.context.theme.panel });
        this.valueText.tint = look.content;
        this.alpha = look.alpha ?? 1;
        this.arrangeText();
    }

    /** Counter, clipping and caret; keeps the end of long text visible. */
    private arrangeText(): void {
        const { width, height, maxLength, fontSize } = this.config;
        const showCounter = this.focused && maxLength > 0;
        this.counter.visible = showCounter;
        if (showCounter) {
            this.counter.text = `${charLength(this.value)}/${maxLength}`;
            this.counter.position.set(width - PAD_X + 2, height / 2);
        }
        const rightPad = showCounter ? this.counter.width + PAD_X + 6 : PAD_X;
        const innerW = width - PAD_X - rightPad;
        this.clip.clear().rect(PAD_X - 2, 2, innerW + 4, height - 4).fill(0xffffff);

        this.valueText.text = this.value;
        this.placeholderText.visible = this.value.length === 0;
        this.placeholderText.position.set(PAD_X, height / 2);

        const textW = this.valueText.width;
        const x = textW + 2 > innerW ? PAD_X + innerW - textW - 2 : PAD_X;
        this.valueText.position.set(x, height / 2);

        const caretX = this.value ? x + textW + 1 : PAD_X;
        this.caret.clear().rect(caretX, height / 2 - fontSize * 0.62, 2, fontSize * 1.24).fill(this.context.theme.accent);
        this.caret.visible = this.focused;
    }
}
