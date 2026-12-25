import { glassFace, glassDialog } from './base/glass';
import { Graphics, Rectangle } from 'pixi.js';
import { Element, type Settings } from './base/Element';
import type { ElementContext } from './base/context';
import { SkinView, type SkinAsset } from './base/skin';

export interface PanelConfig {
    width: number;
    height: number;
    /** Background asset (drawn or image). null = theme panel. */
    background: SkinAsset | null;
    /** Catch taps so they don't fall through to what's behind. */
    blocksInput: boolean;
    /** A panel serving as an interactive control. */
    control?: boolean;
    /** Smoke improves contrast on busy content. Illustrated frames the current adventure's panorama. */
    dialog?: 'auto' | 'smoke' | 'illustrated';
    /**
     * Under the card theme (the Emerald tables) a plate becomes the palette's panel. False: a picture that belongs to
     * a game's board (a framed chart, a tray) and stays as drawn.
     */
    themed?: boolean;
}

export interface PanelCommands {
    setSize: { width: number; height: number };
    setBackground: SkinAsset | null;
}

export type PanelOutput = object;

const DEFAULTS: PanelConfig = { width: 200, height: 120, background: null, blocksInput: false };

/** A rectangle background (box, card, window). Put other elements on top of it. */
export class Panel extends Element<PanelConfig, PanelCommands, PanelOutput> {
    private readonly skin: SkinView;
    private pane?: Graphics;

    constructor(settings?: Settings<PanelConfig>, context?: ElementContext) {
        super('Panel', DEFAULTS, settings, context);
        this.skin = new SkinView(this.context.assets);
        this.addChild(this.skin);
        this.onCommand('setSize', (s) => this.configure(s));
        this.onCommand('setBackground', (background) => this.setBackground(background));
        this.render();
    }

    /** Replaces the background (no merging: an image and a drawn skin don't mix). */
    private setBackground(background: SkinAsset | null): void {
        this.config = { ...this.config, background };
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.height;
    }

    protected render(): void {
        const { width, height, background, blocksInput } = this.config;
        const theme = this.context.theme;
        const fallback = { fill: theme.panel, border: theme.border, borderWidth: 1.5, radius: 14 };
        if (this.uiLook.table && this.config.themed !== false && (!background || this.config.dialog || this.config.control || (background && typeof background !== 'string' && 'texture' in background && background.slice))) {
            const dialog = !!this.config.dialog;
            const adventure = dialog && this.uiLook.table.palette.adventure;
            const panorama = this.config.dialog === 'illustrated' && this.uiLook.table.adventure?.panorama;
            const radius = dialog ? 26 : 14;
            this.skin.drawShape({
                fill: this.uiLook.table.palette.panel, fillAlpha: dialog ? 1 : .8,
                border: adventure ? 0xffda88 : dialog ? 0xe6d39d : this.uiLook.table.adventure ? 0xefbb5f : 0x786c54,
                borderAlpha: adventure ? .92 : dialog ? .33 : this.uiLook.table.adventure ? .85 : 1,
                borderWidth: panorama ? 0 : adventure ? 1.5 : 1, radius, shadow: dialog,
            }, width, height, 14, dialog ? this.uiLook.table.dialog : undefined);
            this.pane?.clear();
            if (panorama) {
                // Clip in panel coordinates, then outline the art so bright corners cannot hide the gold.
                const frame = this.pane ??= this.addChild(new Graphics());
                frame.roundRect(0, 0, width, width / 2, radius).fill({ texture: panorama, textureSpace: 'local' });
                frame.roundRect(0, 0, width, height, radius).stroke({ width: 4.5, color: this.uiLook.table.palette.dark, alpha: .9 });
                frame.roundRect(0, 0, width, height, radius).stroke({ width: 2, color: 0xffda88 });
            }
        } else if (this.uiLook.glass && (this.config.control || this.config.dialog)) {
            this.skin.visible = false;
            if (!this.pane) {
                this.pane = this.addChild(new Graphics());
            }
            if (this.config.dialog) glassDialog(this.pane, this.frost, 0, 0, width, height, this.config.dialog === 'smoke' ? 'smoke' : undefined);
            else glassFace(this.pane.clear(), this.frost, 0, 0, width, height);
        } else {
            if (this.pane) this.pane.clear();
            this.skin.visible = true;
            this.skin.draw(background ?? fallback, width, height, 14, fallback);
        }
        this.eventMode = blocksInput ? 'static' : 'passive';
        this.hitArea = blocksInput ? new Rectangle(0, 0, width, height) : null;
    }
}
