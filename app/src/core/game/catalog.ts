/**
 * The finished games, as plain data (no Pixi, no game code), so the docs site can list them.
 * `launch.ts` turns an id into a running game.
 *
 * Nothing is listed here by hand: every folder `src/game/<folder>/` with a `game.json` (+ `entry.ts`)
 * is a game. `app/scripts/games.mjs` reads them into `games.generated.ts` (git-ignored, made by
 * every build and check), so a new game shows up everywhere without touching shared files.
 */
import { GAME_LIST, type GameId } from './games.generated';

export type { GameId };

export interface GameInfo {
    id: GameId;
    name: string;
    tagline: string;
    description: string;
    /** The most important rules, one line each. */
    rules: readonly string[];
    /** Asset pack used when none is chosen. */
    defaultPack: string;
    /** The deck it is played with (`decks` in asset-packs/index.json, `DeckKind` in components); null = no cards (chess). */
    deck: 'full' | '7-A' | '9-A' | null;
    /** The game's own page when the shared player cannot start it (no WebGL): `sprint.html`, `wolf.html?lite=1`. */
    fallbackPage?: string;
    /** Played against people through our server too (play.html offers the choice on gamuko.com): how many sit at a table. */
    online?: number;
    /** The fewest who can play it at a private table (without it: all of `online`). */
    onlineMin?: number;
    /** Folder in the game package. */
    folder: string;
    /** The game's class file, from `src/` (`game/poker/PokerGame.ts`). */
    file: string;
}

export const GAMES: readonly GameInfo[] = GAME_LIST as readonly GameInfo[];

export function gameInfo(id: string): GameInfo | null {
    return GAMES.find((g) => g.id === id) ?? null;
}
