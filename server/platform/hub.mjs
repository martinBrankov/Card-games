// How a game server reaches the services of the platform. On the real server it is a process of an instance
// (instance.mjs), maybe on another machine: everything goes through the hub's one door (/fleet/…, fleet.mjs) with the
// machine's key. In the demo and the tests the services are beside it, each on its own port.
import { address, post, secret } from './http.mjs';

const HUB = process.env.HUB_URL;
const key = HUB ? secret('INSTANCE_KEY') : null;
/** Another machine is further away. */
const ROAD_MS = 3000;
const PORTS = { auth: 'AUTH_PORT', policy: 'POLICY_PORT', bots: 'BOT_PORT', players: 'PLAYERS_PORT' };
const KEYS = { bots: 'BOT_KEY', players: 'PLAYERS_KEY' };

/** The hub starts anew within seconds (an update): who finds the door shut knocks again. */
const KNOCKS = 16;
async function knock(call) {
    for (let i = 1; ; i++) {
        try {
            return await call();
        } catch (error) {
            if (error.cause?.code !== 'ECONNREFUSED' || i === KNOCKS) throw error;
            await new Promise((done) => setTimeout(done, 500));
        }
    }
}

/** Asks `service` (auth, policy, bots, players; with a hub also fleet). */
export function ask(service, path, data, timeout = 2000) {
    if (HUB) return knock(() => post(HUB + 'fleet/' + service + path, key, data, timeout + ROAD_MS));
    return post(address(process.env[PORTS[service]]) + path, process.env[KEYS[service] ?? 'SERVICE_KEY'], data, timeout);
}
/** True when this process belongs to an instance: its players can be sent to another one. */
export const inFleet = !!HUB;
