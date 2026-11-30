import { Container, Graphics, NineSliceSprite, Texture } from 'pixi.js';
import type { AssetResolver } from './context';

/** Background drawn with vector graphics (no image needed). */
export interface DrawnSkin {
    fill: number;
    fillAlpha?: number;
    border?: number;
    borderWidth?: number;
    /** Corner radius. Default: the element's own default. */
    radius?: number;
    /** Soft drop shadow. */
    shadow?: boolean;
}

/** Background from an image asset. With `slice` it is 9-sliced, so corners don't stretch. */
export interface ImageSkin {
    /** Asset alias / URL (loaded with Pixi Assets) or a Texture. */
    texture: string | Texture;
    /** 9-slice borders in px: [left, top, right, bottom]. */
    slice?: [number, number, number, number];
    tint?: number;
}

/** A background asset: drawn, image, or just an asset alias / URL (= image, stretched). */
export type SkinAsset = DrawnSkin | ImageSkin | string;

/** The complete look of one state of an element. */
export interface StateLook {
    background: SkinAsset;
    /** Color for the content (text, icon). */
    content: number;
    /** Vertical push in px (e.g. pressed). */
    offsetY?: number;
    alpha?: number;
}

/** Looks per state, e.g. `{ normal, hover, pressed, disabled }`. */
export type StateLooks<S extends string> = Record<S, StateLook>;

function isImageSkin(s: SkinAsset): s is ImageSkin | string {
    return typeof s === 'string' || 'texture' in s;
}

/**
 * Draws a SkinAsset at a given size. Reuses its Graphics / sprite between redraws.
 * Image assets that can't be resolved fall back to `fallback`.
 */
export class SkinView extends Container {
    private readonly graphics = new Graphics();
    private sprite: NineSliceSprite | null = null;

    constructor(private readonly assets: AssetResolver) {
        super({ label: 'skin' });
        this.addChild(this.graphics);
    }

    draw(skin: SkinAsset, width: number, height: number, defaultRadius: number, fallback?: DrawnSkin): void {
        if (isImageSkin(skin)) {
            const texture = this.resolve(skin);
            if (texture) {
                this.drawImage(texture, typeof skin === 'string' ? undefined : skin, width, height);
                return;
            }
            if (!fallback) return this.clear();
            skin = fallback;
        }
        this.drawShape(skin, width, height, defaultRadius);
    }

    clear(): void {
        this.graphics.clear();
        if (this.sprite) this.sprite.visible = false;
    }

    private resolve(skin: ImageSkin | string): Texture | null {
        const ref = typeof skin === 'string' ? skin : skin.texture;
        return ref instanceof Texture ? ref : this.assets.texture(ref);
    }

    private drawImage(texture: Texture, skin: ImageSkin | undefined, width: number, height: number): void {
        this.graphics.clear();
        const [left, top, right, bottom] = skin?.slice ?? [0, 0, 0, 0];
        if (!this.sprite) {
            this.sprite = new NineSliceSprite({ texture, leftWidth: left, topHeight: top, rightWidth: right, bottomHeight: bottom });
            this.addChild(this.sprite);
        }
        const s = this.sprite;
        s.texture = texture;
        s.leftWidth = left;
        s.topHeight = top;
        s.rightWidth = right;
        s.bottomHeight = bottom;
        s.width = width;
        s.height = height;
        s.tint = skin?.tint ?? 0xffffff;
        s.visible = true;
    }

    private drawShape(skin: DrawnSkin, width: number, height: number, defaultRadius: number): void {
        if (this.sprite) this.sprite.visible = false;
        const r = Math.min(skin.radius ?? defaultRadius, height / 2, width / 2);
        const g = this.graphics.clear();
        if (skin.shadow) g.roundRect(0, 4, width, height, r).fill({ color: 0x000000, alpha: 0.35 });
        g.roundRect(0, 0, width, height, r).fill({ color: skin.fill, alpha: skin.fillAlpha ?? 1 });
        if (skin.border !== undefined && skin.borderWidth) {
            g.roundRect(0, 0, width, height, r).stroke({ width: skin.borderWidth, color: skin.border, alignment: 1 });
        }
    }
}
