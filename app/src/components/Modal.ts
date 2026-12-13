import { Container, Graphics, Rectangle } from 'pixi.js';
import { Button, Label, Panel, ease, sizeOf, tween, type ButtonAssets, type ButtonVariant, type DeepPartial, type FontKind, type Settings, type SkinAsset } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface ModalButton {
    label: string;
    /** Value sent with `close` when this button is pressed. */
    value: string;
    variant?: ButtonVariant;
    /** Outlined look (e.g. "Cancel"). */
    secondary?: boolean;
    /** Shown but can not be pressed (e.g. a locked level). */
    disabled?: boolean;
    /** Own looks per state (e.g. images). */
    assets?: DeepPartial<ButtonAssets>;
}

export interface ModalConfig {
    texts: { title: string; message: string };
    buttons: ModalButton[];
    /** Any display object shown under the message (form fields…). */
    content: Container | null;
    /** Value sent when tapping outside. null = outside taps do nothing. */
    dismissValue: string | null;
    /** Dialog width; null = min(340, screen − 32). */
    width: number | null;
    /** 'top' leaves room for the on-screen keyboard. */
    position: 'center' | 'top';
    /** Buttons side by side, or one under the other (menus). */
    buttonLayout: 'row' | 'column' | 'grid';
    font: FontKind;
    /** Title and message color; null = theme colors. */
    textColor: number | null;
    assets: { dialog: SkinAsset | null; dim: number };
}

export interface ModalCommands {
    setScreen: { width: number; height: number };
    /** Close with a value. */
    close: string;
}

export interface ModalOutput {
    /** The dialog closed with this value. */
    close: string;
    /** Fade-out finished – safe to destroy. */
    closed: void;
}

const DEFAULTS: ModalConfig = {
    texts: { title: '', message: '' },
    buttons: [],
    content: null,
    dismissValue: null,
    width: null,
    position: 'center',
    buttonLayout: 'row',
    font: 'ui',
    textColor: null,
    assets: { dialog: null, dim: 0.55 },
};

const PAD = 20;
const BUTTON_H = 48;

/** Dialog over a dimmed screen: title, message, optional content and buttons. */
export class Modal extends Component<ModalConfig, ModalCommands, ModalOutput> {
    private readonly backdrop = new Graphics();
    private readonly dialog = new Container({ label: 'ModalDialog' });
    private dialogH = 0;
    private screenW = 0;
    private screenH = 0;
    private closing = false;

    constructor(settings?: Settings<ModalConfig>, context?: ComponentContext) {
        super('Modal', DEFAULTS, settings, context);
        this.backdrop.eventMode = 'static';
        this.backdrop.on('pointertap', () => this.config.dismissValue !== null && this.close(this.config.dismissValue));
        this.dialog.eventMode = 'static'; // taps on the dialog don't reach the backdrop
        this.addChild(this.backdrop, this.dialog);

        this.onCommand('setScreen', ({ width, height }) => this.setScreen(width, height));
        this.onCommand('close', (value) => this.close(value));
    }

    protected render(): void {
        this.buildDialog();
        this.place();
    }

    private setScreen(width: number, height: number): void {
        const first = this.screenW === 0;
        this.screenW = width;
        this.screenH = height;
        if (first) {
            this.render();
            this.animateIn();
        } else this.place();
    }

    private close(value: string): void {
        if (this.closing) return;
        this.closing = true;
        this.notify('close', value);
        tween<Container>(this.backdrop, { alpha: 0 }, 140);
        tween<Container>(this.dialog, { alpha: 0 }, 140).done.then(() => !this.destroyed && this.notify('closed'));
    }

    private animateIn(): void {
        this.backdrop.alpha = 0;
        this.dialog.alpha = 0;
        this.dialog.scale.set(0.9);
        tween<Container>(this.backdrop, { alpha: 1 }, 160);
        tween<Container>(this.dialog, { alpha: 1 }, 160);
        tween(this.dialog.scale, { x: 1, y: 1 }, 220, ease.outBack);
    }

    // ---------------------------------------------------------------- building

    private buildDialog(): void {
        for (const c of this.dialog.removeChildren()) if (c !== this.config.content) c.destroy({ children: true });
        const W = this.config.width ?? Math.min(340, this.screenW - 32);
        const inner = W - PAD * 2;
        const parts: Container[] = [];
        let y = PAD;

        const { title, message } = this.config.texts;
        const color = this.config.textColor;
        if (title) y = this.addText(parts, title, y, inner, { size: 20, weight: '700', color: color ?? undefined }) + 10;
        if (message) y = this.addText(parts, message, y, inner, { size: 16, color: color ?? 0xc8d3de }) + 14;
        if (this.config.content) {
            this.config.content.position.set(PAD, y);
            parts.push(this.config.content);
            y += sizeOf(this.config.content).height + 16;
        }
        if (this.config.buttons.length) y = this.addButtons(parts, y + 4, inner) + BUTTON_H;
        y += PAD;

        const bg = this.make(Panel, { width: W, height: y, background: this.config.assets.dialog ?? { fill: this.context.theme.panel, border: this.context.theme.borderHover, borderWidth: 1.5, radius: 16, shadow: true } });
        this.dialog.addChild(bg, ...parts);
        this.dialogH = y;
        this.dialog.hitArea = new Rectangle(0, 0, W, y);
        this.dialog.pivot.set(W / 2, y / 2);
    }

    private addText(parts: Container[], text: string, y: number, width: number, style: { size: number; weight?: '700'; color?: number }): number {
        const label = this.make(Label, { texts: { text }, size: style.size, weight: style.weight ?? '400', color: style.color ?? null, wrapWidth: width, font: this.config.font });
        label.position.set(PAD, y);
        parts.push(label);
        return y + label.layoutHeight;
    }

    /** Returns the y of the last row of buttons. */
    private addButtons(parts: Container[], y: number, inner: number): number {
        const buttons = this.config.buttons;
        const gap = 10;
        const columns = this.config.buttonLayout === 'grid' ? 2 : this.config.buttonLayout === 'column' ? 1 : buttons.length;
        const bw = Math.floor((inner - gap * (columns - 1)) / columns);
        buttons.forEach((b, i) => {
            const button = this.make(Button, {
                texts: { label: b.label },
                width: bw,
                height: BUTTON_H,
                variant: b.variant ?? 'primary',
                active: !b.secondary,
                disabled: Boolean(b.disabled),
                assets: b.assets ?? {},
                font: this.config.font,
            });
            this.listen(button.output.on('press'), () => this.close(b.value));
            button.position.set(PAD + (i % columns) * (bw + gap), y + Math.floor(i / columns) * (BUTTON_H + gap));
            parts.push(button);
        });
        return y + Math.floor((buttons.length - 1) / columns) * (BUTTON_H + gap);
    }

    private place(): void {
        const width = this.screenW;
        const height = this.screenH;
        this.backdrop.clear().rect(0, 0, width, height).fill({ color: 0x000000, alpha: this.config.assets.dim });
        this.backdrop.hitArea = new Rectangle(0, 0, width, height);
        const y = this.config.position === 'top' ? Math.min(height / 2, 16 + this.dialogH / 2) : height / 2;
        this.dialog.position.set(Math.round(width / 2), Math.round(y));
    }
}
