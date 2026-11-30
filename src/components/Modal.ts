import { Container, Graphics, Rectangle, Text } from 'pixi.js';
import type { Stage } from '../stage/Stage';
import { TextButton } from './button/TextButton';
import type { ButtonVariant } from './button/skins';
import { sizeOf } from './layout';
import { theme } from './theme';
import { ease, tween } from '../utils/tween';

export interface ModalButton<V> {
    label: string;
    value: V;
    variant?: ButtonVariant;
    /** Inactive (outlined) look, e.g. for "Отказ". */
    secondary?: boolean;
}

export interface ModalOptions<V> {
    title?: string;
    message?: string;
    /** Any custom content (inputs, lists…) shown under the message. */
    content?: Container;
    buttons?: ModalButton<V>[];
    /** Value returned when tapping outside the dialog. Omit to make outside taps do nothing. */
    dismissValue?: V;
    /** Dialog width. Default min(340, screen − 32). */
    width?: number;
    /** 'top' keeps it in the upper part (room for the on-screen keyboard). Default 'center'. */
    position?: 'center' | 'top';
}

const PAD = 20;

/**
 * Dialog over a dimmed screen. `Modal.open()` returns a Promise with the value of the pressed button.
 *
 * ```ts
 * const ok = await Modal.open(stage, {
 *   title: 'Изход', message: 'Сигурен ли си?',
 *   buttons: [{ label: 'Отказ', value: false, secondary: true }, { label: 'Изход', value: true, variant: 'danger' }],
 *   dismissValue: false,
 * });
 * ```
 */
export class Modal<V = unknown> extends Container {
    private readonly backdrop = new Graphics();
    private readonly dialog = new Container({ label: 'ModalDialog' });
    private resolveFn: ((v: V) => void) | null = null;
    private readonly offResize: () => void;
    private closing = false;

    static open<V>(stage: Stage, options: ModalOptions<V>): Promise<V> {
        const modal = new Modal<V>(stage, options);
        return modal.result;
    }

    readonly result: Promise<V>;

    constructor(
        private readonly stage: Stage,
        private readonly options: ModalOptions<V>,
    ) {
        super({ label: 'Modal' });
        this.result = new Promise<V>((r) => (this.resolveFn = r));

        this.backdrop.eventMode = 'static';
        this.backdrop.on('pointertap', () => {
            if (options.dismissValue !== undefined) this.close(options.dismissValue);
        });
        this.dialog.eventMode = 'static'; // taps on the dialog don't reach the backdrop
        this.addChild(this.backdrop, this.dialog);
        this.build();
        stage.overlay.addChild(this);

        this.offResize = stage.onResize((w, h) => this.layout(w, h));

        // enter animation
        this.backdrop.alpha = 0;
        this.dialog.scale.set(0.9);
        this.dialog.alpha = 0;
        tween(this.backdrop, { alpha: 1 }, 160);
        tween(this.dialog, { alpha: 1 }, 160);
        tween(this.dialog.scale, { x: 1, y: 1 }, 220, ease.outBack);
    }

    /** Close with a value (also used by the buttons). */
    close(value: V): void {
        if (this.closing) return;
        this.closing = true;
        this.resolveFn?.(value);
        this.offResize();
        tween(this.backdrop, { alpha: 0 }, 140);
        tween(this.dialog, { alpha: 0 }, 140).done.then(() => !this.destroyed && this.destroy({ children: true }));
    }

    private build(): void {
        const o = this.options;
        const W = o.width ?? Math.min(340, this.stage.width - 32);
        const inner = W - PAD * 2;
        let y = PAD;

        const parts: Container[] = [];
        if (o.title) {
            const t = new Text({ text: o.title, style: { fontFamily: theme.font, fontSize: 20, fontWeight: '700', fill: theme.text, wordWrap: true, wordWrapWidth: inner } });
            t.position.set(PAD, y);
            y += t.height + 10;
            parts.push(t);
        }
        if (o.message) {
            const m = new Text({ text: o.message, style: { fontFamily: theme.font, fontSize: 16, fill: 0xc8d3de, wordWrap: true, wordWrapWidth: inner, lineHeight: 22 } });
            m.position.set(PAD, y);
            y += m.height + 14;
            parts.push(m);
        }
        if (o.content) {
            o.content.position.set(PAD, y);
            y += sizeOf(o.content).height + 16;
            parts.push(o.content);
        }

        const buttons = o.buttons ?? [];
        if (buttons.length) {
            y += 4;
            const gap = 10;
            const bw = (inner - gap * (buttons.length - 1)) / buttons.length;
            buttons.forEach((b, i) => {
                const btn = new TextButton({
                    text: b.label,
                    width: Math.floor(bw),
                    variant: b.variant ?? 'primary',
                    active: !b.secondary,
                    onPress: () => this.close(b.value),
                });
                btn.position.set(PAD + i * (bw + gap), y);
                parts.push(btn);
            });
            y += 48;
        }
        y += PAD;

        const bg = new Graphics()
            .roundRect(0, 6, W, y, 16)
            .fill({ color: 0x000000, alpha: 0.4 })
            .roundRect(0, 0, W, y, 16)
            .fill(theme.panel)
            .stroke({ width: 1.5, color: theme.borderHover, alignment: 1 });
        this.dialog.addChild(bg, ...parts);
        this.dialog.hitArea = new Rectangle(0, 0, W, y);
        this.dialog.pivot.set(W / 2, y / 2);
    }

    private layout(w: number, h: number): void {
        this.backdrop.clear().rect(0, 0, w, h).fill({ color: 0x000000, alpha: 0.55 });
        this.backdrop.hitArea = new Rectangle(0, 0, w, h);
        const dh = (this.dialog.hitArea as Rectangle).height;
        const y = this.options.position === 'top' ? Math.min(h / 2, 16 + dh / 2) : h / 2;
        this.dialog.position.set(Math.round(w / 2), Math.round(y));
    }
}
