import { GAMES, type GameId } from '@app/core/game/catalog';
import { launchGame } from '@app/core/game/launch';
import type { LibraryEntry } from './types';

/** The game area of play.html on a 390 × 844 phone (the 48 px top bar is the page's, not the game's). */
export const PHONE = { width: 390, height: 796 };

const FOLDERS: Record<GameId, string> = { belot: 'Belot', santase: 'Santase', blackjack: 'Blackjack' };

/**
 * Every game of the catalog, launched exactly like play.html does (`launchGame`), at phone size.
 * Its parts are the components the game puts on the scene; their positions come from the game's `layout()`.
 */
export const GAME_ENTRIES: LibraryEntry[] = GAMES.map((info) => ({
    id: `games/${info.id}`,
    level: 'games',
    name: info.name,
    file: `app/src/game/${info.id}/${FOLDERS[info.id as GameId] ?? info.id}Game.ts`,
    build(ctx) {
        const launched = launchGame(info.id as GameId, ctx.injector);
        launched.host.resize(PHONE.width, PHONE.height);
        return {
            view: launched.host.view,
            width: PHONE.width,
            height: PHONE.height,
            ready: launched.game.start(),
            dispose: () => {
                launched.game.destroy();
                launched.host.dispose();
            },
        };
    },
}));
