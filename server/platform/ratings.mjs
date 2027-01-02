import { isGuest } from './guests.mjs';
import { TABLE_GAMES } from './games.mjs';
import { ask } from './hub.mjs';

const call = (path, data, timeout) => ask('players', path, data, timeout);

/**
 * Every player's games at one game, counted by the players' service (server/players): people and personas alike, guests and plain bots
 * („Бот …“) not. The engine says who won, lost, left or lost the connection and gets the new records back.
 */
export function ratings(game) {
    const counted = process.env.PLAYERS_PORT && ['chess', 'belot', ...TABLE_GAMES].includes(game);
    /** The rating and the record of a player who connects ({}: not counted or the service is away). */
    async function of(identity) {
        if (!counted || isGuest(identity.player)) return {};
        try {
            const { rating, record } = await call('/player', { game, operator: identity.operator, player: identity.player, name: identity.name }, 5000);
            return { rating, record };
        } catch {
            return {};
        }
    }
    /** Hooks the engine to the service (once per engine). */
    function watch(engine) {
        if (!counted || engine.watched) return;
        engine.watched = true;
        const read = (seatId) => {
            const [operator, player, botName] = JSON.parse(seatId);
            return { seatId, operator, player, plain: !!botName, guest: isGuest(player) };
        };
        const known = (list) => list.filter((p) => !p.guest);
        const send = (list) => list.map(({ operator, player }) => ({ operator, player }));
        const keep = (seatId, record) => {
            if (!record) return;
            engine.setRecord(seatId, record);
            engine.setRating?.(seatId, record.rating);
        };
        async function report(result) {
            const [won, lost, drew, against] = [result.won, result.lost, result.drew, result.against ?? []].map((list) => list.map(read));
            const everybody = [...won, ...lost, ...drew, ...against];
            if (everybody.some((p) => p.plain)) return;
            const players = [won, lost, drew].flatMap(known);
            if (!players.length) return;
            try {
                const rated = !everybody.some((p) => p.guest);
                const { records } = await call('/outcome', { game, won: send(known(won)), lost: send(known(lost)), drew: send(known(drew)), against: send(known(against)), rated }, 8000);
                players.forEach((p, i) => keep(p.seatId, records[i]));
            } catch (error) {
                console.error('result of ' + game + ' not counted', error.message);
            }
        }
        engine.onOutcome = report;
        if (game === 'chess') {
            engine.onResult = ({ white, black, winner }) =>
                void report(winner === null ? { won: [], lost: [], drew: [white, black] } : { won: [winner === 'w' ? white : black], lost: [winner === 'w' ? black : white], drew: [] });
        } else if (game === 'belot') engine.onResult = ({ teams, winner }) => void report({ won: teams[winner], lost: teams[1 - winner], drew: [] });
        engine.onQuit = (seatId, how) => {
            const who = read(seatId);
            if (who.plain || who.guest) return;
            call('/quit', { game, who: { operator: who.operator, player: who.player }, how }, 8000)
                .then(({ record }) => keep(seatId, record))
                .catch((error) => console.error('player who left ' + game + ' not counted', error.message));
        };
    }
    return { of, watch };
}
