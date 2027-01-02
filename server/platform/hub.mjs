// How a game server reaches the services of the platform. On the real server it is a process of an instance
// (instance.mjs), maybe on another machine: everything goes through the hub's one door (/fleet/…, server/dispatcher) with the
// machine's key. In the demo and the tests the services are beside it, each on its own port.
import { address, knock, post, secret } from './http.mjs';

const HUB = process.env.HUB_URL;
const key = HUB ? secret('INSTANCE_KEY') : null;
/** Another machine is further away. */
const ROAD_MS = 3000;
const PORTS = { auth: 'AUTH_PORT', settings: 'SETTINGS_PORT', bots: 'BOT_PORT', players: 'PLAYERS_PORT' };
const KEYS = { bots: 'BOT_KEY', players: 'PLAYERS_KEY' };

/** Asks `service` (auth, settings, bots, players; with a hub also fleet). */
export function ask(service, path, data, timeout = 2000) {
    if (HUB) return knock(() => post(HUB + 'fleet/' + service + path, key, data, timeout + ROAD_MS));
    return post(address(process.env[PORTS[service]]) + path, process.env[KEYS[service] ?? 'SERVICE_KEY'], data, timeout);
}
/** True when this process belongs to an instance: its players can be sent to another one. */
export const inFleet = !!HUB;
