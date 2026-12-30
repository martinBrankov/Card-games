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

/** Online games with a protocol of their own (`<game>/server`); the others sit at the tables of `game/online`. */
const OWN_TABLES: ReadonlySet<string> = new Set(['belot', 'chess']);

export interface LaunchOptions {
    /** Asset pack; default: the game's own. */
    pack?: string | null;
    /** The page has its own menu button (play.html): games hide theirs (`GameHost.pageMenu`). */
    pageMenu?: boolean;
    /** Only watch the table with this code (`game/online/watching.ts`). */
    watch?: string | null;
    /** The visible pictures first, the others behind the game (`ContainerGameHost.priority`). */
    priority?: ContainerGameHost['priority'];
}

/**
 * Builds a game with core's services: DI scope, asset packs, app bus, sounds. Call `game.start()` next.
 * The game comes from its folder's `entry.ts` (generated registry), loaded on demand as its own chunk,
 * so new games need no code here and a page downloads only the game it shows.
 */
export async function launchGame(id: GameId, injector: Injector, options: LaunchOptions = {}): Promise<LaunchedGame> {
    const info = gameInfo(id);
    const load = GAME_ENTRIES[id];
    if (!info || !load) throw new Error(`Няма игра „${id}“`);
    const entry = await load();
    if (id === 'runner') await (await import('../emeraldPack')).loadEmeraldFonts();
    const asked = options.pack || info.defaultPack;
    const pack = RENAMED_PACKS[asked] ?? asked;
    const host = new ContainerGameHost(injector, info.rules.join('\n\n'));
    host.pageMenu = Boolean(options.pageMenu);
    host.priority = options.priority ?? null;
    host.watch = options.watch ?? null;
    if (host.watch) injector.onCreate((await import('../spectate')).withoutControls);
    const server = host.page.param('server');
    if (info.online && server && /^wss?:\/\//.test(server) && !OWN_TABLES.has(id)) {
        host.findTable = async () => {
            if (host.watch) {
                const { WatchTable } = await import('../net/WatchTable');
                const table = new WatchTable(host.network({ url: server }));
                await table.joined;
                return table;
            }
            const { joinTable } = await import('../net/joinTable');
            return joinTable(host, server, info.online!);
        };
    }
    const sound = injector.get(SOUND);
    const game = entry.create({ id, assetPack: pack }, host);
    // Games only announce what happened; core plays the sound their entry asks for.
    entry.sounds?.(game, (name) => sound.play(name), (track) => sound.ambience(track));
    if (injector.has(APP_BUS)) game.connect(injector.get(APP_BUS) as SignalBus);
    return { host, game, pack };
}
