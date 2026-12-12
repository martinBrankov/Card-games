// Stable public offsets for locally deployed game processes. Shared by launch and orchestration.
export const engineRegistry = {
    associations: { engine: 'AssociationsServer', port: 2 },
    flight: { engine: 'FlightServer', port: 3 },
    chess: { engine: 'ChessServer', port: 9 },
    belot: { engine: 'BelotServer', port: 10 },
};
export function launchUrl(base, game, ticket) {
    if (!Object.hasOwn(engineRegistry, game)) throw Error('Unsupported game');
    return 'http://127.0.0.1:' + (base + engineRegistry[game].port) + '/enter#' + ticket;
}
