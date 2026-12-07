import { NineSliceSprite, Sprite, type Texture } from 'pixi.js';

/**
 * Where the play area of a board picture is: the fraction of the picture's width (left, right) and
 * height (top, bottom) outside it – the frame, measured on the picture. All 0 = the play area is the whole picture.
 */
export interface PictureInset {
    left: number;
    top: number;
    right: number;
    bottom: number;
}

export const NO_INSET: PictureInset = { left: 0, top: 0, right: 0, bottom: 0 };

/** The same inset on every side. */
export function evenInset(fraction: number): PictureInset {
    return { left: fraction, top: fraction, right: fraction, bottom: fraction };
}

/** Size of a board picture around a play area of `width` × `height` px, and where the play area starts in it. */
export function aroundPlayArea(width: number, height: number, inset: PictureInset): { width: number; height: number; x: number; y: number } {
    const w = width / (1 - inset.left - inset.right);
    const h = height / (1 - inset.top - inset.bottom);
    return { width: w, height: h, x: w * inset.left, y: h * inset.top };
}

/** A sprite of `texture` centred on (0, 0) and fitted inside a `width` × `height` box (shape kept). */
export function pieceSprite(texture: Texture, width: number, height = width): Sprite {
    const sprite = new Sprite(texture);
    sprite.anchor.set(0.5);
    fitInside(sprite, width, height);
    return sprite;
}

/** Scales a sprite to fit inside `width` × `height`, keeping its shape. */
export function fitInside(sprite: Sprite, width: number, height = width): void {
    const { width: tw, height: th } = sprite.texture;
    const scale = Math.min(width / tw, height / th);
    sprite.scale.set(scale);
}

/**
 * A framed picture (a tray) stretched to any `width` × `height` by nine-slice: the corners keep their
 * shape. `edge` = the frame in the texture (its units), `border` = how thick the frame is drawn, px.
 */
export function framePicture(texture: Texture, width: number, height: number, edge: number, border: number): NineSliceSprite {
    const scale = border / edge;
    const frame = new NineSliceSprite({ texture, leftWidth: edge, topHeight: edge, rightWidth: edge, bottomHeight: edge });
    frame.width = width / scale;
    frame.height = height / scale;
    frame.scale.set(scale);
    return frame;
}
