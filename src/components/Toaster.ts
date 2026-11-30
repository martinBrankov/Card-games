import { Container, Rectangle } from 'pixi.js';
import { Label, Panel, ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export type ToastType = 'info' | 'success' | 'warning' | 'error';

export interface ToastRequest {
    message: string;
    type?: ToastType;
    /** ms; 0 = until tapped. */
    duration?: number;
}

export interface ToasterConfig {
    /** Distance from the top. */
    top: number;
    maxWidth: number;
    duration: number;
    assets: { colors: Record<ToastType, number>; icons: Record<ToastType, string> };
}

export interface ToasterCommands {
    show: ToastRequest;
    clear: void;
    setScreen: { width: number; height: number };
}

export interface ToasterOutput {
    dismiss: string;
}

const DEFAULTS: ToasterConfig = {
    top: 12,
    maxWidth: 360,
    duration: 2600,
    assets: {
        colors: { info: 0x2a3a4c, success: 0x1f6f3b, warning: 0x8a5a00, error: 0x9b2226 },
        icons: { info: 'ℹ', success: '✓', warning: '!', error: '✕' },
    },
};

const GAP = 8;

interface Toast {
    view: Container;
    height: number;
    message: string;
}

/** Short messages that slide in at the top and go away by themselves. Tap one to dismiss it. */
export class Toaster extends Component<ToasterConfig, ToasterCommands, ToasterOutput> {
    private readonly toasts: Toast[] = [];
    private screenW = 360;

    constructor(settings?: Settings<ToasterConfig>, context?: ComponentContext) {
        super('Toaster', DEFAULTS, settings, context);
        this.onCommand('show', (req) => this.show(req));
        this.onCommand('clear', () => [...this.toasts].forEach((t) => this.dismiss(t)));
        this.onCommand('setScreen', ({ width }) => {
            this.screenW = width;
            this.arrange(false);
        });
    }

    protected render(): void {
        this.arrange(false);
    }

    private show(req: ToastRequest): void {
        const toast = this.createToast(req);
        this.toasts.unshift(toast); // newest on top
        this.addChild(toast.view);
        toast.view.alpha = 0;
        toast.view.y = this.config.top - 20;
        this.arrange(true);
        tween<Container>(toast.view, { alpha: 1 }, 180);
        const duration = req.duration ?? this.config.duration;
        if (duration > 0) setTimeout(() => this.dismiss(toast), duration);
    }

    private createToast(req: ToastRequest): Toast {
        const type = req.type ?? 'info';
        const maxW = Math.min(this.config.maxWidth, this.screenW - 24);
        const text = this.make(Label, { texts: { text: req.message }, size: 15, color: 0xffffff, wrapWidth: maxW - 52, anchorY: 0.5 });
        const icon = this.make(Label, { texts: { text: this.config.assets.icons[type] }, size: 16, weight: '700', color: 0xffffff, anchorX: 0.5, anchorY: 0.5 });
        const h = Math.max(44, text.layoutHeight + 20);
        const w = Math.min(maxW, text.layoutWidth + 56);
        const bg = this.make(Panel, { width: w, height: h, background: { fill: this.config.assets.colors[type], radius: 12, shadow: true } });
        icon.position.set(22, h / 2);
        text.position.set(40, h / 2);

        const view = new Container({ label: `Toast:${req.message}` });
        view.addChild(bg, icon, text);
        view.pivot.x = w / 2;
        view.eventMode = 'static';
        view.hitArea = new Rectangle(0, 0, w, h);
        const toast: Toast = { view, height: h, message: req.message };
        view.on('pointertap', () => this.dismiss(toast));
        return toast;
    }

    private dismiss(toast: Toast): void {
        const i = this.toasts.indexOf(toast);
        if (i === -1 || toast.view.destroyed) return;
        this.toasts.splice(i, 1);
        tween<Container>(toast.view, { alpha: 0, y: toast.view.y - 16 }, 180).done.then(() => !toast.view.destroyed && toast.view.destroy({ children: true }));
        this.arrange(true);
        this.notify('dismiss', toast.message);
    }

    private arrange(animate: boolean): void {
        let y = this.config.top;
        for (const t of this.toasts) {
            t.view.x = this.screenW / 2;
            if (animate) tween<Container>(t.view, { y }, 200, ease.outQuad);
            else t.view.y = y;
            y += t.height + GAP;
        }
    }
}
