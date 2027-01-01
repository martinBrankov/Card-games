// One instance of the game servers: every game process of one version, in one slot of a machine (server/deploy, unit
// card-instance@<slot>). There may be many, on many machines; the hub (fleet.mjs in policy.mjs) hears from each every
// few seconds and sends the players to them.
//
// A new version never touches an instance that runs: it starts as a new one beside it. Then the hub tells the old one to
// drain: nobody new comes, whoever looks for a game or has finished one is sent to the new instance with a new ticket
// (game.mjs), and once nobody is left the old one ends by itself and its slot is free.
//
//   SLOT         its name on the machine, e.g. 92; the ports are <slot>00 + the offsets of games.mjs
//   BUNDLES      folder of the game bundles (build.mjs)
//   VERSION      the commit
//   PUBLIC_URL   its own address, e.g. https://api.gamuko.com/s92/
//   HUB_URL      the hub, e.g. http://127.0.0.1:9120/ or https://api.gamuko.com/
//   INSTANCE_KEY or KEYS_FILE  the machine's key (the main machine's is in the hub's keys.json)
//   CLIENT_URL   the site with play.html; GAMES: default all
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { loadavg, cpus, freemem, totalmem } from 'node:os';
import { join, resolve } from 'node:path';
import { engineRegistry, processes } from './games.mjs';
import { post } from './http.mjs';

for (const name of ['SLOT', 'BUNDLES', 'PUBLIC_URL', 'HUB_URL', 'CLIENT_URL']) if (!process.env[name]) throw Error(name + ' is missing');
const { SLOT, HUB_URL, VERSION = 'dev' } = process.env;
let key = process.env.INSTANCE_KEY;
// the hub beside this instance writes its key down when it starts for the first time
while (!key) {
    try {
        key = JSON.parse(readFileSync(process.env.KEYS_FILE, 'utf8')).local;
    } catch {
        /* not yet */
    }
    if (!key) await new Promise((done) => setTimeout(done, 3000));
}
const games = (process.env.GAMES || Object.keys(engineRegistry).join(',')).split(',').filter(Boolean);
const BEAT_MS = Number(process.env.BEAT_MS || 3000);
/** Nobody for so many beats in a row: whoever is between a ticket and the table is not cut off. */
const QUIET_BEATS = 4;
const base = Number(SLOT) * 100;
const started = Date.now();
const id = SLOT + '-' + started.toString(36) + randomBytes(3).toString('hex');
const env = { ...process.env, INSTANCE_ID: id, INSTANCE_KEY: key, SERVICE_KEY: randomBytes(32).toString('hex'), BOT_PORT: 'hub' };

const children = new Map();
let draining = false;
let ending = false;
function run({ name, port }) {
    const child = spawn(process.execPath, [join(resolve(process.env.BUNDLES), name + '.mjs')],
        { env: { ...env, GAME_PORT: String(base + port), ...(name === 'flight' ? { BOT_PORT: '' } : {}) }, stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
    const state = { child, ready: false, last: null };
    children.set(name, state);
    child.on('message', (message) => {
        if (message === 'ready') {
            state.ready = true;
            if (draining) child.send('drain');
        } else state.last = message;
    });
    // one game process that fell does not take the tables of the others with it
    child.once('exit', (code) => {
        if (ending) return;
        console.error(name + ' ended with ' + code + ', starting it again');
        setTimeout(run, 1000, { name, port });
    });
}
for (const one of processes(games)) run(one);

function end(code) {
    ending = true;
    for (const { child } of children.values()) child.kill();
    process.exit(code);
}
process.on('SIGTERM', () => end(0));
process.on('SIGINT', () => end(0));

function setDraining(on) {
    if (on === draining) return;
    draining = on;
    console.log(on ? 'draining: the players go to another instance as they finish' : 'open again');
    for (const { child, ready } of children.values()) if (ready) child.send(on ? 'drain' : 'open');
}

let quiet = 0;
let silent = false;
async function beat() {
    for (const { child, ready } of children.values()) if (ready && child.connected) child.send('state');
    const states = [...children.values()];
    if (!states.every(({ ready, last }) => ready && last)) return;
    const people = states.reduce((sum, { last }) => sum + last.people, 0);
    quiet = people ? 0 : quiet + 1;
    const report = {
        id, slot: SLOT, version: VERSION, started, url: process.env.PUBLIC_URL, probe: games[0], people,
        waiting: Object.assign({}, ...states.map(({ last }) => last.waiting)),
        seated: states.flatMap(({ last }) => last.seated).slice(0, 4000),
        load: Math.round((loadavg()[0] / cpus().length) * 100) / 100,
        memory: Math.round((1 - freemem() / totalmem()) * 100) / 100,
    };
    try {
        const { state } = await post(HUB_URL + 'fleet/beat', key, report, 5000);
        if (silent) console.log('the hub answers again');
        silent = false;
        setDraining(state === 'drain');
    } catch (error) {
        // the hub starts anew or the road is cut: the games go on
        if (!silent) console.error('the hub does not answer:', error.status || error.message);
        silent = true;
        return;
    }
    if (draining && quiet >= QUIET_BEATS) {
        await post(HUB_URL + 'fleet/beat', key, { ...report, gone: true }, 5000).catch(() => undefined);
        console.log('nobody is left: this instance ends');
        end(0);
    }
}
setInterval(() => void beat(), BEAT_MS);
console.log('Instance ' + id + ' · version ' + VERSION + ' · ' + process.env.PUBLIC_URL);
