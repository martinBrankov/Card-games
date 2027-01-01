import { isGameServer } from '../../shared/gameServers';
import { liveSetting } from '../../shared/siteApi';
import { currentCategories, type RuleLobby } from '../../shared/siteRules';
import { GAME_CATEGORIES } from './core/game/categories.generated';

/** Longer than for the flags: without an answer a hidden game would open. */
const TIMEOUT_MS = 6000;

export interface SavedLobby { houseAds?: unknown; categories?: { id?: string; hidden?: boolean; games?: { id?: string; hidden?: boolean }[] }[] }

/** The live settings of the lobby, or null. */
export async function liveLobby(): Promise<SavedLobby | null> {
    const value = await liveSetting('lobby', TIMEOUT_MS) as SavedLobby | null;
    return Array.isArray(value?.categories) && value.categories.every(c => Array.isArray(c.games))
        ? currentCategories(value as RuleLobby) : value;
}

/** True if the lobby does not show `game`: itself or its kind is hidden (a game it does not list yet: its built kind). */
export function hiddenIn(lobby: SavedLobby | null, game: string): boolean {
    const kinds = Array.isArray(lobby?.categories) ? lobby.categories : [];
    const kind = kinds.find((k) => k.games?.some((g) => g.id === game)) ?? kinds.find((k) => k.id === GAME_CATEGORIES[game]);
    return !!kind?.hidden || !!kind?.games?.some((g) => g.id === game && g.hidden);
}

/**
 * Whether this page must not open `game`, because the backoffice hides it in the lobby (live settings, published site
 * only). A table of the platform (`server=…/games/<game>`) opens: its server lets in only who has a ticket, and other
 * operators may offer a game that our own lobby hides.
 */
export async function gameHidden(game: string, params: URLSearchParams, lobby = liveLobby()): Promise<boolean> {
    if (isGameServer(params.get('server') ?? '')) return false;
    return hiddenIn(await lobby, game);
}
