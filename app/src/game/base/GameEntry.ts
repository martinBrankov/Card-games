import type { Game } from './Game';
import type { GameHost } from './GameHost';

/** Any game, as core holds it: it can start, restart (`restart` command) and be destroyed. */
export type AnyGame = Game<object, { restart: void }, object>;

/** Animal voices (synthesized by core's `Sound`; Звуци на животни). */
export type AnimalVoice = 'meow' | 'woof' | 'croak' | 'oink' | 'cheep' | 'roar' | 'moo' | 'baa' | 'quack' | 'neigh' | 'crow';

/** Sounds a game may ask for (core's `Sound` plays them). */
export type GameSound = 'click' | 'deal' | 'flip' | 'chip' | 'win' | 'lose' | 'error' | 'tick' | 'notify' | 'howl' | AnimalVoice
    | 'open' | 'back' | 'checkpoint' | 'gem' | 'crystal' | 'cast' | 'heal' | 'portal'
    | 'jump' | 'land' | 'dash' | 'wood' | 'gravel';

type Ambience = (track: 'wind' | 'rain' | null) => void;

/** What core passes to a new game. */
export interface GameSettings {
    id: string;
    assetPack: string;
}

/**
 * How core starts one game – `src/game/<folder>/entry.ts` exports `entry`.
 * Together with the folder's `game.json` (the catalog data) this is all it takes to add a game:
 * the registry is generated from the folders (`app/scripts/games.mjs`), nothing is listed by hand.
 */
export interface GameEntry {
    /** A new game of this kind. */
    create(settings: GameSettings, host: GameHost): AnyGame;
    /** Which sound goes with which output of the game (optional). The game only announces; `play` makes the sound. */
    sounds?(game: AnyGame, play: (sound: GameSound) => void, ambience: Ambience): void;
}

/** Typed helper for `entry.ts`: `create` and `sounds` see the real game class. */
export function defineGame<G>(entry: { create(settings: GameSettings, host: GameHost): G; sounds?(game: G, play: (sound: GameSound) => void, ambience: Ambience): void }): GameEntry {
    return entry as unknown as GameEntry;
}
