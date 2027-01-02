// The players' service (server/players) as the bots see it: their crowd is kept there, with everybody's ratings.
import { address, post, secret } from '../server/platform/http.mjs';

export function playersService() {
    const key = secret('PLAYERS_ADMIN');
    const ask = (path, data = {}) => post(address(process.env.PLAYERS_PORT) + path, key, data, 20_000);
    return {
        bots: async () => (await ask('/bots')).bots,
        nameFree: async (name) => (await ask('/bots/name', { name })).free,
        addBot: (bot) => ask('/bots/add', { bot }),
        outcome: async (game, result) => (await ask('/outcome', { game, ...result })).records,
        list: (options) => ask('/list', options),
        online: async () => (await ask('/online')).people,
        /** The copy of the operators' bot settings. */
        saveSettings: (rows) => ask('/bots/settings', { rows }),
        lastSettings: async () => (await ask('/bots/settings')).rows,
    };
}
