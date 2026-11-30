import { Container, Graphics, Rectangle, type FederatedPointerEvent } from 'pixi.js';
import { TextButton } from '../button/TextButton';
import type { ButtonSkin, ButtonStateStyle } from '../button/skins';
import { theme } from '../theme';
import { ease, tween, type TweenHandle } from '../../utils/tween';
import type { Stage } from '../../stage/Stage';
import { isCharAllowed, normalizeChar, type Charset } from './charset';

/** What the keyboard types into (implemented by TextInput). */
export interface KeyboardTarget {
    readonly charset: Charset;
    insert(text: string): void;
    backspace(): void;
    /** Enter key. */
    submit(): void;
}

export type KeyboardLanguage = 'bg' | 'en';
type Page = 'letters' | 'symbols' | 'symbols2' | 'numpad';
type KeyAction = 'shift' | 'backspace' | 'enter' | 'space' | 'toSymbols' | 'toSymbols2' | 'toLetters' | 'lang';

interface KeyDef {
    /** Character typed (letters get upper-cased by shift). */
    char?: string;
    action?: KeyAction;
    /** Width in key units. Default 1. */
    w?: number;
}

const LETTERS: Record<KeyboardLanguage, string[]> = {
    // Bulgarian phonetic – all 30 letters
    bg: ['явертъуиопшщ', 'асдфгхйклю', 'зьцжбнмч'],
    en: ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'],
};
const LANG_LABEL: Record<KeyboardLanguage, string> = { bg: 'БГ', en: 'EN' };

const SYMBOLS = ['1234567890', '@#€%&-+()/', `*"':;!?`];
const SYMBOLS2 = ['~`|•÷×°^{}', '£$¥¢=_[]<>', '\\©®™✓…§'];

const chars = (s: string): KeyDef[] => [...s].map((char) => ({ char }));

// ---------------------------------------------------------------- key skins

function keySkin(fill: number, hover: number, pressed: number, content: number): ButtonSkin {
    const st = (f: number, extra: Partial<ButtonStateStyle> = {}): ButtonStateStyle => ({
        fill: f,
        content,
        shadow: true,
        ...extra,
    });
    const states = {
        normal: st(fill),
        hover: st(hover),
        pressed: st(pressed, { shadow: false, offsetY: 2 }),
        disabled: { fill, content: theme.disabledText, alpha: 0.35 },
    };
    return { radius: 7, active: states, inactive: states };
}

const SKIN_CHAR = keySkin(0x33465b, 0x3d5269, 0x4d6681, 0xffffff);
const SKIN_SPECIAL = keySkin(0x1f2b38, 0x283746, 0x33465b, 0xc8d3de);
const SKIN_ACCENT = keySkin(theme.accent, theme.accentHover, theme.accentPressed, theme.onAccent);

// ---------------------------------------------------------------- keyboard

export interface VirtualKeyboardOptions {
    /** The keyboard docks at the bottom of this stage, in `stage.overlay`. */
    stage: Stage;
    /** Letter layouts to cycle with the language key. Default ['bg', 'en']. */
    languages?: KeyboardLanguage[];
    /** Called when it slides in / out, with its height (to move content out of the way). */
    onVisibilityChange?: (visible: boolean, height: number) => void;
}

/**
 * On-screen keyboard drawn in Pixi (no native keyboard pops up).
 *
 * Layout follows the target's charset:
 *  - 'digits'  → big numeric pad only
 *  - 'letters' → letters only (BG / EN), no digit or symbol pages
 *  - 'all'     → letters + digits & symbols pages
 * Keys that would type a disallowed character are disabled.
 */
export class VirtualKeyboard extends Container {
    onVisibilityChange?: (visible: boolean, height: number) => void;

    private readonly stage: Stage;
    private readonly languages: KeyboardLanguage[];
    private langIndex = 0;
    private page: Page = 'letters';
    private shift: 'off' | 'once' | 'lock' = 'off';
    private lastShiftTap = 0;
    private _target: KeyboardTarget | null = null;

    private readonly bg = new Graphics();
    private readonly keys = new Container();
    private letterButtons: { button: TextButton; char: string }[] = [];
    private shiftButton: TextButton | null = null;

    private kbWidth = 0;
    private kbHeight = 0;
    private shown = false;
    private pendingHide = false;
    private slide: TweenHandle | null = null;
    private repeatTimer: ReturnType<typeof setTimeout> | null = null;
    private readonly offResize: () => void;

    constructor(options: VirtualKeyboardOptions) {
        super({ label: 'VirtualKeyboard' });
        this.stage = options.stage;
        this.languages = options.languages?.length ? options.languages : ['bg', 'en'];
        this.onVisibilityChange = options.onVisibilityChange;

        this.addChild(this.bg, this.keys);
        this.eventMode = 'static'; // swallow taps between keys
        this.visible = false;
        this.stage.overlay.addChild(this);

        this.offResize = this.stage.onResize((w, h) => {
            if (w !== this.kbWidth) this.build();
            this.y = this.shown ? h - this.kbHeight : h;
        });
    }

    get target(): KeyboardTarget | null {
        return this._target;
    }

    get isShown(): boolean {
        return this.shown;
    }

    get keyboardHeight(): number {
        return this.kbHeight;
    }

    /** Start typing into `target` (called by TextInput on focus). */
    attach(target: KeyboardTarget): void {
        this.pendingHide = false;
        const changed = target !== this._target;
        this._target = target;
        if (changed) {
            this.shift = 'off';
            this.page = target.charset === 'digits' ? 'numpad' : 'letters';
            this.build();
        }
        this.show();
    }

    /** Stop typing into `target` (called by TextInput on blur). */
    detach(target: KeyboardTarget): void {
        if (this._target !== target) return;
        this._target = null;
        // Hide on the next microtask, so focusing another input right away doesn't bounce the keyboard
        this.pendingHide = true;
        queueMicrotask(() => {
            if (this.pendingHide) this.hide();
        });
    }

    override destroy(options?: Parameters<Container['destroy']>[0]): void {
        this.stopRepeat();
        this.slide?.stop();
        this.offResize();
        super.destroy({ children: true, ...(typeof options === 'object' ? options : {}) });
    }

    // ---------------------------------------------------------------- show / hide

    private show(): void {
        // stay above modals / popups that were opened after the keyboard was created
        if (this.parent) this.parent.setChildIndex(this, this.parent.children.length - 1);
        if (this.shown) return;
        this.shown = true;
        this.visible = true;
        this.slideTo(this.stage.height - this.kbHeight);
        this.onVisibilityChange?.(true, this.kbHeight);
    }

    private hide(): void {
        this.pendingHide = false;
        if (!this.shown) return;
        this.shown = false;
        this.stopRepeat();
        this.slideTo(this.stage.height).done.then(() => {
            if (!this.shown && !this.destroyed) this.visible = false;
        });
        this.onVisibilityChange?.(false, this.kbHeight);
    }

    private slideTo(y: number): TweenHandle {
        this.slide?.stop();
        this.slide = tween<Container>(this, { y }, 180, ease.outQuad);
        return this.slide;
    }

    // ---------------------------------------------------------------- layout

    private rows(): KeyDef[][] {
        const charset = this._target?.charset ?? 'all';
        const lettersOnly = charset === 'letters';
        const lang = this.languages[this.langIndex];
        const multiLang = this.languages.length > 1;

        if (this.page === 'numpad') {
            return [chars('123'), chars('456'), chars('789'), [{ action: 'backspace' }, { char: '0' }, { action: 'enter' }]];
        }

        if (this.page === 'letters') {
            const [r1, r2, r3] = LETTERS[lang];
            const bottom: KeyDef[] = lettersOnly
                ? [
                      ...(multiLang ? [{ action: 'lang', w: 1.6 } as KeyDef] : []),
                      { action: 'space', w: multiLang ? 5.4 : 7 },
                      { action: 'enter', w: 2 },
                  ]
                : [
                      { action: 'toSymbols', w: 1.5 },
                      ...(multiLang ? [{ action: 'lang', w: 1.2 } as KeyDef] : []),
                      { char: ',' },
                      { action: 'space', w: multiLang ? 4.3 : 5.5 },
                      { char: '.' },
                      { action: 'enter', w: 1.5 },
                  ];
            return [
                chars(r1),
                chars(r2),
                [{ action: 'shift', w: 1.5 }, ...chars(r3), { action: 'backspace', w: 1.5 }],
                bottom,
            ];
        }

        const [r1, r2, r3] = this.page === 'symbols' ? SYMBOLS : SYMBOLS2;
        return [
            chars(r1),
            chars(r2),
            [{ action: this.page === 'symbols' ? 'toSymbols2' : 'toSymbols', w: 1.5 }, ...chars(r3), { action: 'backspace', w: 1.5 }],
            [{ action: 'toLetters', w: 1.5 }, { char: ',' }, { action: 'space', w: 5.5 }, { char: '.' }, { action: 'enter', w: 1.5 }],
        ];
    }

    private build(): void {
        this.stopRepeat();
        for (const child of this.keys.removeChildren()) child.destroy({ children: true });
        this.letterButtons = [];
        this.shiftButton = null;

        const W = this.stage.width;
        this.kbWidth = W;
        const pad = 6;
        const gap = 6;
        const numpad = this.page === 'numpad';
        const keyH = numpad ? 54 : 46;
        const rows = this.rows();

        const rowUnits = rows.map((r) => r.reduce((s, k) => s + (k.w ?? 1), 0));
        const maxUnits = Math.max(...rowUnits);
        const maxKeys = Math.max(...rows.map((r) => r.length));
        // Width per unit, so the widest row fills the keyboard
        const unit = (W - pad * 2 - gap * (maxKeys - 1)) / maxUnits;
        const keyWidth = (k: KeyDef) => unit * (k.w ?? 1) + gap * ((k.w ?? 1) - 1);

        let y = pad;
        rows.forEach((row) => {
            const rowW = row.reduce((s, k) => s + keyWidth(k), 0) + gap * (row.length - 1);
            let x = (W - rowW) / 2;
            for (const def of row) {
                const w = keyWidth(def);
                const button = this.makeKey(def, Math.floor(w), keyH);
                button.position.set(Math.round(x), Math.round(y));
                this.keys.addChild(button);
                x += w + gap;
            }
            y += keyH + gap;
        });

        this.kbHeight = Math.round(y - gap + pad + 6);
        this.bg
            .clear()
            .rect(0, 0, W, this.kbHeight + 40) // +40: covers the bounce area below
            .fill(0x0b1118)
            .rect(0, 0, W, 1)
            .fill(theme.border);

        // Taps between keys must still count as "on the keyboard"
        this.hitArea = new Rectangle(0, 0, W, this.kbHeight + 40);
        this.y = this.shown ? this.stage.height - this.kbHeight : this.stage.height;
        this.updateShiftLook();
    }

    private makeKey(def: KeyDef, w: number, h: number): TextButton {
        const charset = this._target?.charset ?? 'all';
        let text = def.char ?? '';
        let skin = SKIN_CHAR;
        let fontSize = 21;

        switch (def.action) {
            case 'shift': text = '⇧'; skin = SKIN_SPECIAL; break;
            case 'backspace': text = '⌫'; skin = SKIN_SPECIAL; break;
            case 'enter': text = '↵'; skin = SKIN_ACCENT; break;
            case 'space': text = this.languages[this.langIndex] === 'bg' ? 'интервал' : 'space'; fontSize = 15; break;
            case 'toSymbols': text = '?123'; skin = SKIN_SPECIAL; fontSize = 16; break;
            case 'toSymbols2': text = '=\\<'; skin = SKIN_SPECIAL; fontSize = 16; break;
            case 'toLetters': text = this.languages[this.langIndex] === 'bg' ? 'АБВ' : 'ABC'; skin = SKIN_SPECIAL; fontSize = 16; break;
            case 'lang': text = LANG_LABEL[this.languages[(this.langIndex + 1) % this.languages.length]]; skin = SKIN_SPECIAL; fontSize = 16; break;
        }
        if (this.page === 'numpad') fontSize = def.action ? 22 : 26;

        const button = new TextButton({ text, width: w, height: h, skin, fontSize, fontWeight: '500', minWidth: 0, paddingX: 0 });
        button.label = `Key:${def.char ?? def.action}`;

        if (def.char !== undefined) {
            button.disabled = normalizeChar(def.char, charset) === null;
            if (this.page === 'letters' && /\p{L}/u.test(def.char)) this.letterButtons.push({ button, char: def.char });
            button.onPress = () => this.type(def.char!);
        } else if (def.action === 'space') {
            button.disabled = !isCharAllowed(' ', charset);
            button.onPress = () => this.type(' ');
        } else if (def.action === 'backspace') {
            // Acts on press-down and repeats while held
            button.on('pointerdown', (e: FederatedPointerEvent) => {
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                this._target?.backspace();
                this.stopRepeat();
                const repeat = (delay: number) => {
                    this.repeatTimer = setTimeout(() => {
                        this._target?.backspace();
                        repeat(60);
                    }, delay);
                };
                repeat(420);
            });
            button.on('pointerup', () => this.stopRepeat());
            button.on('pointerupoutside', () => this.stopRepeat());
            button.on('pointerout', () => this.stopRepeat());
        } else if (def.action === 'shift') {
            this.shiftButton = button;
            button.onPress = () => this.toggleShift();
        } else {
            button.onPress = () => this.handleAction(def.action!);
        }
        return button;
    }

    // ---------------------------------------------------------------- actions

    private type(ch: string): void {
        if (!this._target) return;
        const out = this.shift !== 'off' ? ch.toLocaleUpperCase(this.languages[this.langIndex]) : ch;
        this._target.insert(out);
        if (this.shift === 'once') {
            this.shift = 'off';
            this.updateShiftLook();
        }
    }

    private handleAction(action: KeyAction): void {
        switch (action) {
            case 'enter':
                this._target?.submit();
                break;
            case 'toSymbols':
                this.page = 'symbols';
                this.build();
                break;
            case 'toSymbols2':
                this.page = 'symbols2';
                this.build();
                break;
            case 'toLetters':
                this.page = 'letters';
                this.build();
                break;
            case 'lang':
                this.langIndex = (this.langIndex + 1) % this.languages.length;
                this.build();
                break;
        }
    }

    /** Tap = next letter upper-case. Double tap = caps lock. */
    private toggleShift(): void {
        const now = performance.now();
        if (this.shift === 'off') this.shift = now - this.lastShiftTap < 350 ? 'lock' : 'once';
        else if (this.shift === 'once') this.shift = now - this.lastShiftTap < 350 ? 'lock' : 'off';
        else this.shift = 'off';
        this.lastShiftTap = now;
        this.updateShiftLook();
    }

    private updateShiftLook(): void {
        const upper = this.shift !== 'off';
        const locale = this.languages[this.langIndex];
        const charset = this._target?.charset ?? 'all';
        for (const { button, char } of this.letterButtons) {
            // Show what will actually be typed (e.g. always upper-case for /[A-Z]/)
            const typed = upper ? char.toLocaleUpperCase(locale) : char;
            button.text = normalizeChar(typed, charset) ?? typed;
        }
        if (this.shiftButton) {
            this.shiftButton.setSkin(upper ? SKIN_ACCENT : SKIN_SPECIAL);
            this.shiftButton.text = this.shift === 'lock' ? '⇪' : '⇧';
        }
    }

    private stopRepeat(): void {
        if (this.repeatTimer) clearTimeout(this.repeatTimer);
        this.repeatTimer = null;
    }
}
