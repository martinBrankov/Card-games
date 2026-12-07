/**
 * The scenes of the lobby's header (`header` in `lobby/data/lobby.json`): pictures in the theme that take
 * turns behind the title, each coming in with its own transition.
 *
 * A scene's pictures are `lobby/banners/header-<scene id>-panorama.webp` (the scene, 2:1, opaque) and
 * `header-<scene id>-front.webp` (the objects in front of it, same canvas, transparent: they fly in and
 * float). Until a scene has its own picture it borrows the panorama of `fallback` (`section-cards` = the
 * background of the „Карти“ section); a scene with neither is left out.
 *
 * Each scene stands for a kind of games (`kind`, default its id): the header shows the scene of the kind
 * of the game in „Препоръчани“ (`sceneForKind`), the first scene for a kind without one. Pure – tested in `lobby/tests`.
 */
import type { BannerManifest, BannerSet } from './banners';

/** How a scene comes in: a golden circle opening from the title, 3D slats turning, a slanted beam of light wiping across, a zoom through. */
export const HEADER_TRANSITIONS = ['iris', 'blinds', 'sweep', 'zoom'] as const;
export type HeaderTransition = (typeof HEADER_TRANSITIONS)[number];

/** One scene as listed in lobby.json. */
export interface HeaderSceneConfig {
    id: string;
    /** The kind of games (a category id of lobby.json) it stands for; default its id. */
    kind?: string;
    /** Whose panorama to show until `header-<id>-panorama` exists (`section-cards`, a game id…). */
    fallback?: string;
    /** The point of the picture kept in view when it is cropped (CSS `object-position`); default the middle. */
    focus?: string;
    /** Its transition; default the next one of `HEADER_TRANSITIONS` in turn. */
    transition?: HeaderTransition;
}

/** `header` in lobby.json. */
export interface HeaderConfig {
    /** Time per scene. Default `DEFAULT_HEADER_INTERVAL`. */
    intervalMs?: number;
    scenes: HeaderSceneConfig[];
}

export interface HeaderScene {
    id: string;
    /** The kind of games it stands for. */
    kind: string;
    /** The scene (`panorama`, with its small copy) and, when it has one, the objects in front (`front`). */
    pictures: BannerSet;
    /** False while it borrows its `fallback`'s picture. */
    own: boolean;
    focus: string | null;
    transition: HeaderTransition;
}

export const DEFAULT_HEADER_INTERVAL = 6500;

/** The header's pictures in `lobby/banners/` are `header-<scene id>-<kind>`. */
export const HEADER_ART_PREFIX = 'header-';

/** The scenes that have a picture (their own or the fallback's), in the order of lobby.json. */
export function headerScenes(header: HeaderConfig | undefined, banners: BannerManifest = {}): HeaderScene[] {
    const scenes = (header?.scenes ?? []).flatMap((scene) => {
        const own = banners[`${HEADER_ART_PREFIX}${scene.id}`];
        if (own?.panorama) return [{ scene, pictures: own, own: true }];
        const borrowed = scene.fallback ? banners[scene.fallback] : undefined;
        if (!borrowed?.panorama) return [];
        const pictures: BannerSet = { panorama: borrowed.panorama };
        if (borrowed.small?.panorama) pictures.small = { panorama: borrowed.small.panorama };
        return [{ scene, pictures, own: false }];
    });
    return scenes.map(({ scene, pictures, own }, i) => ({
        id: scene.id,
        kind: scene.kind ?? scene.id,
        pictures,
        own,
        focus: scene.focus ?? null,
        transition: scene.transition && HEADER_TRANSITIONS.includes(scene.transition) ? scene.transition : HEADER_TRANSITIONS[i % HEADER_TRANSITIONS.length],
    }));
}

/** The scene of a kind of games (its index); the first scene (the general one) for a kind without one, or for none. */
export function sceneForKind(scenes: readonly HeaderScene[], kind: string | null | undefined): number {
    return Math.max(0, scenes.findIndex((s) => s.kind === kind));
}
