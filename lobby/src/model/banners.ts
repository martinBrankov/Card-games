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

/**
 * A banner picture or another of the lobby's pictures: `logo` (a game's crest, the lobby's title), `front`
 * (the objects in front of a header scene, 2:1, transparent), `spark` (the header's glint) and `divider` (the
 * gold ornament under the header).
 */
export type PictureKind = BannerKind | 'logo' | 'front' | 'spark' | 'divider' | 'coin';

/**
 * The pictures a game has: kind → URL, its logo (`<id>-logo.webp`: the name in a crest, transparent)
 * and their half-size copies (`small`, from `lobby/banners/small/`).
 */
export type BannerSet = Partial<Record<PictureKind, string>> & { small?: Partial<Record<PictureKind, string>> };

/** Size of each kind of full picture (px, as the GPT prompt asks); a small copy is half of it each way. */
export const FULL_SIZE: Record<PictureKind, [number, number]> = {
    wide: [1536, 1024],
    tall: [1024, 1536],
    square: [1024, 1024],
    panorama: [2048, 1024],
    tower: [1024, 2048],
    logo: [960, 640],
    front: [2048, 1024],
    spark: [256, 256],
    coin: [256, 256],
    divider: [2048, 256],
};

/** Denser screens count as this many device px per CSS px for pictures: sharper is not visible in a painting, but costs decoding time and memory. */
export const MAX_PICTURE_DPR = 2;
/** How much a small copy may be enlarged before the full picture is taken. */
const SMALL_STRETCH = 1.15;

/**
 * The URL of a picture for a box of `width` × `height` CSS px: the small copy when it is sharp enough at
 * this screen density (`cover` = the picture fills the box and is cropped, `contain` = it fits inside),
 * else the full picture; null when the game has no such picture.
 */
export function pictureUrl(set: BannerSet | undefined, kind: PictureKind, width: number, height: number, dpr = 1, fit: 'cover' | 'contain' = 'cover'): string | null {
    const full = set?.[kind] ?? null;
    const small = set?.small?.[kind];
    if (!full || !small) return full;
    const density = Math.min(MAX_PICTURE_DPR, Math.max(1, dpr));
    const [w, h] = FULL_SIZE[kind];
    const sx = (width * density) / (w / 2);
    const sy = (height * density) / (h / 2);
    const stretch = fit === 'cover' ? Math.max(sx, sy) : Math.min(sx, sy);
    return stretch <= SMALL_STRETCH ? small : full;
}

/** Game id → its pictures (`__BANNERS__`, written by `lobby/build.mjs` from the files in `lobby/banners/`). */
export type BannerManifest = Record<string, BannerSet>;

/** Game id → kind → the picture at 16 px (WebP, base64), shown blurred until the real one is there. */
export type BlurManifest = Record<string, Partial<Record<PictureKind, string>>>;

/** CSS background with the blurred preview of a banner; empty when there is none. */
export function blurBackground(blur: string | undefined, focus?: string | null): string {
    return blur ? `url("data:image/webp;base64,${blur}") ${focus || 'center'} / cover no-repeat` : '';
}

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
