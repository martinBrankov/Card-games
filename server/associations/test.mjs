/**
 * End-to-end check of the real server: builds and starts it (fast timers), then three WebSocket clients
 * (Node's built-in WebSocket) play a whole game; a fourth one is refused after the start; one client
 * reconnects with its token. Prints ✓ / ✗, exits 1 on a failure.
 *
 *   node server/associations/test.mjs
 */
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const PORT = 18787 + Math.floor(Math.random() * 1000);
let failures = 0;
const check = (name, ok, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = spawn(process.execPath, [join(here, 'start.mjs')], { env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', TIME_SCALE: '0.05', ALLOWED_ORIGINS: '*' }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((resolve, reject) => {
    server.stdout.on('data', (d) => String(d).includes('ws://') && resolve());
    server.on('exit', (code) => reject(new Error(`server exited ${code}`)));
    setTimeout(() => reject(new Error('server did not start')), 20_000);
});

async function until(predicate) {
    const limit = Date.now() + 4000;
    while (!predicate()) {
        if (Date.now() > limit) throw Error('Timed out waiting for game phase');
        await sleep(5);
    }
}

class Client {
    views = [];
    frames = [];
    n = 0;
    waiting = new Map();
    constructor(label) {
        this.label = label;
    }
    open() {
        this.ws = new WebSocket(`ws://127.0.0.1:${PORT}`);
        this.ws.onmessage = (e) => {
            const m = JSON.parse(e.data);
            this.frames.push(m);
            if (m.type === 'game:view') this.views.push(m.payload);
            if (m.replyTo && this.waiting.has(m.replyTo)) {
                this.waiting.get(m.replyTo)(m);
                this.waiting.delete(m.replyTo);
            }
        };
        return new Promise((r, j) => {
            this.ws.onopen = r;
            this.ws.onerror = j;
        });
    }
    req(type, payload = {}) {
        const id = `${this.label}${this.n++}`;
        this.ws.send(JSON.stringify({ type, payload, id, ts: Date.now() }));
        return new Promise((r) => this.waiting.set(id, r));
    }
    get view() {
        return this.views[this.views.length - 1];
    }
    close() {
        this.ws.close();
    }
}

try {
    const [a, b, c, late] = ['a', 'b', 'c', 'late'].map((l) => new Client(l));
    await Promise.all([a, b, c, late].map((x) => x.open()));
    const created = await a.req('room:create', { name: 'Ана' });
    const code = created.payload.code;
    check('room created over WebSocket', /^\d{6}$/.test(code), code);
    await b.req('room:join', { code, name: 'Борис' });
    check('2 players: start refused', (await a.req('room:start')).error === 'tooFew');
    const joinC = await c.req('room:join', { code, name: 'Вера' });
    check('third player joins', !joinC.error);
    check('start with 3', !(await a.req('room:start')).error);
    await sleep(50);
    check('invite after the start refused', (await late.req('room:join', { code, name: 'Късен' })).error === 'started');
    check('all three see the clue phase and the same table', [a, b, c].every((x) => x.view.phase === 'clue' && x.view.table.join() === a.view.table.join()));

    const players = [a, b, c];
    const byId = (id) => players.find((x) => x.view.you === id);
    for (let round = 1; round <= 3; round++) {
        await sleep(20);
        const v = a.view;
        const leader = byId(v.leader);
        await leader.req('game:clues', { round, cards: [v.table[0], v.table[1]], clues: ['едно', 'две'] });
        await sleep(20);
        const before = players.filter((x) => x !== leader).every((x) => x.view.mine === null && x.view.reveal === null);
        check(`round ${round}: guessers do not get the target`, before);
        for (const x of players) if (x !== leader) await x.req('game:guess', { round, cards: x === players.find((p) => p !== leader) ? [v.table[0], v.table[1]] : [v.table[0], v.table[2]] });
        await until(() => players.every(x => x.view.phase === 'reveal'));
        if (round === 2) {
            // reload of b during the reveal: a new socket resumes with the token
            const token = b.frames.find((m) => m.payload?.token)?.payload.token;
            b.close();
            await sleep(30);
            const b2 = new Client('b2');
            await b2.open();
            const r = await b2.req('room:resume', { token });
            check('reconnect with the token: same seat', !r.error && r.payload.player === b.view.you);
            await until(() => b2.view !== undefined);
            check('reconnect: same phase as the others', b2.view.phase === a.view.phase && b2.view.round === a.view.round);
            players[1] = b2;
        }
        check(`round ${round}: reveal with points`, a.view.phase === 'reveal' && Object.values(a.view.reveal.gains).reduce((s, g) => s + g, 0) > 0);
        await until(() => players.every(x => round === 3
            ? x.view.phase === 'over'
            : x.view.phase === 'clue' && x.view.round === round + 1));
    }
    await sleep(100);
    const final = players.map((x) => x.view);
    check('over for all three', final.every((v) => v.phase === 'over'), final.map((v) => v.phase).join());
    check('the same ranking for all', final.every((v) => JSON.stringify(v.standings) === JSON.stringify(final[0].standings)));
    for (const x of [...players, late, b]) x.close();
} catch (err) {
    failures++;
    console.log(`✗ ${err.message}`);
} finally {
    server.kill();
}
console.log(failures ? `\n${failures} FAILED` : '\nserver: all passed');
process.exit(failures ? 1 : 0);
