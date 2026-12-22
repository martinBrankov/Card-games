import { GAMES } from '@app/core/game/catalog';
import { launchGame } from '@app/core/game/launch';
import { groupFor } from '@app/core/cardTable';
import { THEME } from '@app/core/di/tokens';
import type { LibraryEntry } from './types';

/** The game area of play.html on a 390 × 844 phone (the 48 px top bar is the page's, not the game's). */
export const PHONE = { width: 390, height: 796 };

/**
 * Every game of the catalog, launched exactly like play.html does (`launchGame`), at phone size.
 * Its parts are the components the game puts on the scene; their positions come from the game's `layout()`.
 */
export const GAME_ENTRIES: LibraryEntry[] = GAMES.map((info) => ({
    id: `games/${info.id}`,
    level: 'games',
    name: info.name,
    file: `app/src/${info.file}`,
    async build(ctx) {
        // The look the game has on play.html: the Emerald table where the game has a palette (Belot's own HTML
        // table is not a canvas part; its frame shows the components it is built on, `&table=original`).
        const palette = groupFor(info.id);
        if (palette) {
            const { prepareTable } = await import('@app/core/belotEmerald/sharedTable');
            const table = await prepareTable(palette, info.name, info.id);
            ctx.injector.value(THEME, { ...ctx.injector.get(THEME), look: { glass: null, table, tableLayout: true } });
        }
        const launched = await launchGame(info.id, ctx.injector);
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
