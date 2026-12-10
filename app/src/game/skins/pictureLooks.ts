import type { ButtonAssets, DeepPartial, ImageSkin, SkinAsset, StateLook, TextInputLook } from '../../components';

/** 9-slice edges of a picture in texture points: [left, top, right, bottom]. */
export type Slice = [number, number, number, number];

/**
 * Looks made of one framed picture each (GPT's buttons, plates and fields of a game with its own world:
 * „Руни“, „Съзвучия“; the gold skin uses `pictureButton` too). Every picture is 9-sliced and scaled to
 * fit the element (`scale: 'fit'`), so only its middle stretches and its frame keeps its proportions.
 */

/**
 * A button drawn from a picture in every state: hover lifts a little, pressed sinks, disabled fades.
 * Without `slice` the picture is stretched. `disabledContent`: the text colour when disabled – dark text
 * on a bright picture disappears once the picture fades over a dark table, so it turns light and the
 * picture greys a little instead of fading as much.
 */
export function pictureButton(texture: string, slice: Slice | undefined, content: number, disabledContent?: number): DeepPartial<ButtonAssets> {
    const background = { texture, slice, scale: slice ? ('fit' as const) : undefined };
    const look = (extra: Partial<StateLook> = {}) => ({ background, content, alpha: 1, ...extra });
    const disabled = disabledContent === undefined ? look({ alpha: 0.38 }) : look({ background: { ...background, tint: 0x8c8c8c }, content: disabledContent, alpha: 0.6 });
    const looks = { normal: look(), hover: look({ offsetY: -1 }), pressed: look({ offsetY: 2, alpha: 0.85 }), disabled };
    return { active: looks, inactive: looks };
}

/**
 * The glass buttons (AT-62, Martin's approved smoked glass with a thin warm edge; GPT's `glass/*@2x` in the gold
 * pack, 216 × 48 pt, which other packs point to): 9-sliced 18 / 16 pt from the sides and drawn at the button's
 * height, so a square button keeps the same round corners as a wide one; the scene behind shows blurred inside
 * the outline (corners ≈ 15 pt).
 */
export const GLASS_SLICE: Slice = [18, 16, 18, 16];
export const GLASS_BACKDROP = { blur: 14, radius: 15 };
/** The pack roles of the four glass states. */
export const GLASS_ROLES = { normal: 'glassNormal', selected: 'glassSelected', pressed: 'glassPressed', disabled: 'glassDisabled' } as const;
export type GlassPictures = Record<keyof typeof GLASS_ROLES, string>;

/**
 * A glass button: the plain glass (`main` = the selected glass, with its brighter edge) and `content` text;
 * pressed = the darker glass, sunk a little; disabled = the faint glass with `muted` text. Off (a toggle's
 * inactive look) = the plain glass with `offContent`.
 */
export function glassButton(pictures: GlassPictures, main: boolean, content: number, muted: number, offContent = content): DeepPartial<ButtonAssets> {
    const pane = (texture: string): ImageSkin => ({ texture, slice: GLASS_SLICE, scale: 'height', backdrop: GLASS_BACKDROP });
    const looks = (rest: string, text: number): Record<'normal' | 'hover' | 'pressed' | 'disabled', StateLook> => ({
        normal: { background: pane(rest), content: text, alpha: 1 },
        hover: { background: pane(rest), content: text, offsetY: -1, alpha: 1 },
        pressed: { background: pane(pictures.pressed), content: text, offsetY: 1, alpha: 1 },
        disabled: { background: pane(pictures.disabled), content: muted, alpha: 1 },
    });
    return { active: looks(main ? pictures.selected : pictures.normal, content), inactive: looks(pictures.normal, offContent) };
}

/** A framed picture as a background (plates, banners, dialogs, panels), scaled to fit; a number `scale` draws it at that scale, `tint` colours it. */
export function picturePlate(texture: string, slice: Slice, options: { scale?: number | 'fit'; tint?: number } = {}): SkinAsset {
    return { texture, slice, scale: options.scale ?? 'fit', tint: options.tint };
}

/** A text field from one picture: a little dimmer at rest, full when hovered / focused, faded when disabled, reddish on an error. */
export function pictureField(texture: string, slice: Slice, text: number, muted: number): DeepPartial<Record<TextInputLook, StateLook>> {
    const look = (tint: number, content = text, alpha = 1) => ({ background: { texture, slice, scale: 'fit' as const, tint }, content, alpha });
    return { normal: look(0xd6d0ee), hover: look(0xeae6fa), focused: look(0xffffff), disabled: look(0xb0aac8, muted, 0.7), error: look(0xffb4a8) };
}
