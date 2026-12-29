/**
 * The games at the common tables (app/src/game/online, `<folder>/online.ts`): one process holds many of them, so that a
 * small server can hold them all. `tables`: games in turns. `arcade`: games with physics; their work may not hold up the
 * others, nor the others theirs. A name with another folder: `id:folder`.
 */
const TABLES = {
    tables: `santase bridge 358:threefiveeight hearts spades rummy canasta macao black-peter war poker holdem omaha svara runes
        dama morris battleship ludo tabla reversi tic-tac-toe connect-four dominoes gomoku halma xiangqi shogi estates
        word-board go mancala ladders dots`,
    arcade: 'billiards snooker cannons curling penalties air-hockey table-tennis',
};
/** Bets with chips: no bot-players there, only bots marked „Бот“ (Martin: never in games with stakes). */
const STAKES = ['poker', 'holdem', 'omaha', 'svara'];
const PORTS = { tables: 13, arcade: 14 };
const shared = Object.entries(TABLES).flatMap(([process, list]) =>
    list.split(/\s+/).map((entry) => {
        const [id, folder = id] = entry.split(':');
        return [id, { process, folder, port: PORTS[process], bots: true, personas: !STAKES.includes(id) }];
    }),
);

/**
 * Stable public offsets for locally deployed game processes. Shared by launch and orchestration. `engine`: a server of
 * its own in the game's folder (`<game>/server`), else the common tables. `bots`: bots may take free seats; `personas`:
 * also bot-players, who pass for people (bots/roster.mjs).
 */
export const engineRegistry = {
    associations: { engine: 'AssociationsServer', port: 2, bots: true },
    flight: { engine: 'FlightServer', port: 3 },
    chess: { engine: 'ChessServer', port: 9, bots: true, personas: true },
    belot: { engine: 'BelotServer', port: 10, bots: true, personas: true },
    ...Object.fromEntries(shared),
};
/** The games at the common tables. */
export const TABLE_GAMES = shared.map(([id]) => id);
/** The bundle a game runs in (`.build/<name>.mjs`). */
export const processOf = (game) => engineRegistry[game].process ?? game;
/** The processes for `games`: `{ name, games, port }`. */
export function processes(games) {
    const out = new Map();
    for (const game of games) {
        if (!Object.hasOwn(engineRegistry, game)) throw Error('Unsupported game ' + game);
        const name = processOf(game);
        if (!out.has(name)) out.set(name, { name, games: [], port: engineRegistry[game].port });
        out.get(name).games.push(game);
    }
    return [...out.values()];
}
/** True if a game of `games` can have bots: then their service runs. */
export const withBots = (games) => games.some((game) => engineRegistry[game]?.bots);
/**
 * The address that redeems a ticket: on a server with a public address (PUBLIC_URL, e.g. https://api.gamuko.com/, whose
 * proxy knows the game's process) that one, locally the game's own port.
 */
export function launchUrl(base, game, ticket, publicUrl = process.env.PUBLIC_URL) {
    if (!Object.hasOwn(engineRegistry, game)) throw Error('Unsupported game');
    if (publicUrl) return new URL('games/' + game + '/enter', publicUrl).href + '#' + ticket;
    const path = engineRegistry[game].process ? '/games/' + game + '/enter' : '/enter';
    return 'http://127.0.0.1:' + (base + engineRegistry[game].port) + path + '#' + ticket;
}

/** The WebSocket address of a game for the play page: public (wss://) behind PUBLIC_URL, else the local port. */
export function socketUrl(port, game, publicUrl = process.env.PUBLIC_URL) {
    if (!publicUrl) return 'ws://127.0.0.1:' + port + '/games/' + game;
    const url = new URL('games/' + game, publicUrl);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    return url.href;
}
