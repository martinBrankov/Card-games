import { GAMES, type GameId } from '@app/core/game/catalog';
import { launchGame } from '@app/core/game/launch';
import type { LibraryEntry } from './types';

/** The game area of play.html on a 390 × 844 phone (the 48 px top bar is the page's, not the game's). */
export const PHONE = { width: 390, height: 796 };

/** Class name prefix of each game (`<Prefix>Game.ts` in the game's folder). */
const CLASSES: Record<GameId, string> = { belot: 'Belot', santase: 'Santase', '358': 'ThreeFiveEight', chess: 'Chess', dama: 'Dama', morris: 'Morris', battleship: 'Battleship', mahjong: 'Mahjong', ludo: 'Ludo', tabla: 'Tabla', blackjack: 'Blackjack', 'black-peter': 'BlackPeter', poker: 'Poker' };

/**
 * Every game of the catalog, launched exactly like play.html does (`launchGame`), at phone size.
 * Its parts are the components the game puts on the scene; their positions come from the game's `layout()`.
 */
export const GAME_ENTRIES: LibraryEntry[] = GAMES.map((info) => ({
    id: `games/${info.id}`,
    level: 'games',
    name: info.name,
    file: `app/src/${info.folder}/${CLASSES[info.id] ?? info.id}Game.ts`,
    build(ctx) {
        const launched = launchGame(info.id as GameId, ctx.injector);
        launched.host.resize(PHONE.width, PHONE.height);
        return {
            view: launched.host.view,
            width: PHONE.width,
            height: PHONE.height,
            ready: launched.game.start(),
            state: () => {
                // games keep their logic private; the design tool only reads where it is
                const snapshot = (launched.game as unknown as { logic?: { snapshot?: { value: unknown; tags?: Set<string> } | null } }).logic?.snapshot;
                return snapshot ? { value: snapshot.value, tags: [...(snapshot.tags ?? [])] } : undefined;
            },
            dispose: () => {
                launched.game.destroy();
                launched.host.dispose();
            },
        };
    },
}));
