/**
 * What the lobby shows: the games of the app's catalog, split into kinds (categories) by
 * `lobby/data/lobby.json`, each with its banner shape and pictures.
 *
 * Every game of the catalog is shown: a game that no kind lists (a new one) goes to the kind marked
 * `rest` with `defaultShape`, so new games need no change here. Ids in lobby.json that are not
 * (or no longer) games are skipped. Pure – tested in `lobby/tests`.
 */
import type { BannerManifest, BannerSet } from './banners';
import { parseShape, SHAPES, type Shape } from './shapes';

/** One game as listed in a kind of lobby.json. */
export interface LobbyGameConfig {
    id: string;
    /** `"hero"`, `"tall"`… (`SHAPES`) or cells `"3x2"`; default `defaultShape`. */
    shape?: string;
    /** Symbol on the placeholder until the game has a banner. */
    mark?: string;
    /** The point of the picture that stays in view when it is cropped (CSS `object-position`, `"30% 50%"`); default the middle. */
    focus?: string;
}

export interface LobbyCategoryConfig {
    id: string;
    name: string;
    /** Colour of the placeholders of this kind. */
    color: string;
    /** Games that no kind lists go here (the first kind marked so, else the last kind). */
    rest?: boolean;
    games: LobbyGameConfig[];
}

/** `lobby/data/lobby.json`. */
export interface LobbyConfig {
    title: string;
    /** The tab with every game. */
    allLabel: string;
    /** Shape of games without one. */
    defaultShape: string;
    categories: LobbyCategoryConfig[];
}

/** What the lobby needs of a catalog entry (`GameInfo`). */
export interface CatalogGame {
    id: string;
    name: string;
    tagline: string;
}

export interface LobbyGame {
    id: string;
    name: string;
    tagline: string;
    shape: Shape;
    mark: string;
    color: string;
    banners: BannerSet;
    /** CSS `object-position` of the picture, null = the middle. */
    focus: string | null;
}

export interface LobbyCategory {
    id: string;
    name: string;
    color: string;
    games: LobbyGame[];
}

const DEFAULT_MARK = '★';

/** The kinds with their games, in the order of lobby.json; empty kinds are left out. */
export function buildLobby(catalog: readonly CatalogGame[], config: LobbyConfig, banners: BannerManifest = {}): LobbyCategory[] {
    const byId = new Map(catalog.map((g) => [g.id, g]));
    const fallback = parseShape(config.defaultShape) ?? { ...SHAPES.square };
    const placed = new Set<string>();
    const make = (info: CatalogGame, entry: LobbyGameConfig | undefined, color: string): LobbyGame => ({
        id: info.id,
        name: info.name,
        tagline: info.tagline,
        shape: parseShape(entry?.shape) ?? { ...fallback },
        mark: entry?.mark ?? DEFAULT_MARK,
        color,
        banners: banners[info.id] ?? {},
        focus: entry?.focus ?? null,
    });
    const kinds = config.categories.map((category) => ({
        id: category.id,
        name: category.name,
        color: category.color,
        games: category.games.flatMap((entry) => {
            const info = byId.get(entry.id);
            if (!info || placed.has(info.id)) return [];
            placed.add(info.id);
            return [make(info, entry, category.color)];
        }),
    }));
    const restIndex = config.categories.findIndex((c) => c.rest);
    const rest = restIndex >= 0 ? kinds[restIndex] : kinds[kinds.length - 1];
    for (const info of catalog) {
        if (placed.has(info.id) || !rest) continue;
        placed.add(info.id);
        rest.games.push(make(info, undefined, rest.color));
    }
    return kinds.filter((k) => k.games.length > 0);
}

/** The game's page, next to the lobby on the site: `../play.html?game=<id>&from=lobby[&v=<version>]`. */
export function gameUrl(id: string, version: string | null = null): string {
    const query = new URLSearchParams({ game: id, from: 'lobby' });
    if (version) query.set('v', version);
    return `../play.html?${query}`;
}
