import type { ButtonAssets, DeepPartial, SkinAsset, StateLook, TextInputLook } from '../../components';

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

/** A framed picture as a background (plates, banners, dialogs, panels), scaled to fit; a number `scale` draws it at that scale, `tint` colours it. */
export function picturePlate(texture: string, slice: Slice, options: { scale?: number | 'fit'; tint?: number } = {}): SkinAsset {
    return { texture, slice, scale: options.scale ?? 'fit', tint: options.tint };
}

/** A text field from one picture: a little dimmer at rest, full when hovered / focused, faded when disabled, reddish on an error. */
export function pictureField(texture: string, slice: Slice, text: number, muted: number): DeepPartial<Record<TextInputLook, StateLook>> {
    const look = (tint: number, content = text, alpha = 1) => ({ background: { texture, slice, scale: 'fit' as const, tint }, content, alpha });
    return { normal: look(0xd6d0ee), hover: look(0xeae6fa), focused: look(0xffffff), disabled: look(0xb0aac8, muted, 0.7), error: look(0xffb4a8) };
}
