import { cardTheme } from '../elements/base/cardTheme';
import { glass as frosted } from '../../../shared/gameSkin';
import { glassFace, ink } from '../elements/base/glass';
import { shadeHint } from './base/hint';
import { Graphics, type Container } from 'pixi.js';
import { Label, Panel, ease, tween, type FontKind, type Settings, type SkinAsset } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export type BannerTone = 'info' | 'success' | 'warning' | 'danger';

export interface BannerMessage {
    title: string;
    subtitle?: string;
    tone?: BannerTone;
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
    private readonly shade = new Graphics();
    private readonly panel: Panel;
    private readonly title: Label;
    private readonly subtitle: Label;
    private message: BannerMessage | null = null;

    constructor(settings?: Settings<BannerConfig>, context?: ComponentContext) {
        super('Banner', DEFAULTS, settings, context);
        this.panel = this.make(Panel, { width: this.config.width, height: this.config.height });
        const { textColor: color, font } = this.config;
        this.title = this.make(Label, { size: 30, weight: '800', anchorX: 0.5, anchorY: 0.5, color, font });
        this.subtitle = this.make(Label, { size: 17, weight: '600', anchorX: 0.5, anchorY: 0.5, color, font });
        this.addChild(this.panel, this.shade, this.title, this.subtitle);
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
        this.message = message;
        this.render();
        this.visible = true;
        this.alpha = 0;
        tween<Container>(this, { alpha: 1 }, POP_MS * 0.6);
        // Keep the layout's scale for short notices. Only two-line results pop.
        if (message.subtitle) {
            this.scale.set(0.6);
            tween(this.scale, { x: 1, y: 1 }, POP_MS, ease.outBack);
        }
        this.notify('shown', message);
    }

    private hide(): void {
        if (!this.message) return;
        this.message = null;
        tween<Container>(this, { alpha: 0 }, HIDE_MS).done.then(() => {
            if (this.destroyed || this.message) return;
            this.visible = false;
            this.notify('hidden');
        });
    }

    protected render(): void {
        const { width, height } = this.config;
        const message = this.message;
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
        this.shade.visible = !hasSubtitle || (message?.tone ?? 'info') === 'info';
        this.panel.visible = !this.shade.visible;
        if (frosted || cardTheme) {
            const color = cardTheme ? 0xffda8b : this.shade.visible ? ink : this.config.textColor;
            this.tell(this.title, 'setColor', color);
            this.tell(this.subtitle, 'setColor', color);
            const w = Math.min(width, Math.max(this.title.width, this.subtitle.width) + 26);
            const h = hasSubtitle ? 78 : this.title.height + 14;
            if (cardTheme) {
                this.shade.clear().roundRect(-w/2,-h/2,w,h,14).fill({ color: cardTheme.palette.panel, alpha: .86 })
                    .stroke({ color: 0xffda8b, alpha: .3, width: 1 });
            } else glassFace(this.shade.clear(), -w / 2, -h / 2, w, h);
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
