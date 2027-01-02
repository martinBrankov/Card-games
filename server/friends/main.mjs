// The friends' service: friends, invitations and the private tables of the site's players (store.mjs). Who asks is
// known by the gateway; which games may be shared now is asked from the settings before every answer.
//
//   FRIENDS_PORT   its port; SERVICE_KEY: the key of the gateway
//   FRIENDS_DB     its file (SQLite)
//   SETTINGS_PORT  the settings' service; BOT_PORT, BOT_ADMIN: the bots, who can be friends too
import { readGames } from '../../app/scripts/games.mjs';
import { isOn } from '../../shared/flags.ts';
import { address, knock, listen, matches, post, requireThat, secret } from '../platform/http.mjs';
import { socialStore } from './store.mjs';

const service = secret('SERVICE_KEY');
const SITE_OPERATOR = process.env.SITE_OPERATOR || 'gamuko';
const ONLINE = readGames().filter((g) => g.online);
const seats = new Map(ONLINE.map((g) => [g.id, g.online]));
const fewest = new Map(ONLINE.filter((g) => g.onlineMin).map((g) => [g.id, g.onlineMin]));

/** What the settings said last: `{ games, flags }`. Asked anew before every answer (the store itself never waits). */
let rules = null;
/** While the settings' service is away, what it said last stays in force. */
async function ask() {
    const now = () => post(address(process.env.SETTINGS_PORT) + '/site-rules', service, {});
    rules = rules ? await now().catch(() => rules) : await knock(now);
}
const social = socialStore(process.env.FRIENDS_DB, seats, (game, name) => !!rules?.games.includes(game) && isOn(rules.flags, 'multiplayer', name, game), Date.now, Math.random, fewest);

/** What the bots have to say before a request: who they are, whether they are here, whether they may sit. */
async function askBots(who, body) {
    const { action, player } = body;
    if (process.env.BOT_ADMIN) {
        const bots = (path, data) => post(address(process.env.BOT_PORT) + path, process.env.BOT_ADMIN, data);
        if (action === 'request' && typeof player === 'string' && player.length <= 64 && !social.known(player)) {
            const persona = await bots('/persona', { id:player }).catch(error => requireThat(error.status === 404,503));
            if (persona) social.addBot(persona);
        }
        const ids = action === 'sync' ? social.botFriends(who.id) : [];
        // Without an answer they only seem to have been away a little longer.
        if (ids.length) await bots('/presence', { ids }).then(r => social.seen(r.online)).catch(() => undefined);
    }
    if (action === 'addBot' || action === 'start') {
        const room = social.ownedRoom(body.room,who.id);
        if (action === 'addBot' || room.bots) {
            requireThat(process.env.BOT_ADMIN,403);
            const { settings } = await post(address(process.env.BOT_PORT) + '/settings',process.env.BOT_ADMIN,{operator:SITE_OPERATOR});
            requireThat(settings.some(s=>s.game === room.game && s.enabled),403);
        }
    }
}

listen(Number(process.env.FRIENDS_PORT), async (route, auth, body) => {
    requireThat(matches(auth, 'Bearer ' + service), 401);
    if (route === 'POST /social') {
        const { who, body: request } = body;
        requireThat(who && typeof who.id === 'string' && request && typeof request === 'object');
        if (!who.id.startsWith('guest-')) await askBots(who, request);
        await ask();
        return social.request(who, request);
    }
    if (route === 'POST /available') {
        await ask();
        return { available: social.available(body.game) };
    }
    requireThat(route === 'POST /room', 404);
    return social.roomFor(body.room, body.player);
});
