/**
 * The services the games run in: one process each, with a port of its own. The games share two of them to save memory
 * (Martin, 2.1.2027); two, because a game that computes all the time may not hold up the others, nor they it.
 *   tables  games in turns: cards, boards, words
 *   arcade  games that move by themselves: physics, the flight
 *
 * A game that needs a service of its own (many players, much work) gets a line here with a free port, and leaves the
 * line it was in: `chess: { port: 9, games: 'chess' }`. Then also: its port in server/deploy/slots.caddy and its bundle
 * in `instance_files` of server/deploy/update.sh (test/deploy.test.mjs says what is missing).
 * A name with another folder: `id:folder`.
 */
const SERVICES = {
    tables: {
        port: 13,
        games: `chess belot associations santase bridge 358:threefiveeight hearts spades rummy canasta macao black-peter war
            poker holdem omaha svara runes dama morris battleship ludo tabla reversi tic-tac-toe connect-four dominoes gomoku
            halma xiangqi shogi estates word-board go mancala ladders dots`,
    },
    arcade: { port: 14, games: 'flight billiards snooker cannons curling penalties air-hockey table-tennis' },
};
/** Games with a server class of their own (`<game>/server`); all the others play at the common tables (app/src/game/online). */
const ENGINES = { chess: 'ChessServer', belot: 'BelotServer', associations: 'AssociationsServer', flight: 'FlightServer' };
/** No bots: everybody plays the same round. */
const NO_BOTS = ['flight'];
/** No bot-players, only bots marked „Бот“: bets with chips (Martin: never in games with stakes), rooms with a code. */
const NO_PERSONAS = ['poker', 'holdem', 'omaha', 'svara', 'associations', 'flight'];

/**
 * Every game with a server: `process` = its service, `port` = the service's offset from the base port, `engine` = its own
 * server class. `bots`: bots may take free seats; `personas`: also bot-players, who pass for people.
 */
export const engineRegistry = Object.fromEntries(
    Object.entries(SERVICES).flatMap(([process, { port, games }]) =>
        games.split(/\s+/).map((entry) => {
            const [id, folder = id] = entry.split(':');
            return [id, { process, port, folder, engine: ENGINES[id], bots: !NO_BOTS.includes(id), personas: !NO_PERSONAS.includes(id) }];
        }),
    ),
);
/** The games at the common tables. */
export const TABLE_GAMES = Object.keys(engineRegistry).filter((id) => !ENGINES[id]);
/** The bundle a game runs in (`.build/<name>.mjs`). */
export const processOf = (game) => engineRegistry[game].process;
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
    return 'http://127.0.0.1:' + (base + engineRegistry[game].port) + '/games/' + game + '/enter#' + ticket;
}

/** The WebSocket address of a game for the play page: public (wss://) behind PUBLIC_URL, else the local port. */
export function socketUrl(port, game, publicUrl = process.env.PUBLIC_URL) {
    if (!publicUrl) return 'ws://127.0.0.1:' + port + '/games/' + game;
    const url = new URL('games/' + game, publicUrl);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    return url.href;
}
