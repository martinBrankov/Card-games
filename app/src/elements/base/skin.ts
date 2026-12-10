import { Container, Graphics, NineSliceSprite, Texture } from 'pixi.js';
import { BackdropBlur } from './backdropBlur';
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
    /** 9-slice borders in the texture's own units (points; an @2x file has half as many as pixels): [left, top, right, bottom]. */
    slice?: [number, number, number, number];
    /**
     * Size of the 9-sliced picture's corners and frame:
     *   1 (default)  the picture's own size; Pixi shrinks the corners only when they don't fit;
     *   a number     drawn at that scale;
     *   'fit'        the whole picture is scaled down to fit the element (never up), so only its middle
     *                stretches and its frame keeps its proportions. For framed buttons and plates that
     *                were drawn bigger than they are shown.
     *   'height'     the picture's height becomes the element's (up or down): its corners and frame grow and
     *                shrink with the element, the same on a wide button and a square one (the glass buttons).
     */
    scale?: number | 'fit' | 'height';
    tint?: number;
    /**
     * Frosted glass: what is behind the element shows blurred inside its rounded outline before the picture is
     * drawn over it. `blur` = how far it blurs, px; `radius` = the outline's corner radius in the picture's own
     * units (it scales with the picture).
     */
    backdrop?: { blur: number; radius: number };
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

/** The scale a 9-sliced picture is drawn at (see `ImageSkin.scale`). */
export function pictureScale(scale: ImageSkin['scale'], texture: Texture, width: number, height: number): number {
    if (scale === 'fit') return Math.min(1, height / texture.height, width / texture.width);
    if (scale === 'height') return height / texture.height;
    return scale && scale > 0 ? scale : 1;
}

/**
 * Draws a SkinAsset at a given size. Reuses its Graphics / sprite between redraws.
 * Image assets that can't be resolved fall back to `fallback`.
 */
export class SkinView extends Container {
    private readonly graphics = new Graphics();
    private sprite: NineSliceSprite | null = null;
    private blur: BackdropBlur | null = null;
    private blurReach = 0;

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
        if (this.blur) this.blur.visible = false;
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
        const k = skin?.slice ? pictureScale(skin.scale, texture, width, height) : 1;
        s.texture = texture;
        s.leftWidth = left;
        s.topHeight = top;
        s.rightWidth = right;
        s.bottomHeight = bottom;
        s.scale.set(k);
        s.setSize(width / k, height / k);
        s.tint = skin?.tint ?? 0xffffff;
        s.visible = true;
        this.drawBackdrop(skin?.backdrop, width, height, k);
    }

    /** The blurred scene under a glass picture (behind the sprite), or none. */
    private drawBackdrop(backdrop: ImageSkin['backdrop'], width: number, height: number, k: number): void {
        if (!backdrop) {
            if (this.blur) this.blur.visible = false;
            return;
        }
        if (!this.blur || this.blurReach !== backdrop.blur) {
            this.blur?.destroy();
            this.blur = new BackdropBlur(backdrop.blur);
            this.blurReach = backdrop.blur;
            this.addChildAt(this.blur, 0);
        }
        this.blur.setShape(width, height, backdrop.radius * k);
        this.blur.visible = true;
    }

    private drawShape(skin: DrawnSkin, width: number, height: number, defaultRadius: number): void {
        if (this.sprite) this.sprite.visible = false;
        if (this.blur) this.blur.visible = false;
        const r = Math.min(skin.radius ?? defaultRadius, height / 2, width / 2);
        const g = this.graphics.clear();
        if (skin.shadow) g.roundRect(0, 4, width, height, r).fill({ color: 0x000000, alpha: 0.35 });
        g.roundRect(0, 0, width, height, r).fill({ color: skin.fill, alpha: skin.fillAlpha ?? 1 });
        if (skin.border !== undefined && skin.borderWidth) {
            g.roundRect(0, 0, width, height, r).stroke({ width: skin.borderWidth, color: skin.border, alignment: 1 });
        }
    }
}
