import { isGameServer } from './gameServers';

/**
 * The unfinished online games of this browser. The game's page writes them down (`keepTable`), the lobby asks our server
 * whether they still go on (`openTables`) and offers the way back. Only the server knows the time that is left.
 */
export interface KeptTable { game: string; url: string }
/** `left`: the time of the player's move, ms; null: somebody else is on turn. */
export interface OpenTable extends KeptTable { left: number | null; opponents: string[] }

const KEY = 'gamuko.tables';

function read(): Record<string, string> {
    try {
        const kept = JSON.parse(localStorage.getItem(KEY) ?? '{}');
        return kept && typeof kept === 'object' && !Array.isArray(kept) ? kept : {};
    } catch { return {}; }
}

/** `url`: the page of the game with its table; null: the game is over. */
export function keepTable(game: string, url: string | null): void {
    const kept = read();
    if (url ? kept[game] === url : !(game in kept)) return;
    if (url) kept[game] = url;
    else delete kept[game];
    try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* storage is off: no way back from the lobby */ }
}

/** The game's address on its server, if `url` is really a page of this site with a table of one of our servers. */
function serverOf(game: string, url: string, page: string, server: string): string | null {
    try {
        const at = new URL(url);
        const table = new URL(at.searchParams.get('server') ?? '');
        table.protocol = table.protocol === 'wss:' ? 'https:' : 'http:';
        const right = at.origin === new URL(page).origin && at.pathname.endsWith('/play.html') && at.searchParams.get('game') === game;
        return right && (isGameServer(table.href, game) || table.href === new URL('games/' + game, server).href) ? table.href : null;
    } catch { return null; }
}

/** The kept games that still go on. One that is over is forgotten; without an answer it is only left out this time. */
export async function openTables(server: string, page = location.href): Promise<OpenTable[]> {
    const found = await Promise.all(Object.entries(read()).map(async ([game, url]): Promise<OpenTable | null> => {
        const address = serverOf(game, url, page, server);
        if (!address) return keepTable(game, null), null;
        try {
            const answer = await fetch(address, { credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(5000) });
            const table = answer.ok ? (await answer.json()).table : null;
            if (table) return { game, url, left: Number.isFinite(table.left) ? table.left : null, opponents: table.opponents ?? [] };
            if (answer.ok || answer.status === 401 || answer.status === 403) keepTable(game, null);
        } catch { /* no connection: asked again */ }
        return null;
    }));
    return found.filter((table) => table !== null);
}
