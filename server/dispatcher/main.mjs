// The dispatcher: which machines and instances of the game servers there are (fleet.mjs), to which of them a player goes,
// and the one door (/fleet/…, with the machine's key) through which the instances reach the other services. It also
// orders the machines (hetzner.mjs). Players never talk to it: the gateway does.
//
//   DISPATCHER_PORT  its port; SERVICE_KEY: the key of the gateway (/url, /servers)
//   FLEET_DB         the machines; LOCAL_KEY: the key of this one; HETZNER_FILE: the token of Hetzner
import { randomBytes } from 'node:crypto';
import { engineRegistry } from '../platform/games.mjs';
import { address, knock, listen, matches, post, requireThat, secret } from '../platform/http.mjs';
import { fleetStore } from './fleet.mjs';
import { hetzner, ZONE } from './hetzner.mjs';

const service = secret('SERVICE_KEY');
const fleet = fleetStore(process.env.FLEET_DB, { localKey: secret('LOCAL_KEY') });
const provider = hetzner(process.env.HETZNER_FILE);
/** What an instance may ask through /fleet/<service>/<route>. */
const DOORS = {
    auth: { port: process.env.AUTH_PORT, key: service, routes: ['redeem', 'inspect'] },
    settings: { port: process.env.SETTINGS_PORT, key: service, routes: ['resolve'] },
    bots: { port: process.env.BOT_PORT, key: process.env.BOT_KEY, routes: ['admit', 'move', 'seat', 'release', 'touch', 'rematch'] },
    players: { port: process.env.PLAYERS_PORT, key: process.env.PLAYERS_KEY, routes: ['player', 'outcome', 'quit'] },
};
/** The names an instance from before 2.1.2027 uses (may go once none of them runs). */
DOORS.policy = DOORS.settings;
/** No instance takes players for a moment (the very first start): a ticket waits for one. */
const NOBODY_MS = 8000;

/** The address that takes `ticket`: on the instance that is right for its player. */
async function enterUrl(game, ticket, who) {
    for (const end = Date.now() + NOBODY_MS; ; await new Promise((done) => setTimeout(done, 300))) {
        const instance = fleet.place({ game, ...who });
        if (instance) return new URL('games/' + game + '/enter', instance.url).href + '#' + ticket;
        requireThat(Date.now() < end, 503);
    }
}
async function fromInstance(route, auth, body) {
    const machine = fleet.machineOf(auth);
    requireThat(machine, 401);
    if (route === 'POST /fleet/beat') return fleet.beat(machine, body);
    if (route === 'POST /fleet/fleet/move') {
        const { game, token, from } = body;
        requireThat(Object.hasOwn(engineRegistry, game));
        // without another instance the player stays: no ticket is made
        requireThat(fleet.place({ game, from }), 409);
        const { ticket, ...who } = await knock(() => post(address(process.env.AUTH_PORT) + '/move', service, { game, token }));
        return { url: await enterUrl(game, ticket, { ...who, from }) };
    }
    const [, name, path] = /^POST \/fleet\/(\w+)\/(\w+)$/.exec(route) ?? [];
    // … and it asks the bots for the players too.
    const door = name === 'bots' && DOORS.players.routes.includes(path) ? DOORS.players : Object.hasOwn(DOORS, name ?? '') ? DOORS[name] : null;
    requireThat(door?.port && door.routes.includes(path), 404);
    return knock(() => post(address(door.port) + '/' + path, door.key, body, 8000));
}
/** The machines told to stop go back to their owner once nobody is on them. */
async function giveBack() {
    for (const machine of fleet.emptied()) {
        try {
            await provider.remove(machine);
            fleet.remove(machine.id);
            console.log('machine ' + machine.id + ' is given back');
        } catch (error) {
            console.error('machine ' + machine.id, error.reason || error.message);
        }
    }
}
setInterval(() => void giveBack(), 30000).unref();

/** The machines for the main admins: `GET /v1/servers`, and what can be done with them. */
async function servers(route, body) {
    if (route === 'GET /v1/servers') {
        const [zone, locations] = provider.connected()
            ? await Promise.all([provider.zone(), provider.offer()].map((ask) => ask.catch((error) => (console.error('Hetzner', error.reason || error.message), null)))) : [null, null];
        return { machines: fleet.list(), connected: provider.connected(), domain: ZONE, zone, locations };
    }
    if (route === 'POST /v1/servers/token') {
        if (body.token === null) provider.disconnect();
        else await provider.connect(body.token);
        return { connected: provider.connected() };
    }
    if (route === 'POST /v1/servers') {
        const { location, type, price } = body;
        const place = (await provider.offer()).find((l) => l.id === location);
        const offer = place?.types.find((t) => t.id === type);
        requireThat(offer);
        // the admin agreed to this price
        requireThat(offer.price === price, 409);
        requireThat((await provider.zone()).ready, 412);
        const id = location + '-' + randomBytes(2).toString('hex');
        const host = id + '.' + ZONE;
        const key = fleet.add({ id, name: place.name, location, type, host, price, capacity: 400 * offer.cores });
        try {
            fleet.provided(id, await provider.create({ id, type, location, host, key }));
        } catch (error) {
            fleet.remove(id);
            throw error;
        }
        return { id };
    }
    requireThat(typeof body.id === 'string');
    if (route === 'POST /v1/servers/stop') {
        requireThat(typeof body.stopping === 'boolean');
        fleet.stop(body.id, body.stopping);
        return {};
    }
    if (route === 'POST /v1/servers/capacity') {
        requireThat(Number.isInteger(body.capacity) && body.capacity >= 1 && body.capacity <= 100000);
        requireThat(fleet.setCapacity(body.id, body.capacity), 404);
        return {};
    }
    requireThat(false, 404);
}

listen(Number(process.env.DISPATCHER_PORT), async (route, auth, body) => {
    if (route.startsWith('POST /fleet/')) return fromInstance(route, auth, body);
    requireThat(matches(auth, 'Bearer ' + service), 401);
    if (route === 'POST /url') {
        const { game, ticket, ...who } = body;
        requireThat(Object.hasOwn(engineRegistry, game) && typeof ticket === 'string');
        return { url: await enterUrl(game, ticket, who) };
    }
    requireThat(route === 'POST /servers', 404);
    return servers(body.route, body.body);
});
