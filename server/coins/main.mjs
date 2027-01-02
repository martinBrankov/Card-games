// The coins' service: what every signed-in player of the site has in Gamuko Coins, how they earn and spend them
// (coins.mjs). Who asks is known by the gateway; whether the player has the feature is the flag „coins“ of the settings.
//
//   COINS_PORT      its port; SERVICE_KEY: the key of the gateway
//   SETTINGS_PORT   the settings' service
//   SITE_DATABASE   the file with the login of the database; COINS_DB: a SQLite file instead (the demo, the checks)
import { isOn } from '../../shared/flags.ts';
import { address, knock, listen, matches, post, requireThat, secret } from '../platform/http.mjs';
import { savedLogin, wrongPassword } from '../platform/platform-database.mjs';
import { Coins } from './coins.mjs';
import { coinsStore } from './store.mjs';

const service = secret('SERVICE_KEY');
const RETRY_MS = Number(process.env.DATABASE_RETRY_MS || 30_000);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Null while the database does not answer: the games go on without coins. */
let coins = null;
let refused = null; // the login the database refused: not tried again until it changes
async function open() {
    const login = JSON.stringify(savedLogin(process.env.SITE_DATABASE));
    if (login === refused && refused !== 'null') return false;
    try {
        const store = await coinsStore({ file: process.env.SITE_DATABASE, sqlite: process.env.COINS_DB });
        if (store) coins = new Coins({ store });
        return !!store;
    } catch (error) {
        if (wrongPassword(error)) refused = login;
        console.error('coins database', error.code || error.message, '– trying again');
        return false;
    }
}
const keepTrying = () => setTimeout(async () => (await open()) || keepTrying(), RETRY_MS);
if (!(await open())) keepTrying();

/** The flags as the settings said them last. */
let flags = null;
async function allowed(name) {
    const ask = async () => (await post(address(process.env.SETTINGS_PORT) + '/site-rules', service, {})).flags;
    flags = flags ? await ask().catch(() => flags) : await knock(ask);
    return isOn(flags, 'coins', name);
}

const ACTIONS = {
    state: (player) => coins.state(player),
    adStart: (player) => coins.adStart(player),
    adDone: (player, { id }) => coins.adDone(player, id),
    buy: (player, { item, key }) => coins.buy(player, item, key),
    wear: (player, { skin }) => coins.wear(player, skin),
};

listen(Number(process.env.COINS_PORT), async (route, auth, body) => {
    requireThat(matches(auth, 'Bearer ' + service), 401);
    requireThat(route === 'POST /coins', 404);
    const { who, body: request } = body;
    requireThat(who && UUID.test(who.id) && request && Object.hasOwn(ACTIONS, request.action ?? ''));
    requireThat(await allowed(who.name), 403);
    requireThat(coins, 503);
    return ACTIONS[request.action](who.id.toLowerCase(), request);
});
