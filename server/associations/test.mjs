/** Integration test: real sockets, three / seven clients. Run: node server/associations/test.mjs */
import * as E from '../../app/src/game/associations/engine.ts';
import { createAssociationsServer } from './server.mjs';

let failures = 0;
const check = (name, ok, info = '') => { if (!ok) failures++; console.log(`${ok ? '✓' : '✗'} ${name} ${info}`); };
let clock = 1_000_000;
const srv = createAssociationsServer({ now: () => clock });
await new Promise((r) => srv.http.listen(0, '127.0.0.1', r));
const url = `ws://127.0.0.1:${srv.http.address().port}`;

class Client {
    constructor(token) { this.token = token; this.views = []; this.log = []; this.n = 0; this.waiters = new Map(); }
    open() {
        this.ws = new WebSocket(url);
        this.ws.onmessage = (e) => {
            this.log.push(e.data);
            const m = JSON.parse(e.data);
            if (m.type === 'assoc:view') this.views.push(m.payload);
            if (m.replyTo) { this.waiters.get(m.replyTo)?.(m); this.waiters.delete(m.replyTo); }
        };
        return new Promise((res) => { this.ws.onopen = res; });
    }
    req(type, payload) {
        const id = `c${++this.n}`;
        return new Promise((res) => { this.waiters.set(id, res); this.ws.send(JSON.stringify({ type, id, payload, ts: 0 })); });
    }
    get view() { return this.views.at(-1); }
}
const settle = () => new Promise((r) => setTimeout(r, 40));

const [a, b, c] = ['ta', 'tb', 'tc'].map((t) => new Client(t));
await Promise.all([a.open(), b.open(), c.open()]);
const created = await a.req('assoc:create', { name: 'Ана', token: 'ta' });
const code = created.payload.code;
check('room created with a 6-char code', /^[A-Z2-9]{6}$/.test(code));
await b.req('assoc:join', { code, name: 'Боби', token: 'tb' });
check('start refused with 2 players', (await a.req('assoc:start')).error === E.ERRORS.tooFew);
check('guest cannot start', (await b.req('assoc:start')).error === E.ERRORS.notHost);
await c.req('assoc:join', { code: code.toLowerCase(), name: 'Цеци', token: 'tc' });
await settle();
check('all see 3 players in the lobby', [a, b, c].every((x) => x.view.players.length === 3 && x.view.phase === 'lobby'));

// 7th client / full room is covered by the engine; here the late join and bad room
const late = new Client('tl'); await late.open();
check('unknown room: reason', (await late.req('assoc:join', { code: 'ZZZZZZ', name: 'X', token: 'tl' })).error === E.ERRORS.notFound);
check('start works', (await a.req('assoc:start')).error === undefined);
const late2 = new Client('tl2'); await late2.open();
check('invite after the start: partie started', (await late2.req('assoc:join', { code, name: 'Късен', token: 'tl2' })).error === E.ERRORS.started);
await settle();
check('same phase for everyone', [a, b, c].every((x) => x.view.phase === 'hints' && x.view.round === 0));
const table = a.view.table;
check('same 6 cards', JSON.stringify(b.view.table) === JSON.stringify(table) && table.length === 6);
check('stale/foreign move refused', (await b.req('assoc:hints', { round: 0, cards: [table[0], table[1]], hints: ['a', 'b'] })).error === E.ERRORS.notLeader);
check('bad pair refused', (await a.req('assoc:hints', { round: 0, cards: [table[0], table[0]], hints: ['a', 'b'] })).error === E.ERRORS.badCards);
check('hints ok', (await a.req('assoc:hints', { round: 0, cards: [table[0], table[1]], hints: ['луна', 'ключ'] })).error === undefined);
await settle();
check('guessers get hints but never the target', b.view.hints?.[0] === 'луна' && b.view.mine === null && !b.log.some((l) => l.includes('"target"') && JSON.parse(l).payload?.result?.target));
check('answer ok', (await b.req('assoc:answer', { round: 0, cards: [table[0], table[2]] })).error === undefined);
check('second confirmation refused', (await b.req('assoc:answer', { round: 0, cards: [table[0], table[1]] })).error === E.ERRORS.already);
await settle();
check('c does not see b\'s answer', c.view.mine === null && c.view.players.find((p) => p.id === 'p2').done === true);

// reload b: the old socket drops, a new one resumes with the token
b.ws.close(); await settle();
check('a sees b disconnected', a.view.players.find((p) => p.id === 'p2').connected === false);
const b2 = new Client('tb'); await b2.open();
const forger = new Client('x'); await forger.open();
check('resume with a wrong token fails', (await forger.req('assoc:resume', { code, token: 'forged' })).error === E.ERRORS.badToken);
const res = await b2.req('assoc:resume', { code, token: 'tb' });
await settle();
check('resume restores seat, answer and timer', res.payload.playerId === 'p2' && b2.view.mine?.join() === [table[0], table[2]].join() && b2.view.remaining <= E.GUESS_TIME);

// c answers → reveal with points once
await c.req('assoc:answer', { round: 0, cards: [table[0], table[1]] });
await settle();
check('reveal for everyone with the target and the gains', [a, b2, c].every((x) => x.view.phase === 'reveal' && x.view.result?.gains.p3 === 2 && x.view.result?.gains.p2 === 1 && x.view.result?.gains.p1 === 1), JSON.stringify(a.view.result?.gains));
const scoreAfter = JSON.stringify(a.view.players.map((p) => p.score));
await c.req('assoc:answer', { round: 0, cards: [table[0], table[1]] });
await settle();
check('re-delivered message adds no points', JSON.stringify(a.view.players.map((p) => p.score)) === scoreAfter);

// deadlines are the server's: jump the clock past the reveal and the next hint phase
clock += E.REVEAL_TIME + 1; srv.sweep(); await settle();
check('next round by the server clock', a.view.phase === 'hints' && a.view.round === 1 && a.view.players.find((p) => p.id === 'p2').leader);
clock += E.HINT_TIME + E.REVEAL_TIME + E.HINT_TIME + E.REVEAL_TIME + 10; srv.sweep(); await settle();
check('missed phases end by the server deadline → final with standings', a.view.phase === 'final' && a.view.standings.length === 3 && JSON.stringify(a.view.standings) === JSON.stringify(c.view.standings));

// garbage input is ignored
a.ws.send('not json'); a.ws.send(JSON.stringify({ type: 5 })); await settle();
check('server survives garbage', (await a.req('assoc:sync')).error === undefined);

// seven clients in one room
const big = [];
for (let i = 0; i < 7; i++) { const k = new Client(`z${i}`); await k.open(); big.push(k); }
const room7 = (await big[0].req('assoc:create', { name: 'Z0', token: 'z0' })).payload.code;
let lastErr = '';
for (let i = 1; i < 7; i++) lastErr = (await big[i].req('assoc:join', { code: room7, name: `Z${i}`, token: `z${i}` })).error ?? '';
check('7th client gets the room-full message', lastErr === E.ERRORS.full, lastErr);

srv.close();
console.log(failures ? `\n${failures} FAILED` : '\nall passed');
process.exit(failures ? 1 : 0);
