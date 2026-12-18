// Stable public offsets for locally deployed game processes. Shared by launch and orchestration.
export const engineRegistry = {
    associations: { engine: 'AssociationsServer', port: 2 },
    flight: { engine: 'FlightServer', port: 3 },
    chess: { engine: 'ChessServer', port: 9 },
    belot: { engine: 'BelotServer', port: 10 },
};
/**
 * The address that redeems a ticket: on a server with a public address (PUBLIC_URL, e.g. https://api.gamuko.com/, whose
 * proxy sends /games/<game>/enter to the game's /enter) that one, locally the game's own port.
 */
export function launchUrl(base, game, ticket, publicUrl = process.env.PUBLIC_URL) {
    if (!Object.hasOwn(engineRegistry, game)) throw Error('Unsupported game');
    if (publicUrl) return new URL('games/' + game + '/enter', publicUrl).href + '#' + ticket;
    return 'http://127.0.0.1:' + (base + engineRegistry[game].port) + '/enter#' + ticket;
}

/** The WebSocket address of a game for the play page: public (wss://) behind PUBLIC_URL, else the local port. */
export function socketUrl(port, game, publicUrl = process.env.PUBLIC_URL) {
    if (!publicUrl) return 'ws://127.0.0.1:' + port + '/games/' + game;
    const url = new URL('games/' + game, publicUrl);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    return url.href;
}
