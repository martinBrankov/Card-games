import { Container, Graphics, Rectangle, Text } from 'pixi.js';
import type { Stage } from '../stage/Stage';
import { theme } from './theme';
import { ease, tween } from '../utils/tween';

export type ToastType = 'info' | 'success' | 'warning' | 'error';

export interface ToastOptions {
    type?: ToastType;
    /** ms before it hides. Default 2600. 0 = until tapped. */
    duration?: number;
}

const COLORS: Record<ToastType, { bg: number; icon: string }> = {
    info: { bg: 0x2a3a4c, icon: 'ℹ' },
    success: { bg: 0x1f6f3b, icon: '✓' },
    warning: { bg: 0x8a5a00, icon: '!' },
    error: { bg: 0x9b2226, icon: '✕' },
};

const GAP = 8;

/**
 * Short messages that slide in at the top of the screen and go away by themselves.
 * Several stack up. Tap one to dismiss it.
 *
 * ```ts
 * const toaster = new Toaster(stage);
 * toaster.show('Иван се присъедини', { type: 'success' });
 * ```
 */
export class Toaster {
    private readonly layer = new Container({ label: 'Toaster' });
    private readonly toasts: Container[] = [];
    private readonly offResize: () => void;
    private screenW = 0;

    constructor(
        private readonly stage: Stage,
        private readonly top = 12,
    ) {
        this.stage.overlay.addChild(this.layer);
        this.offResize = this.stage.onResize((w) => {
            this.screenW = w;
            this.relayout(false);
        });
    }

    show(message: string, options: ToastOptions = {}): void {
        const type = options.type ?? 'info';
        const duration = options.duration ?? 2600;
        const maxW = Math.min(360, this.screenW - 24);

        const toast = new Container({ label: `Toast:${message}` });
        const icon = new Text({ text: COLORS[type].icon, style: { fontFamily: theme.font, fontSize: 16, fontWeight: '700', fill: 0xffffff } });
        const text = new Text({
            text: message,
            style: { fontFamily: theme.font, fontSize: 15, fill: 0xffffff, wordWrap: true, wordWrapWidth: maxW - 52 },
        });
        icon.anchor.set(0.5);
        text.anchor.set(0, 0.5);
        const h = Math.max(44, text.height + 20);
        const w = Math.min(maxW, text.width + 56);
        icon.position.set(22, h / 2);
        text.position.set(40, h / 2);
        const bg = new Graphics()
            .roundRect(0, 4, w, h, 12)
            .fill({ color: 0x000000, alpha: 0.35 })
            .roundRect(0, 0, w, h, 12)
            .fill(COLORS[type].bg);
        toast.addChild(bg, icon, text);
        toast.pivot.x = w / 2;
        (toast as Container & { toastH: number }).toastH = h;

        toast.eventMode = 'static';
        toast.hitArea = new Rectangle(0, 0, w, h);
        toast.on('pointertap', () => this.dismiss(toast));

        toast.alpha = 0;
        toast.y = this.top - 20;
        this.layer.addChild(toast);
        this.toasts.unshift(toast); // newest on top
        this.relayout(true);
        tween(toast, { alpha: 1 }, 180);

        if (duration > 0) setTimeout(() => this.dismiss(toast), duration);
    }

    clear(): void {
        for (const t of [...this.toasts]) this.dismiss(t);
    }

    destroy(): void {
        this.offResize();
        this.layer.destroy({ children: true });
        this.toasts.length = 0;
    }

    private dismiss(toast: Container): void {
        const i = this.toasts.indexOf(toast);
        if (i === -1 || toast.destroyed) return;
        this.toasts.splice(i, 1);
        tween(toast, { alpha: 0, y: toast.y - 16 }, 180).done.then(() => !toast.destroyed && toast.destroy({ children: true }));
        this.relayout(true);
    }

    private relayout(animate: boolean): void {
        let y = this.top;
        for (const t of this.toasts) {
            t.x = this.screenW / 2;
            if (animate) tween(t, { y }, 200, ease.outQuad);
            else t.y = y;
            y += (t as Container & { toastH: number }).toastH + GAP;
        }
    }
}
