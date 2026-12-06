/**
 * Banner pictures of one game and the choice of the picture for a tile.
 *
 * Every game may have up to five pictures (`lobby/banners/<id>-<kind>.webp`): `wide` 3:2, `tall` 2:3,
 * `square` 1:1, `panorama` 2:1 (long horizontal) and `tower` 1:2 (long vertical). A tile of any size shows the picture whose shape is closest to its own, cropped to
 * cover it (the GPT prompt keeps the subject in the middle for that). No picture → a drawn placeholder.
 */

export type BannerKind = 'wide' | 'tall' | 'square' | 'panorama' | 'tower';

/** Width / height of each kind of picture. */
export const BANNER_ASPECT: Record<BannerKind, number> = { wide: 3 / 2, tall: 2 / 3, square: 1, panorama: 2, tower: 1 / 2 };

/** The pictures a game has: kind → URL, and its logo (`<id>-logo.webp`: the name in a crest, transparent). */
export type BannerSet = Partial<Record<BannerKind | 'logo', string>>;

/** Game id → its pictures (`__BANNERS__`, written by `lobby/build.mjs` from the files in `lobby/banners/`). */
export type BannerManifest = Record<string, BannerSet>;

/** The picture for a tile of this width / height (px), or null when the game has none yet. */
export function pickBanner(set: BannerSet | undefined, aspect: number): { kind: BannerKind; url: string } | null {
    let best: { kind: BannerKind; url: string; cost: number } | null = null;
    for (const kind of Object.keys(BANNER_ASPECT) as BannerKind[]) {
        const url = set?.[kind];
        if (!url) continue;
        const cost = Math.abs(Math.log(aspect / BANNER_ASPECT[kind]));
        if (!best || cost < best.cost - 1e-9) best = { kind, url, cost }; // a tie keeps the earlier kind (wide)
    }
    return best && { kind: best.kind, url: best.url };
}
