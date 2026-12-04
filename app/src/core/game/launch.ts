import type { AnyGame as GameOfAnyKind } from '../../game';
import type { SignalBus } from '../../components';
import type { Injector } from '../di/Injector';
import { APP_BUS, SOUND } from '../di/tokens';
import { RENAMED_PACKS } from './assetPacks';
import { ContainerGameHost } from './ContainerGameHost';
import { gameInfo, type GameId } from './catalog';
import { GAME_ENTRIES } from './entries.generated';

/** What core needs from any game: start it, restart it, destroy it. */
export type AnyGame = GameOfAnyKind;

export interface LaunchedGame {
    host: ContainerGameHost;
    game: AnyGame;
    pack: string;
}

export interface LaunchOptions {
    /** Asset pack; default: the game's own. */
    pack?: string | null;
    /** Extra settings for the game (an online session, an invite…), passed through to its `entry`. */
    extras?: object;
}

/**
 * Builds a game with core's services: DI scope, asset packs, app bus, sounds. Call `game.start()` next.
 * The game comes from its folder's `entry.ts` (generated registry), so new games need no code here.
 */
export function launchGame(id: GameId, injector: Injector, options: LaunchOptions = {}): LaunchedGame {
    const info = gameInfo(id);
    const entry = GAME_ENTRIES[id];
    if (!info || !entry) throw new Error(`Няма игра „${id}“`);
    const asked = options.pack || info.defaultPack;
    const pack = RENAMED_PACKS[asked] ?? asked;
    const host = new ContainerGameHost(injector);
    const sound = injector.get(SOUND);
    const game = entry.create({ id, assetPack: pack, extras: options.extras }, host);
    // Games only announce what happened; core plays the sound their entry asks for.
    entry.sounds?.(game, (name) => sound.play(name));
    if (injector.has(APP_BUS)) game.connect(injector.get(APP_BUS) as SignalBus);
    return { host, game, pack };
}
