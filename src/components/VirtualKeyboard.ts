import { Container, Graphics, Rectangle } from 'pixi.js';
import {
    Button,
    ease,
    keepsFocus,
    normalizeChar,
    tween,
    type ButtonAssets,
    type Charset,
    type DeepPartial,
    type Settings,
    type TweenHandle,
} from '../elements';
import { Component, type ComponentContext } from './base/Component';

export type KeyboardLanguage = 'bg' | 'en';
type Page = 'letters' | 'symbols' | 'symbols2' | 'numpad';
type KeyAction = 'shift' | 'backspace' | 'enter' | 'space' | 'toSymbols' | 'toSymbols2' | 'toLetters' | 'lang';

interface KeyDef {
    char?: string;
    action?: KeyAction;
    /** Width in key units. Default 1. */
    w?: number;
}

export interface VirtualKeyboardConfig {
    /** Letter layouts to cycle with the language key. */
    languages: KeyboardLanguage[];
    texts: {
        space: Record<KeyboardLanguage, string>;
        letters: Record<KeyboardLanguage, string>;
        language: Record<KeyboardLanguage, string>;
        symbols: string;
        symbols2: string;
    };
    keyHeight: number;
    numpadKeyHeight: number;
    /** Key assets per kind (character / special / enter). Anything missing comes from the theme. */
    assets: {
        background: number | null;
        char: DeepPartial<ButtonAssets>;
        special: DeepPartial<ButtonAssets>;
        accent: DeepPartial<ButtonAssets>;
    };
}

export interface VirtualKeyboardCommands {
    /** Show, with the keys for this charset. */
    open: { charset: Charset };
    close: void;
    /** Screen size – the keyboard docks at the bottom of it. */
    setScreen: { width: number; height: number };
}

export interface VirtualKeyboardOutput {
    /** Text typed. */
    key: string;
    backspace: void;
    enter: void;
    /** Slid in / out, with its height (to move content out of the way). */
    visibility: { visible: boolean; height: number };
}

const LETTERS: Record<KeyboardLanguage, string[]> = {
    bg: ['явертъуиопшщ', 'асдфгхйклю', 'зьцжбнмч'], // Bulgarian phonetic – all 30 letters
    en: ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'],
};
const SYMBOLS = ['1234567890', '@#€%&-+()/', `*"':;!?`];
const SYMBOLS2 = ['~`|•÷×°^{}', '£$¥¢=_[]<>', '\\©®™✓…§'];

const DEFAULTS: VirtualKeyboardConfig = {
    languages: ['bg', 'en'],
    texts: {
        space: { bg: 'интервал', en: 'space' },
        letters: { bg: 'АБВ', en: 'ABC' },
        language: { bg: 'БГ', en: 'EN' },
        symbols: '?123',
        symbols2: '=\\<',
    },
    keyHeight: 46,
    numpadKeyHeight: 54,
    assets: { background: null, char: {}, special: {}, accent: {} },
};

const PAD = 6;
const GAP = 6;
const SLIDE_MS = 180;
const FIRST_REPEAT_MS = 420;
const REPEAT_MS = 60;
const DOUBLE_TAP_MS = 350;

const chars = (s: string): KeyDef[] => [...s].map((char) => ({ char }));

/**
 * On-screen keyboard (Pixi, no native keyboard). Layout follows the charset it is opened with:
 * digits → numpad, letters → letters only (BG / EN), all → letters + 2 symbol pages.
 * Keys that would type a disallowed character are disabled.
 * It never talks to an input directly: it sends `key` / `backspace` / `enter`.
 */
export class VirtualKeyboard extends Component<VirtualKeyboardConfig, VirtualKeyboardCommands, VirtualKeyboardOutput> {
    private charset: Charset = 'all';
    private page: Page = 'letters';
    private langIndex = 0;
    private shift: 'off' | 'once' | 'lock' = 'off';
    private lastShiftTap = 0;

    private screenW = 0;
    private screenH = 0;
    private kbHeight = 0;
    private shown = false;
    private slide: TweenHandle | null = null;
    private repeatTimer: ReturnType<typeof setTimeout> | null = null;

    private readonly bg = new Graphics();
    private readonly keys = new Container();
    private letterKeys: { button: Button; char: string }[] = [];
    private shiftKey: Button | null = null;

    constructor(settings?: Settings<VirtualKeyboardConfig>, context?: ComponentContext) {
        super('VirtualKeyboard', DEFAULTS, settings, context);
        this.addChild(this.bg, this.keys);
        this.eventMode = 'static';
        this.visible = false;
        keepsFocus(this); // tapping the keyboard doesn't blur the input

        this.onCommand('open', ({ charset }) => this.open(charset));
        this.onCommand('close', () => this.close());
        this.onCommand('setScreen', ({ width, height }) => this.setScreen(width, height));
    }

    get isShown(): boolean {
        return this.shown;
    }

    get keyboardHeight(): number {
        return this.kbHeight;
    }

    override destroy(options?: Parameters<Container['destroy']>[0]): void {
        this.stopRepeat();
        this.slide?.stop();
        super.destroy(options);
    }

    protected render(): void {
        this.build();
    }

    // ---------------------------------------------------------------- open / close

    private open(charset: Charset): void {
        const charsetChanged = charset !== this.charset;
        this.charset = charset;
        if (charsetChanged || !this.keys.children.length) {
            this.shift = 'off';
            this.page = charset === 'digits' ? 'numpad' : 'letters';
            this.build();
        }
        if (this.shown) return;
        this.shown = true;
        this.visible = true;
        this.parent?.setChildIndex(this, this.parent.children.length - 1); // above popups
        this.slideTo(this.screenH - this.kbHeight);
        this.notify('visibility', { visible: true, height: this.kbHeight });
    }

    private close(): void {
        if (!this.shown) return;
        this.shown = false;
        this.stopRepeat();
        this.slideTo(this.screenH).done.then(() => {
            if (!this.shown && !this.destroyed) this.visible = false;
        });
        this.notify('visibility', { visible: false, height: this.kbHeight });
    }

    private setScreen(width: number, height: number): void {
        const widthChanged = width !== this.screenW;
        this.screenW = width;
        this.screenH = height;
        if (widthChanged) this.build();
        this.y = this.shown ? height - this.kbHeight : height;
    }

    private slideTo(y: number): TweenHandle {
        this.slide?.stop();
        this.slide = tween<Container>(this, { y }, SLIDE_MS, ease.outQuad);
        return this.slide;
    }

    // ---------------------------------------------------------------- layout

    private language(): KeyboardLanguage {
        return this.config.languages[this.langIndex] ?? 'bg';
    }

    private rows(): KeyDef[][] {
        if (this.page === 'numpad') return this.numpadRows();
        if (this.page === 'letters') return this.letterRows();
        return this.symbolRows();
    }

    private numpadRows(): KeyDef[][] {
        return [chars('123'), chars('456'), chars('789'), [{ action: 'backspace' }, { char: '0' }, { action: 'enter' }]];
    }

    private letterRows(): KeyDef[][] {
        const [r1, r2, r3] = LETTERS[this.language()];
        const multiLang = this.config.languages.length > 1;
        const lang: KeyDef[] = multiLang ? [{ action: 'lang', w: this.charset === 'letters' ? 1.6 : 1.2 }] : [];
        const bottom: KeyDef[] =
            this.charset === 'letters'
                ? [...lang, { action: 'space', w: multiLang ? 5.4 : 7 }, { action: 'enter', w: 2 }]
                : [{ action: 'toSymbols', w: 1.5 }, ...lang, { char: ',' }, { action: 'space', w: multiLang ? 4.3 : 5.5 }, { char: '.' }, { action: 'enter', w: 1.5 }];
        return [chars(r1), chars(r2), [{ action: 'shift', w: 1.5 }, ...chars(r3), { action: 'backspace', w: 1.5 }], bottom];
    }

    private symbolRows(): KeyDef[][] {
        const [r1, r2, r3] = this.page === 'symbols' ? SYMBOLS : SYMBOLS2;
        const toggle: KeyAction = this.page === 'symbols' ? 'toSymbols2' : 'toSymbols';
        return [
            chars(r1),
            chars(r2),
            [{ action: toggle, w: 1.5 }, ...chars(r3), { action: 'backspace', w: 1.5 }],
            [{ action: 'toLetters', w: 1.5 }, { char: ',' }, { action: 'space', w: 5.5 }, { char: '.' }, { action: 'enter', w: 1.5 }],
        ];
    }

    /** (Re)create all keys for the current page / width. */
    private build(): void {
        if (this.screenW <= 0) return;
        this.stopRepeat();
        for (const child of this.keys.removeChildren()) child.destroy({ children: true });
        this.letterKeys = [];
        this.shiftKey = null;

        const rows = this.rows();
        const keyH = this.page === 'numpad' ? this.config.numpadKeyHeight : this.config.keyHeight;
        const maxUnits = Math.max(...rows.map((r) => r.reduce((s, k) => s + (k.w ?? 1), 0)));
        const maxKeys = Math.max(...rows.map((r) => r.length));
        const unit = (this.screenW - PAD * 2 - GAP * (maxKeys - 1)) / maxUnits;
        const keyWidth = (k: KeyDef) => unit * (k.w ?? 1) + GAP * ((k.w ?? 1) - 1);

        let y = PAD;
        for (const row of rows) {
            const rowW = row.reduce((s, k) => s + keyWidth(k), 0) + GAP * (row.length - 1);
            let x = (this.screenW - rowW) / 2;
            for (const def of row) {
                const key = this.createKey(def, Math.floor(keyWidth(def)), keyH);
                key.position.set(Math.round(x), Math.round(y));
                this.keys.addChild(key);
                x += keyWidth(def) + GAP;
            }
            y += keyH + GAP;
        }
        this.kbHeight = Math.round(y - GAP + PAD + 6);
        this.drawBackground();
        this.updateShiftLook();
    }

    private drawBackground(): void {
        const theme = this.context.theme;
        this.bg
            .clear()
            .rect(0, 0, this.screenW, this.kbHeight + 40)
            .fill(this.config.assets.background ?? 0x0b1118)
            .rect(0, 0, this.screenW, 1)
            .fill(theme.border);
        this.hitArea = new Rectangle(0, 0, this.screenW, this.kbHeight + 40); // taps between keys stay on the keyboard
        this.y = this.shown ? this.screenH - this.kbHeight : this.screenH;
    }

    // ---------------------------------------------------------------- keys

    private keyAssets(kind: 'char' | 'special' | 'accent'): DeepPartial<ButtonAssets> {
        const theme = this.context.theme;
        const look = (fill: number, hover: number, pressed: number, content: number) => {
            const states = {
                normal: { background: { fill, shadow: true }, content },
                hover: { background: { fill: hover, shadow: true }, content },
                pressed: { background: { fill: pressed }, content, offsetY: 2 },
                disabled: { background: { fill }, content: theme.disabledText, alpha: 0.35 },
            };
            return { active: states, inactive: states };
        };
        const base = {
            char: look(0x33465b, 0x3d5269, 0x4d6681, 0xffffff),
            special: look(0x1f2b38, 0x283746, 0x33465b, 0xc8d3de),
            accent: look(theme.accent, theme.accentHover, theme.accentPressed, theme.onAccent),
        }[kind];
        return { ...base, ...this.config.assets[kind] } as DeepPartial<ButtonAssets>;
    }

    private keyLabel(def: KeyDef): { text: string; kind: 'char' | 'special' | 'accent'; size: number } {
        const t = this.config.texts;
        const lang = this.language();
        const next = this.config.languages[(this.langIndex + 1) % this.config.languages.length] ?? lang;
        const numpad = this.page === 'numpad';
        switch (def.action) {
            case 'shift': return { text: '⇧', kind: 'special', size: 21 };
            case 'backspace': return { text: '⌫', kind: 'special', size: numpad ? 22 : 21 };
            case 'enter': return { text: '↵', kind: 'accent', size: numpad ? 22 : 21 };
            case 'space': return { text: t.space[lang], kind: 'char', size: 15 };
            case 'toSymbols': return { text: t.symbols, kind: 'special', size: 16 };
            case 'toSymbols2': return { text: t.symbols2, kind: 'special', size: 16 };
            case 'toLetters': return { text: t.letters[lang], kind: 'special', size: 16 };
            case 'lang': return { text: t.language[next], kind: 'special', size: 16 };
            default: return { text: def.char ?? '', kind: 'char', size: numpad ? 26 : 21 };
        }
    }

    private createKey(def: KeyDef, width: number, height: number): Button {
        const { text, kind, size } = this.keyLabel(def);
        const key = this.make(Button, {
            id: `key-${def.char ?? def.action}`,
            texts: { label: text },
            width,
            height,
            minWidth: 0,
            paddingX: 0,
            radius: 7,
            fontSize: size,
            fontWeight: '500',
            assets: this.keyAssets(kind),
        });
        key.label = `Key:${def.char ?? def.action}`;
        this.wireKey(key, def);
        return key;
    }

    private wireKey(key: Button, def: KeyDef): void {
        if (def.char !== undefined) {
            this.tell(key, 'setDisabled', normalizeChar(def.char, this.charset) === null);
            if (this.page === 'letters' && /\p{L}/u.test(def.char)) this.letterKeys.push({ button: key, char: def.char });
            this.listen(key.output.on('press'), () => this.type(def.char!));
            return;
        }
        switch (def.action) {
            case 'space':
                this.tell(key, 'setDisabled', normalizeChar(' ', this.charset) === null);
                this.listen(key.output.on('press'), () => this.type(' '));
                break;
            case 'backspace':
                this.listen(key.output.on('pressStart'), () => this.startBackspace());
                this.listen(key.output.on('pressEnd'), () => this.stopRepeat());
                break;
            case 'shift':
                this.shiftKey = key;
                this.listen(key.output.on('press'), () => this.toggleShift());
                break;
            default:
                this.listen(key.output.on('press'), () => this.handleAction(def.action!));
        }
    }

    // ---------------------------------------------------------------- actions

    private type(ch: string): void {
        const out = this.shift !== 'off' ? ch.toLocaleUpperCase(this.language()) : ch;
        this.notify('key', out);
        if (this.shift === 'once') {
            this.shift = 'off';
            this.updateShiftLook();
        }
    }

    /** Backspace acts on press-down and repeats while held. */
    private startBackspace(): void {
        this.notify('backspace');
        this.stopRepeat();
        const repeat = (delay: number) => {
            this.repeatTimer = setTimeout(() => {
                this.notify('backspace');
                repeat(REPEAT_MS);
            }, delay);
        };
        repeat(FIRST_REPEAT_MS);
    }

    private stopRepeat(): void {
        if (this.repeatTimer) clearTimeout(this.repeatTimer);
        this.repeatTimer = null;
    }

    private handleAction(action: KeyAction): void {
        if (action === 'enter') return this.notify('enter');
        if (action === 'toSymbols') this.page = 'symbols';
        else if (action === 'toSymbols2') this.page = 'symbols2';
        else if (action === 'toLetters') this.page = 'letters';
        else if (action === 'lang') this.langIndex = (this.langIndex + 1) % this.config.languages.length;
        this.build();
    }

    /** Tap = next letter upper-case, double tap = caps lock. */
    private toggleShift(): void {
        const now = performance.now();
        const quick = now - this.lastShiftTap < DOUBLE_TAP_MS;
        if (this.shift === 'off') this.shift = quick ? 'lock' : 'once';
        else if (this.shift === 'once') this.shift = quick ? 'lock' : 'off';
        else this.shift = 'off';
        this.lastShiftTap = now;
        this.updateShiftLook();
    }

    private updateShiftLook(): void {
        const upper = this.shift !== 'off';
        for (const { button, char } of this.letterKeys) {
            const typed = upper ? char.toLocaleUpperCase(this.language()) : char;
            this.tell(button, 'setLabel', normalizeChar(typed, this.charset) ?? typed); // e.g. always upper for /[A-Z]/
        }
        if (!this.shiftKey) return;
        this.shiftKey.configure({ assets: this.keyAssets(upper ? 'accent' : 'special') });
        this.tell(this.shiftKey, 'setLabel', this.shift === 'lock' ? '⇪' : '⇧');
    }
}
