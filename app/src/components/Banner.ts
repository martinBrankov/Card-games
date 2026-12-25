import { glassFace } from '../elements/base/glass';
import { shadeHint } from './base/hint';
import { Graphics, Container, Sprite } from 'pixi.js';
import { Label, Panel, ease, tween, type TweenHandle, type FontKind, type Settings, type SkinAsset } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export type BannerTone = 'info' | 'success' | 'warning' | 'danger';

export interface BannerMessage {
    title: string;
    subtitle?: string;
    /** Optional breakdown between the result heading and the highlighted total. */
    details?: string[];
    tone?: BannerTone;
    /** Override the default result treatment for a single-line score or a temporary notice. */
    result?: boolean;
}

export interface BannerConfig {
    width: number;
    height: number;
    /** Background per tone (drawn or image). Missing tones use the theme colors. */
    assets: Partial<Record<BannerTone, SkinAsset>>;
    textColor: number;
    font: FontKind;
}

export interface BannerCommands {
    show: BannerMessage;
    hide: void;
    setWidth: number;
}

export interface BannerOutput {
    shown: BannerMessage;
    hidden: void;
}

const DEFAULTS: BannerConfig = { width: 320, height: 92, assets: {}, textColor: 0xffffff, font: 'ui' };

const POP_MS = 260;
const TEXT_PADDING = 18;
const HIDE_MS = 180;

/** A big centered message (“Печелиш!”, “Изгоря”). Hidden until `show`. Origin = center. */
export class Banner extends Component<BannerConfig, BannerCommands, BannerOutput> {
    private readonly surface: Container = this.uiLook.table ? this.addChild(new Container()) : this;
    private readonly mark = this.uiLook.table ? new Sprite(this.uiLook.table.mark) : null;
    private fade?: TweenHandle;
    private zoom?: TweenHandle;
    private readonly shade = new Graphics();
    private readonly panel: Panel;
    private readonly title: Label;
    private readonly subtitle: Label;
    private breakdown?: Label;
    private message: BannerMessage | null = null;

    constructor(settings?: Settings<BannerConfig>, context?: ComponentContext) {
        super('Banner', DEFAULTS, settings, context);
        this.panel = this.make(Panel, { width: this.config.width, height: this.config.height });
        const { textColor: color, font } = this.config;
        this.title = this.make(Label, { size: 30, weight: '800', anchorX: 0.5, anchorY: 0.5, color, font });
        this.subtitle = this.make(Label, { size: 17, weight: '600', anchorX: 0.5, anchorY: 0.5, color, font });
        this.surface.addChild(this.panel, this.shade, this.title, this.subtitle);
        if (this.mark) {
            this.mark.anchor.set(.5);
            this.mark.setSize(40,40);
            this.surface.addChild(this.mark);
        }
        this.eventMode = 'none';
        this.visible = false;

        this.onCommand('show', (message) => this.show(message));
        this.onCommand('hide', () => this.hide());
        this.onCommand('setWidth', (width) => this.configure({ width }));
        this.render();
    }

    get isShown(): boolean {
        return this.message !== null;
    }

    private show(message: BannerMessage): void {
        this.fade?.stop();
        this.zoom?.stop();
        this.message = message;
        this.render();
        this.visible = true;
        this.alpha = 0;
        this.fade = tween<Container>(this, { alpha: 1 }, POP_MS * 0.6);
        // The layout owns the outer scale. Only animate the panel on themed tables.
        if (this.uiLook.table) {
            this.surface.scale.set(this.mark?.visible ? .94 : 1);
            if (this.mark?.visible) this.zoom = tween(this.surface.scale, { x: 1, y: 1 }, 180, ease.outQuad);
        } else if (message.subtitle) {
            this.scale.set(0.6);
            tween(this.scale, { x: 1, y: 1 }, POP_MS, ease.outBack);
        }
        this.notify('shown', message);
    }

    private hide(): void {
        if (!this.message) return;
        this.message = null;
        this.fade?.stop();
        const fade = this.fade = tween<Container>(this, { alpha: 0 }, HIDE_MS);
        fade.done.then(() => {
            if (this.destroyed || this.message || fade !== this.fade) return;
            this.visible = false;
            this.notify('hidden');
        });
    }

    private drawResult(message: BannerMessage, mark: Sprite): void {
        const { width } = this.config;
        const wrapWidth = width - 44;
        this.title.configure({
            texts: { text: message.title }, font: 'serif', weight: '700', size: 26,
            color: 0xfffdf3, align: 'center', wrapWidth,
        });
        this.subtitle.configure({
            texts: { text: message.subtitle ?? '' }, font: 'ui', weight: '700',
            size: message.subtitle?.includes('\n') ? 16 : 18, color: 0xffda8b, align: 'center', wrapWidth,
        });
        this.title.scale.set(1);
        this.subtitle.scale.set(1);
        this.subtitle.visible = !!message.subtitle;
        let rule = 78 + this.title.layoutHeight + 14;
        const detailY = rule;
        const details = message.details;
        if (details?.length) {
            this.breakdown ??= this.surface.addChild(this.make(Label, {
                size: 16, weight: '600', align: 'center', color: 0xe0ede6, anchorX: .5,
            }));
            this.breakdown.configure({ texts: { text: details.join('\n') }, wrapWidth });
            this.breakdown.visible = true;
            rule += this.breakdown.layoutHeight + 14;
        }
        const height = rule + (message.subtitle ? 14 + this.subtitle.layoutHeight + 24 : 10);
        const top = -height/2;
        this.panel.visible = mark.visible = true;
        this.panel.configure({ width, height, dialog: 'auto' });
        this.panel.position.set(-width/2, top);
        mark.position.set(0, top + 46);
        if (this.breakdown) this.breakdown.position.set(0, top + detailY);
        this.title.position.set(0, top + 78 + this.title.layoutHeight/2);
        this.shade.visible = this.subtitle.visible;
        this.shade.clear().moveTo(-wrapWidth/2, top + rule).lineTo(wrapWidth/2, top + rule)
            .stroke({ color: 0xe6d39d, width: 1, alpha: .25 });
        this.subtitle.position.set(0, top + rule + 14 + this.subtitle.layoutHeight/2);
    }

    protected render(): void {
        const { width, height } = this.config;
        const message = this.message;
        if (this.breakdown) this.breakdown.visible = false;
        if (this.mark) {
            if (message && (message.result ?? !!(message.subtitle && message.tone))) {
                this.drawResult(message, this.mark);
                return;
            }
            this.mark.visible = false;
            this.title.configure({ font: this.config.font, wrapWidth: 0 });
            this.subtitle.configure({ font: this.config.font, size: 17, weight: '600', wrapWidth: 0 });
        }
        this.tell(this.panel, 'setSize', { width, height });
        this.tell(this.panel, 'setBackground', this.background(message?.tone ?? 'info'));
        this.panel.position.set(-width / 2, -height / 2);

        const hasSubtitle = Boolean(message?.subtitle);
        this.title.configure({
            texts: { text: message?.title ?? '' },
            size: hasSubtitle ? 30 : 18,
            weight: hasSubtitle ? '800' : '700',
        });
        this.tell(this.subtitle, 'setText', message?.subtitle ?? '');
        this.title.position.set(0, hasSubtitle ? -13 : 0);
        this.subtitle.position.set(0, 22);
        this.subtitle.visible = hasSubtitle;
        this.fitWidth(this.title, width);
        this.fitWidth(this.subtitle, width);
        this.shade.visible = !!this.mark || !hasSubtitle || (message?.tone ?? 'info') === 'info';
        this.panel.visible = !this.shade.visible;
        if (this.uiLook.glass || this.uiLook.table) {
            const color = this.uiLook.table ? 0xffda8b : this.shade.visible ? this.frost.ink : this.config.textColor;
            this.tell(this.title, 'setColor', color);
            this.tell(this.subtitle, 'setColor', color);
            const w = Math.min(width, Math.max(this.title.width, this.subtitle.width) + 26);
            const h = hasSubtitle ? 78 : this.title.height + 14;
            if (this.uiLook.table) {
                this.shade.clear().roundRect(-w/2,-h/2,w,h,14).fill({ color: this.uiLook.table.palette.panel, alpha: .86 })
                    .stroke({ color: 0xefbb5f, alpha: this.uiLook.table.adventure ? .85 : .3, width: 1.2 });
            } else glassFace(this.shade.clear(), this.frost, -w / 2, -h / 2, w, h);
        } else if (this.shade.visible) shadeHint(this.shade, 0, 0, Math.max(this.title.width, this.subtitle.width), hasSubtitle ? 62 : this.title.height);
    }

    /** Long texts shrink to stay inside the banner. */
    private fitWidth(label: Label, width: number): void {
        label.scale.set(1);
        const room = width - TEXT_PADDING * 2;
        if (label.width > room) label.scale.set(room / label.width);
    }

    private background(tone: BannerTone): SkinAsset {
        const own = this.config.assets[tone];
        if (own) return own;
        const theme = this.context.theme;
        const fill = { info: theme.info, success: theme.success, warning: theme.warning, danger: theme.danger }[tone];
        return { fill, fillAlpha: 0.94, radius: 18, shadow: true, border: 0xffffff, borderWidth: 2 };
    }
}
