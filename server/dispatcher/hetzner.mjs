// Machines from Hetzner Cloud, for the backoffice's „Сървъри“ (fleet.mjs): a new one gets everything from
// server/deploy/setup.sh at its first start (ROLE=instance) and its name in the zone rt.gamuko.com, which is at Hetzner's
// DNS too. The project's API token is entered once in the backoffice and never leaves the server.
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { writeWhole } from '../platform/files.mjs';
import { requireThat } from '../platform/http.mjs';

const API = 'https://api.hetzner.cloud/v1';
export const ZONE = 'rt.gamuko.com';
const SETUP = 'https://raw.githubusercontent.com/martinBrankov/Card-games/main/server/deploy/';
const LABELS = { 'managed-by': 'gamuko-backoffice' };
/** Small shared machines on the same processors as the main one: enough for the games. */
const MOST_CORES = 4;

export function hetzner(file, { call = fetch, hub = process.env.PUBLIC_URL } = {}) {
    const token = () => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).token : null);
    async function api(method, path, body, key = token()) {
        requireThat(key, 412);
        const res = await call(API + path, {
            method, headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' },
            ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(20000),
        });
        const answer = res.status === 204 ? {} : await res.json().catch(() => ({}));
        if (res.ok) return answer;
        console.error('Hetzner ' + method + ' ' + path, res.status, answer.error?.code, answer.error?.message);
        throw Object.assign(Error('Hetzner'), { status: res.status === 404 ? 404 : res.status === 401 || res.status === 403 ? 403 : 502, reason: answer.error?.message });
    }
    /** The zone of the machines' names; made on the first use. `ready`: gamuko.com points to it. */
    async function zone() {
        const { zone: found } = await api('GET', '/zones/' + ZONE).catch((error) => {
            if (error.status !== 404) throw error;
            return api('POST', '/zones', { name: ZONE, mode: 'primary', ttl: 300, labels: LABELS });
        });
        const { assigned = [], delegation_status: status } = found.authoritative_nameservers ?? {};
        return { servers: assigned.map((name) => name.replace(/\.$/, '')), ready: status === 'valid' };
    }
    return {
        connected: () => !!token(),
        async connect(value) {
            requireThat(typeof value === 'string' && /^\w{40,128}$/.test(value.trim()));
            await api('GET', '/servers?per_page=1', undefined, value.trim());
            writeWhole(file, JSON.stringify({ token: value.trim() }));
        },
        disconnect: () => rmSync(file, { force: true }),
        zone,
        /** What can be ordered: `{ locations: [{ id, name, types: [{ id, cores, memory, price }] }] }`, prices per month with VAT. */
        async offer() {
            const [{ locations }, { server_types: types }] = await Promise.all([api('GET', '/locations'), api('GET', '/server_types?per_page=50')]);
            const fit = types.filter((t) => t.architecture === 'x86' && t.cpu_type === 'shared' && t.cores <= MOST_CORES && t.memory >= 2);
            return locations.map((l) => ({
                id: l.name, name: l.city + ', ' + l.country,
                types: fit.flatMap((t) => {
                    const price = t.prices.find((p) => p.location === l.name)?.price_monthly.gross;
                    const there = t.locations?.find((x) => x.name === l.name);
                    return price && (!t.locations || (there && there.available !== false && !there.deprecation)) ? [{ id: t.name, cores: t.cores, memory: t.memory, price: Number(price).toFixed(2) }] : [];
                }).sort((a, b) => a.price - b.price),
            })).filter((l) => l.types.length);
        },
        /** Orders a machine and gives it its name; returns its id at Hetzner. */
        async create({ id, type, location, host, key }) {
            const { ssh_keys: keys } = await api('GET', '/ssh_keys');
            const script = `#!/bin/sh
set -eu
mkdir -p /root/deploy && cd /root/deploy
for file in setup.sh update.sh Caddyfile.instance slots.caddy card-instance@.service card-games-update.service card-games-update.timer; do
    curl -fsS --retry 10 --retry-all-errors --retry-delay 5 -o "$file" "${SETUP}$file"
done
ROLE=instance HUB_URL='${hub}' INSTANCE_KEY='${key}' SRC=/root/deploy sh setup.sh '${host}' > /var/log/card-games-setup.log 2>&1
`;
            const { server } = await api('POST', '/servers', {
                name: 'gamuko-' + id, server_type: type, location, image: 'ubuntu-24.04', ssh_keys: keys.map((k) => k.id), labels: LABELS, user_data: script,
            });
            try {
                await api('POST', '/zones/' + ZONE + '/rrsets', { name: id, type: 'A', ttl: 300, records: [{ value: server.public_net.ipv4.ip }] });
            } catch (error) {
                // without a name nobody gets there: no machine that only costs money
                await api('DELETE', '/servers/' + server.id).catch(() => undefined);
                throw error;
            }
            return server.id;
        },
        /** Gives the machine back; only one that the backoffice ordered. */
        async remove({ id, provider }) {
            const gone = (error) => {
                if (error.status !== 404) throw error;
            };
            const found = await api('GET', '/servers/' + provider).catch(gone);
            if (found) {
                requireThat(found.server.labels?.['managed-by'] === LABELS['managed-by'], 403);
                await api('DELETE', '/servers/' + provider);
            }
            await api('DELETE', '/zones/' + ZONE + '/rrsets/' + id + '/A').catch(gone);
        },
    };
}
