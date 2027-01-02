// The fleet: the machines and the instances of the game servers on them (instance.mjs), for the dispatcher (main.mjs).
//
// Every instance says every few seconds what it is (`beat`) and hears its state: on each machine the newest version that
// can be reached from outside takes the players (`active`), the older ones `drain` until they are empty. `place` picks
// the instance for a ticket: a private table stays where its first player went, an unfinished game is where it is, and
// everybody else goes to the first machine that is not busy – so that those who look for the same game meet there –
// and to the next ones when it is.
import { createHash, randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { requireThat } from '../platform/http.mjs';
import { seatHash } from '../platform/seat-hash.mjs';

export const MAIN = 'main';
/** An instance that has said nothing for so long is gone. */
const SILENT_MS = 20000;
/** How often an instance's address is tried from outside: until it answers, and after that. */
const TRY_MS = 4000,
    TRY_AGAIN_MS = 30000;
/** From these parts of a machine's measure on it is busy. */
const BUSY = { people: 0.9, load: 0.9, memory: 0.95 };
const ROOM_MS = 3 * 3600000;

const hash = (key) => createHash('sha256').update(key).digest('hex');

/** The page that takes a ticket of one of its games. */
async function answers(url, game) {
    try {
        const res = await fetch(url + 'games/' + game + '/enter', { signal: AbortSignal.timeout(4000), redirect: 'error' });
        return res.ok;
    } catch {
        return false;
    }
}

/** `localKey`: the key of the main machine (the one the hub is on); `reach(url)`: whether players get there. */
export function fleetStore(file, { localKey, capacity = 400, clock = Date.now, reach = answers } = {}) {
    const db = new DatabaseSync(file);
    db.exec(`PRAGMA journal_mode=WAL;
        CREATE TABLE IF NOT EXISTS machines (
            id TEXT PRIMARY KEY, name TEXT NOT NULL, location TEXT NOT NULL DEFAULT '', type TEXT NOT NULL DEFAULT '', host TEXT NOT NULL DEFAULT '',
            key TEXT NOT NULL UNIQUE, provider TEXT NOT NULL DEFAULT '', price TEXT NOT NULL DEFAULT '', capacity INTEGER NOT NULL,
            stopping INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS rooms (room TEXT PRIMARY KEY, instance TEXT NOT NULL, expires INTEGER NOT NULL);`);
    const all = (sql, ...args) => db.prepare(sql).all(...args);
    const one = (sql, ...args) => db.prepare(sql).get(...args);
    const run = (sql, ...args) => db.prepare(sql).run(...args);
    if (localKey) run(`INSERT INTO machines(id,name,key,capacity,created) VALUES(?,?,?,?,0)
        ON CONFLICT(id) DO UPDATE SET key=excluded.key`, MAIN, 'Основен сървър', hash(localKey), capacity);
    /** What the instances said last, by id: only in memory, they say it again at once. */
    const instances = new Map();

    const machines = () => all('SELECT * FROM machines ORDER BY created, id');
    function alive() {
        for (const [id, one] of instances) if (one.seen < clock() - SILENT_MS) instances.delete(id);
        return [...instances.values()];
    }
    /** The instance of a machine that takes players: the newest one that can be reached. */
    const newest = (machine, list = alive()) => list.filter((i) => i.machine === machine && i.reached).sort((a, b) => b.started - a.started)[0];
    function stateOf(instance, list = alive()) {
        if (one('SELECT stopping FROM machines WHERE id=?', instance.machine)?.stopping) return 'drain';
        const open = newest(instance.machine, list);
        if (open?.id === instance.id) return 'active';
        return open && open.started > instance.started ? 'drain' : 'starting';
    }
    const active = () => {
        const list = alive();
        return machines().flatMap((machine) => list.filter((i) => i.machine === machine.id && stateOf(i, list) === 'active').map((i) => ({ ...i, limit: machine.capacity })));
    };
    const busy = (i) => i.people >= i.limit * BUSY.people || i.load >= BUSY.load || i.memory >= BUSY.memory;

    function tryOut(instance) {
        if (instance.trying || instance.tried > clock() - (instance.reached ? TRY_AGAIN_MS : TRY_MS)) return;
        instance.trying = true;
        void reach(instance.url, instance.probe).then((ok) => {
            // one answer that is missing does not close an instance with players
            instance.misses = ok ? 0 : (instance.misses ?? 0) + 1;
            if (ok || instance.misses >= 3) instance.reached = ok;
            instance.tried = clock();
            instance.trying = false;
        });
    }

    const number = (value, most) => (Number.isFinite(value) ? Math.min(Math.max(value, 0), most) : 0);
    return {
        /** The machine a key belongs to, or undefined. */
        machineOf: (auth) => (auth?.startsWith('Bearer ') ? one('SELECT * FROM machines WHERE key=?', hash(auth.slice(7))) : undefined),
        beat(machine, body) {
            const { id, slot, version, url, started } = body;
            requireThat([id, slot, version, url].every((v) => typeof v === 'string' && v.length <= 200) && Number.isFinite(started));
            // a machine speaks only for its own address
            const at = URL.parse(url);
            requireThat(at && (machine.id === MAIN || (at.protocol === 'https:' && at.hostname === machine.host)), 403);
            const now = clock();
            run('UPDATE machines SET seen=? WHERE id=?', now, machine.id);
            const known = instances.get(id);
            requireThat(!known || known.machine === machine.id, 403);
            if (body.gone) {
                instances.delete(id);
                return { state: 'drain' };
            }
            requireThat(/^[\w-]{1,40}$/.test(body.probe ?? 'chess'));
            const next = Object.assign(known ?? { reached: false, tried: 0 }, {
                id, slot, version, url, started, probe: body.probe ?? 'chess', machine: machine.id, seen: now, people: number(body.people, 1e6), load: number(body.load, 100), memory: number(body.memory, 1),
                waiting: body.waiting && typeof body.waiting === 'object' ? body.waiting : {},
                seated: new Set(Array.isArray(body.seated) ? body.seated : []),
            });
            instances.set(id, next);
            tryOut(next);
            return { state: stateOf(next) };
        },
        /** The instance for a ticket; undefined: none is open now. `from`: the draining one the player comes from. */
        place({ game, operator, player, room, from }) {
            const now = clock();
            const list = alive();
            if (room) {
                run('DELETE FROM rooms WHERE expires<?', now);
                const kept = instances.get(one('SELECT instance FROM rooms WHERE room=?', room)?.instance);
                if (kept?.reached && kept.id !== from) return kept;
            } else if (player) {
                const seat = seatHash(operator, player, game);
                const playing = list.find((i) => i.reached && i.id !== from && i.seated.has(seat));
                if (playing) return playing;
            }
            const open = active().filter((i) => i.id !== from);
            const free = open.filter((i) => !busy(i));
            const choice = free.find((i) => i.waiting[game] > 0) ?? free[0] ?? open.sort((a, b) => a.people / a.limit - b.people / b.limit)[0];
            if (choice && room) run('INSERT INTO rooms(room,instance,expires) VALUES(?,?,?) ON CONFLICT(room) DO UPDATE SET instance=excluded.instance, expires=excluded.expires', room, choice.id, now + ROOM_MS);
            return choice;
        },
        /** Everything for the backoffice. */
        list() {
            const list = alive();
            return machines().map(({ key, ...machine }) => ({
                ...machine, stopping: !!machine.stopping, main: machine.id === MAIN,
                instances: list.filter((i) => i.machine === machine.id).sort((a, b) => b.started - a.started)
                    .map((i) => ({ id: i.id, slot: i.slot, version: i.version, started: i.started, people: i.people, load: i.load, memory: i.memory, state: stateOf(i, list), busy: busy({ ...i, limit: machine.capacity }) })),
            }));
        },
        machine: (id) => one('SELECT * FROM machines WHERE id=?', id),
        /** A new machine; returns its key, which only the machine keeps. */
        add({ id, name, location, type, host, price, capacity: most = capacity }) {
            const key = randomBytes(32).toString('hex');
            run('INSERT INTO machines(id,name,location,type,host,key,price,capacity,created) VALUES(?,?,?,?,?,?,?,?,?)', id, name, location, type, host, hash(key), price, most, clock());
            return key;
        },
        provided: (id, provider) => run('UPDATE machines SET provider=? WHERE id=?', String(provider), id),
        setCapacity: (id, most) => run('UPDATE machines SET capacity=? WHERE id=?', most, id).changes === 1,
        /** Its players leave as they finish (true), or it takes players again. The last open machine never stops. */
        stop(id, on) {
            requireThat(one('SELECT 1 FROM machines WHERE id=?', id), 404);
            requireThat(!on || active().some((i) => i.machine !== id), 409);
            run('UPDATE machines SET stopping=? WHERE id=?', Number(on), id);
        },
        /** The machines that were told to stop and have nobody any more. */
        emptied: () => all("SELECT * FROM machines WHERE stopping=1 AND provider<>''").filter((m) => !alive().some((i) => i.machine === m.id)),
        remove: (id) => run('DELETE FROM machines WHERE id=? AND id<>?', id, MAIN),
        close: () => db.close(),
    };
}
