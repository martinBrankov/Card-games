/**
 * What the lobby shows: the games of the app's catalog, split into kinds (categories) by
 * `lobby/data/lobby.json`, each with its banner shape and pictures.
 *
 * Games are visible by default: a game that no kind lists (a new one) goes to the kind marked
 * `rest` with `defaultShape`, so new games need no change here. Ids in lobby.json that are not
 * (or no longer) games are skipped. Pure – tested in `lobby/tests`.
 */
import { currentCategories } from '../../../shared/siteRules';
import type { BannerManifest, BannerSet } from './banners';
import type { HeaderConfig } from './header';
import { parseShape, SHAPES, type Shape } from './shapes';

/** One game as listed in a kind of lobby.json. */
export interface LobbyGameConfig {
    hidden?: boolean;
    id: string;
    /** `"hero"`, `"tall"`… (`SHAPES`) or cells `"3x2"`; default `defaultShape`. */
    shape?: string;
    /** Symbol on the placeholder until the game has a banner. */
    mark?: string;
    /** The point of the picture that stays in view when it is cropped (CSS `object-position`, `"30% 50%"`); default the middle. */
    focus?: string;
    /** A ribbon on the banner („Хит“, „Ново“); none by default. */
    badge?: string;
}

export interface LobbyCategoryConfig {
    hidden?: boolean;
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
    categoryRevision?: number;
    houseAds?: import('../../../shared/houseAds').HouseAds;
    title: string;
    /** The tab with every game. */
    allLabel: string;
    /** Shape of games without one. */
    defaultShape: string;
    /** The label of the button that opens a game (in the spotlight). */
    play: string;
    /** The scenes taking turns behind the title (`headerScenes`); none = the plain title with rays. */
    header?: HeaderConfig;
    /** The big rotating banner at the top. */
    spotlight?: SpotlightConfig;
    categories: LobbyCategoryConfig[];
}

/** The big rotating banner at the top of the lobby (`spotlightGames`). */
export interface SpotlightConfig {
    manual?: boolean;
    /** Game ids, in order. A kind's tab shows those of its games, or its first games when fewer than 2 are listed. */
    games: string[];
    /** Time per game. Default 5500 ms. */
    intervalMs?: number;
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
    badge: string | null;
    /** Name of its kind („Карти“). */
    kind: string;
    /** Id of its kind (`cards`): the header shows that kind's scene while the spotlight shows this game. */
    kindId: string;
}

export interface LobbyCategory {
    id: string;
    name: string;
    color: string;
    /** The background of its section (`lobby/banners/section-<kind id>-panorama.webp`); null = none. */
    background: string | null;
    games: LobbyGame[];
}

const DEFAULT_MARK = '★';

/** Name of the lobby's own pictures in `lobby/banners/` (`lobby-logo.webp` = the title); not a game or kind id. */
export const LOBBY_ART_ID = 'lobby';

/** A kind's section background in `lobby/banners/` is `section-<kind id>-panorama.webp`. */
export const SECTION_ART_PREFIX = 'section-';

/**
 * The saved lobby (the database's) with the games it does not know yet, each where the built `first` (lobby.json) puts
 * it: a new game appears in its own kind, not under `rest`. Apply the category migration during a rolling server update.
 */
export function withNewGames(config: LobbyConfig, first: LobbyConfig): LobbyConfig {
    config = currentCategories(config);
    const listed = new Set(config.categories.flatMap((c) => c.games.map((g) => g.id)));
    return {
        ...config,
        categories: config.categories.map((category) => {
            const added = first.categories.find((c) => c.id === category.id)?.games.filter((g) => !listed.has(g.id)) ?? [];
            return added.length ? { ...category, games: [...category.games, ...added] } : category;
        }),
    };
}

/** The kinds with their games, in the order of lobby.json; empty kinds are left out. */
export function buildLobby(catalog: readonly CatalogGame[], config: LobbyConfig, banners: BannerManifest = {}): LobbyCategory[] {
    const byId = new Map(catalog.map((g) => [g.id, g]));
    const fallback = parseShape(config.defaultShape) ?? { ...SHAPES.square };
    const placed = new Set<string>();
    const make = (info: CatalogGame, entry: LobbyGameConfig | undefined, category: LobbyCategoryConfig): LobbyGame => ({
        id: info.id,
        name: info.name,
        tagline: info.tagline,
        shape: parseShape(entry?.shape) ?? { ...fallback },
        mark: entry?.mark ?? DEFAULT_MARK,
        color: category.color,
        banners: banners[info.id] ?? {},
        focus: entry?.focus ?? null,
        badge: entry?.badge ?? null,
        kind: category.name,
        kindId: category.id,
    });
    const kinds = config.categories.map((category) => ({
        id: category.id,
        name: category.name,
        color: category.color,
        background: banners[`${SECTION_ART_PREFIX}${category.id}`]?.panorama ?? null,
        games: category.games.flatMap((entry) => {
            const info = byId.get(entry.id);
            if (!info || placed.has(info.id)) return [];
            placed.add(info.id);
            return entry.hidden ? [] : [make(info, entry, category)];
        }),
    }));
    const found = config.categories.findIndex((c) => c.rest);
    const restIndex = found >= 0 ? found : kinds.length - 1;
    for (const info of catalog) {
        if (placed.has(info.id) || restIndex < 0) continue;
        placed.add(info.id);
        kinds[restIndex].games.push(make(info, undefined, config.categories[restIndex]));
    }
    return kinds.filter((k, i) => !config.categories[i].hidden && k.games.length > 0);
}

/** The game's page, next to the lobby on the site: `../play.html?game=<id>&from=lobby[&v=<version>]`. */
export function gameUrl(id: string, version: string | null = null): string {
    const query = new URLSearchParams({ game: id, from: 'lobby' });
    if (version) query.set('v', version);
    return `../play.html?${query}`;
}

/** Default number of games in a kind's spotlight when the config lists fewer than 2 of them. */
const SPOTLIGHT_FALLBACK = 4;

/**
 * The games of the spotlight for a tab (`all` or a kind's id): the configured ones that the tab shows,
 * in the configured order; when fewer than 2 of them are there, the tab's first games.
 */
export function spotlightGames(categories: readonly LobbyCategory[], spotlight: SpotlightConfig | undefined, tab: string): LobbyGame[] {
    const pool = tab === 'all' ? categories.flatMap((c) => c.games) : (categories.find((c) => c.id === tab)?.games ?? []);
    const chosen = (spotlight?.games ?? []).flatMap((id) => pool.filter((g) => g.id === id));
    return spotlight?.manual || chosen.length >= 2 ? chosen : pool.slice(0, SPOTLIGHT_FALLBACK);
}
