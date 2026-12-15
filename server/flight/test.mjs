/**
 * End-to-end check of the real „Полет“ server: builds and starts it, then two WebSocket clients (Node's
 * built-in WebSocket) join the same room, bet in the betting time and see the flight take off and end.
 * Prints ✓ / ✗, exits 1 on a failure.
 *
 *   node server/flight/test.mjs
 */
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const PORT = 19787 + Math.floor(Math.random() * 1000);
let failures = 0;
const check = (name, ok, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = spawn(process.execPath, [join(here, 'start.mjs')], { env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', ALLOWED_ORIGINS: '*', BOTS: '2' }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((resolve, reject) => {
    server.stdout.on('data', (d) => String(d).includes('ws://') && resolve());
    server.on('exit', (code) => reject(new Error(`server exited ${code}`)));
    setTimeout(() => reject(new Error('server did not start')), 20_000);
});

class Client {
    views = [];
    n = 0;
    waiting = new Map();
    open() {
        this.ws = new WebSocket(`ws://127.0.0.1:${PORT}`);
        this.ws.onmessage = (e) => {
            const m = JSON.parse(e.data);
            if (m.replyTo) this.waiting.get(m.replyTo)?.(m);
            else if (m.type === 'flight:view') this.views.push(m.payload);
        };
        return new Promise((resolve) => (this.ws.onopen = resolve));
    }
    ask(type, payload) {
        const id = `q${++this.n}`;
        this.ws.send(JSON.stringify({ type, payload, id }));
        return new Promise((resolve) => this.waiting.set(id, resolve));
    }
    get view() {
        return this.views[this.views.length - 1];
    }
}

try {
    const a = new Client();
    const b = new Client();
    await a.open();
    await b.open();
    const ja = (await a.ask('flight:join', { name: 'Ана' })).payload;
    const jb = (await b.ask('flight:join', { name: 'Боби' })).payload;
    check('two people in one room', ja.room === jb.room && a.view.seats.filter((s) => !s.bot).length === 2);
    check('the room bets first', a.view.phase === 'betting');
    const bet = await a.ask('flight:bet', { amount: 20, auto: 1.01 });
    check('a bet is taken', !bet.error);
    await sleep(300);
    check('the other sees it', b.view.seats.find((s) => s.id === ja.you)?.bet === 20);
    for (let i = 0; i < 720 && a.view.phase !== 'crashed'; i++) await sleep(100);
    check('the flight takes off and ends', a.views.some((v) => v.phase === 'flying') && a.view.phase === 'crashed', `×${a.view.crash}`);
    const mine = a.view.seats.find((s) => s.id === ja.you);
    check('the auto cash-out (×1,01) happened unless it ended at take-off', mine.crashedAt != null ? mine.crashedAt <= 1.01 && mine.cashedAt === null : mine.cashedAt === 1.01, `${mine.cashedAt}`);
    a.ws.close();
    await sleep(300);
    check('a closed connection leaves the room', b.view.seats.filter((s) => !s.bot).length === 1);
    b.ws.close();
} catch (err) {
    check('no error', false, String(err));
} finally {
    server.kill();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
