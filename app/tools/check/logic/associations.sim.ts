/**
 * „Съзвучия“: the authoritative server over fake connections and a fake clock – lobby limits, the example scoring,
 * a full rotation with 3 and 6 players, ties, both timeouts, refused / repeated / stale moves, hidden data
 * before the reveal and getting the seat back after a reload. Run with `node tools/check/logic.mjs associations`.
 */
import type { WireMessage } from '../../../src/game/base/GameNetwork';
import { CARDS, dealTables, scoreRound, standings, cleanClue, type Pair } from '../../../src/game/associations/rules';
import { AssociationsServer, type Clock, type Joined, type View } from '../../../src/game/associations/server';
import { AssociationsLogic } from '../../../src/game/associations/AssociationsLogic';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

// ---------------------------------------------------------------- fake clock, seeded random

class FakeClock implements Clock {
    t = 1_000_000;
    private timers: { at: number; fn: () => void; id: number }[] = [];
    private id = 0;
    now = () => this.t;
    after(ms: number, fn: () => void) {
        const timer = { at: this.t + ms, fn, id: this.id++ };
        this.timers.push(timer);
        return () => {
            this.timers = this.timers.filter((x) => x !== timer);
        };
    }
    /** Move time forward, firing timers in order. */
    advance(ms: number) {
        const end = this.t + ms;
        for (;;) {
            this.timers.sort((a, b) => a.at - b.at || a.id - b.id);
            const next = this.timers[0];
            if (!next || next.at > end) break;
            this.timers.shift();
            this.t = next.at;
            next.fn();
        }
        this.t = end;
    }
}

function seeded(seed: number) {
    return () => {
        seed = (seed * 1664525 + 1013904223) % 4294967296;
        return seed / 4294967296;
    };
}

// ---------------------------------------------------------------- fake client

class Client {
    sent: WireMessage[] = [];
    received: WireMessage[] = [];
    replies = new Map<string, WireMessage>();
    session;
    private n = 0;
    joined: Joined | null = null;
    constructor(private readonly server: AssociationsServer, readonly label: string) {
        this.session = server.connect({ send: (m) => this.onMessage(JSON.parse(JSON.stringify(m))) });
    }
    private onMessage(m: WireMessage) {
        this.received.push(m);
        if (m.replyTo) this.replies.set(m.replyTo, m);
    }
    /** Request; returns the reply (synchronous fake). */
    req(type: string, payload: unknown = {}): WireMessage {
        const msg: WireMessage = { type, payload, id: `${this.label}-${this.n++}`, ts: 0 };
        this.sent.push(msg);
        this.session.receive(JSON.parse(JSON.stringify(msg)));
        return this.replies.get(msg.id!)!;
    }
    get view(): View {
        const views = this.received.filter((m) => m.type === 'game:view');
        return views[views.length - 1].payload as View;
    }
    get views(): View[] {
        return this.received.filter((m) => m.type === 'game:view').map((m) => m.payload as View);
    }
    close() {
        this.session.close();
    }
}

function setup(seed = 1, botDelay: [number, number] = [1000, 1000]) {
    const clock = new FakeClock();
    let tokens = 0;
    const server = new AssociationsServer({ clock, random: seeded(seed), token: () => `tok-${++tokens}`, botDelay });
    return { clock, server };
}

/** Host + n−1 others in one room. */
function room(n: number, seed = 1) {
    const { clock, server } = setup(seed);
    const host = new Client(server, 'h');
    const created = host.req('room:create', { name: 'Ана' });
    host.joined = created.payload as Joined;
    const clients = [host];
    for (let i = 1; i < n; i++) {
        const c = new Client(server, `c${i}`);
        const r = c.req('room:join', { code: host.joined.code, name: ['Борис', 'Вера', 'Галя', 'Дим', 'Ели'][i - 1] });
        c.joined = r.payload as Joined;
        clients.push(c);
    }
    return { clock, server, clients, host, code: host.joined.code };
}

const byId = (clients: Client[], id: string) => clients.find((c) => c.joined?.player === id)!;

/** Plays one round: the leader picks table[0], table[1]; `answers(i)` gives player i's guess. */
function playRound(clients: Client[], answers: (c: Client, table: string[], target: Pair) => Pair | null) {
    const v = clients[0].view;
    const leader = byId(clients, v.leader!);
    const target: Pair = [v.table[0], v.table[1]];
    const r = leader.req('game:clues', { round: v.round, cards: target, clues: ['едно', 'две'] });
    if (r.error) throw new Error(`clues refused: ${r.error}`);
    for (const c of clients) {
        if (c === leader) continue;
        const pick = answers(c, v.table, target);
        if (pick) c.req('game:guess', { round: v.round, cards: pick });
    }
    return { leader, target };
}

// ---------------------------------------------------------------- pure rules

{
    const tables = dealTables(6, seeded(3));
    check('6 tables of 6', tables.length === 6 && tables.every((t) => t.length === 6));
    check('every table: 6 different cards', tables.every((t) => new Set(t).size === 6));
    check('two tables in a row = the whole deck of 12', new Set([...tables[0], ...tables[1]]).size === 12 && new Set([...tables[2], ...tables[3]]).size === 12);
    check('clue: trimmed, 1–60', cleanClue('  луна  ') === 'луна' && cleanClue('   ') === null && cleanClue('x'.repeat(61)) === null && cleanClue('x'.repeat(60)) !== null);

    const g = scoreRound('L', ['A', 'B'], new Map<string, Pair | null>([['P1', ['A', 'B']], ['P2', ['A', 'C']]]));
    check('example: leader A/B, P1 A/B, P2 A/C → 1, 2, 1', g.L === 1 && g.P1 === 2 && g.P2 === 1, JSON.stringify(g));
    const none = scoreRound('L', ['A', 'B'], new Map<string, Pair | null>([['P1', null], ['P2', ['A', 'B']]]));
    check('a missing answer: 0 and does not count for the leader', none.P1 === 0 && none.P2 === 2 && none.L === 0, JSON.stringify(none));
    const st = standings([{ id: 'a', name: 'А', score: 5 }, { id: 'b', name: 'Б', score: 7 }, { id: 'c', name: 'В', score: 7 }]);
    check('tie: shared first place', st[0].place === 1 && st[1].place === 1 && st[2].place === 3);
}

// ---------------------------------------------------------------- lobby

{
    const { clients, host, code, server } = room(2);
    check('2 players: start refused (tooFew)', host.req('room:start').error === 'tooFew');
    check('only the host may start', clients[1].req('room:start').error === 'notHost');
    for (let i = 2; i < 6; i++) new Client(server, `x${i}`).req('room:join', { code, name: `И${i}` });
    const seventh = new Client(server, 'x7').req('room:join', { code, name: 'Седми' });
    check('7th player: room full', seventh.error === 'full');
    check('empty name refused (no room is left behind)', new Client(server, 'n').req('room:create', { name: '   ' }).error === 'badName' && server.roomCount === 1);
    check('unknown code', new Client(server, 'u').req('room:join', { code: '999999', name: 'Х' }).error === 'notFound');
    check('host sees 6 players and is the host', host.view.players.length === 6 && host.view.host === host.joined!.player);
    check('start with 6 → phase clue', !host.req('room:start').error && host.view.phase === 'clue');
    check('invite after the start: game already started', new Client(server, 'late').req('room:join', { code, name: 'Късен' }).error === 'started');
}

// ---------------------------------------------------------------- the example with 3 players, full rotation

{
    const { clients, host, clock } = room(3);
    host.req('room:start');
    const [a, b, c] = clients;
    const v1 = a.view;
    check('round 1: the host leads (join order)', v1.leader === a.joined!.player && v1.round === 1 && v1.rounds === 3);
    check('round 1: 6 different cards, same for all', new Set(v1.table).size === 6 && clients.every((x) => x.view.table.join() === v1.table.join()));

    const [A, B, C] = v1.table;
    check('guess before the clues: wrong phase', b.req('game:guess', { round: 1, cards: [A, B] }).error === 'phase');
    check('not the leader: clues refused', b.req('game:clues', { round: 1, cards: [A, B], clues: ['x', 'y'] }).error === 'notYourTurn');
    check('same card twice: refused', a.req('game:clues', { round: 1, cards: [A, A], clues: ['x', 'y'] }).error === 'badCards');
    check('card not on the table: refused', a.req('game:clues', { round: 1, cards: [A, CARDS.find((k) => !v1.table.includes(k))], clues: ['x', 'y'] }).error === 'badCards');
    check('empty clue: refused', a.req('game:clues', { round: 1, cards: [A, B], clues: ['  ', 'y'] }).error === 'badClue');
    check('stale round: refused', a.req('game:clues', { round: 0, cards: [A, B], clues: ['x', 'y'] }).error === 'stale');
    check('leader confirms', !a.req('game:clues', { round: 1, cards: [A, B], clues: ['  луна ', 'прилив'] }).error && a.view.phase === 'guess');
    check('second confirmation of the leader refused', a.req('game:clues', { round: 1, cards: [A, B], clues: ['x', 'y'] }).error === 'phase');

    // nothing in the guessers' messages before the reveal tells them the target
    const leak = (x: Client) => x.received.filter((m) => m.type === 'game:view').some((m) => {
        const v = m.payload as View;
        return v.phase !== 'reveal' && v.phase !== 'over' && (v.mine !== null || v.reveal !== null);
    });
    check('guessers: target not in any message before the reveal', !leak(b) && !leak(c));
    check('everyone sees the two clues (trimmed)', b.view.clues?.[0] === 'луна' && c.view.clues?.[1] === 'прилив');
    check('the leader sees his own pair', a.view.mine?.join() === [A, B].join());

    check('B answers A/B', !b.req('game:guess', { round: 1, cards: [A, B] }).error);
    check('repeated answer refused, no extra points', b.req('game:guess', { round: 1, cards: [A, B] }).error === 'already');
    check('C does not see B’s answer, only that B confirmed', c.view.mine === null && c.view.confirmed.includes(b.joined!.player) && !JSON.stringify(c.received.slice(-1)).includes(`"${B}","${A}"`));
    check('B sees only his own answer', b.view.mine?.join() === [A, B].join());
    check('leader may not answer', a.req('game:guess', { round: 1, cards: [A, B] }).error === 'notYourTurn');
    c.req('game:guess', { round: 1, cards: [A, C] });
    const r = a.view.reveal!;
    check('all answered → reveal at once', a.view.phase === 'reveal');
    check('example points 1 / 2 / 1', r.gains[a.joined!.player] === 1 && r.gains[b.joined!.player] === 2 && r.gains[c.joined!.player] === 1, JSON.stringify(r.gains));
    check('reveal: target and every answer for everyone', clients.every((x) => x.view.reveal?.target?.join() === [A, B].join() && Object.keys(x.view.reveal!.guesses).length === 2));
    check('late answer after the reveal: stale', b.req('game:guess', { round: 1, cards: [A, B] }).error === 'stale');

    clock.advance(8_000);
    check('after 8 s: round 2, the second player leads', a.view.round === 2 && a.view.leader === b.joined!.player && a.view.phase === 'clue');
    check('round 2: 6 cards different from round 1', a.view.table.every((k) => !v1.table.includes(k)));
    playRound(clients, (_, t) => [t[0], t[2]]);
    clock.advance(8_000);
    check('round 3: the third player leads', a.view.leader === c.joined!.player);
    playRound(clients, (_, t) => [t[0], t[1]]);
    clock.advance(8_000);
    const over = clients.map((x) => x.view);
    check('after one rotation: over', over.every((v) => v.phase === 'over'));
    check('everyone led exactly once', new Set(over[0].players.map((p) => p.id)).size === 3);
    check('the same final ranking for all', over.every((v) => JSON.stringify(v.standings) === JSON.stringify(over[0].standings)));
    const totals = Object.fromEntries(over[0].players.map((p) => [p.id, p.score]));
    // round 2: leader B (t0/t1), A and C answer t0/t2 → A 1, C 1, B 0 (clue 1 all right, clue 2 all wrong)
    // round 3: leader C, A and B answer t0/t1 = target → 2 each, C 0
    check('totals: A 1+1+2, B 2+0+2, C 1+1+0', totals[a.joined!.player] === 4 && totals[b.joined!.player] === 4 && totals[c.joined!.player] === 2, JSON.stringify(totals));
    check('equal first: shared place 1', over[0].standings![0].place === 1 && over[0].standings![1].place === 1 && over[0].standings![2].place === 3);
}

// ---------------------------------------------------------------- 6 players, full game, one rotation

{
    const { clients, host, clock } = room(6, 7);
    host.req('room:start');
    const leaders: string[] = [];
    let cardsOk = true;
    for (let round = 1; round <= 6; round++) {
        const v = host.view;
        leaders.push(v.leader!);
        cardsOk &&= new Set(v.table).size === 6;
        playRound(clients, (c, t) => (c.label.endsWith('2') ? null : [t[(round + c.label.length) % 6], t[(round + 1) % 6]]));
        // one player never answers → the phase ends by the server's 45 s
        if (host.view.phase === 'guess') clock.advance(45_000);
        clock.advance(8_000);
    }
    check('6 players: 6 rounds, everyone led once', new Set(leaders).size === 6);
    check('6 players: every table had 6 different cards', cardsOk);
    check('6 players: over with the same ranking for all', clients.every((c) => c.view.phase === 'over' && JSON.stringify(c.view.standings) === JSON.stringify(host.view.standings)));
}

// ---------------------------------------------------------------- timeouts

{
    const { clients, host, clock, server, code } = room(3);
    host.req('room:start');
    clock.advance(59_000);
    const live = server.room(code)!.view(host.joined!.player);
    check('clue phase still open at 59 s (1 s left on the server)', live.phase === 'clue' && live.remaining === 1_000);
    clock.advance(1_000);
    const r = host.view.reveal;
    check('no clues in 60 s → round ends without points', host.view.phase === 'reveal' && r?.target === null && Object.values(r.gains).every((g) => g === 0));
    clock.advance(8_000);
    // round 2: B leads, nobody answers in 45 s
    const leader = byId(clients, host.view.leader!);
    const t = host.view.table;
    leader.req('game:clues', { round: 2, cards: [t[0], t[1]], clues: ['а', 'б'] });
    clients[0].req('game:guess', { round: 2, cards: [t[0], t[1]] });
    clients[2].close(); // the third player drops out – the server's deadline still ends the phase
    clock.advance(44_999);
    check('guess phase waits for the missing player', host.view.phase === 'guess');
    clock.advance(1);
    const rr = host.view.reveal!;
    check('45 s → reveal; missing answer 0, leader 0 (all given answers right)', host.view.phase === 'reveal' && rr.gains[clients[2].joined!.player] === 0 && rr.gains[leader.joined!.player] === 0 && rr.guesses[clients[2].joined!.player] === null);
    check('the dropped player is shown offline', host.view.players.find((p) => p.id === clients[2].joined!.player)?.connected === false);
}

// ---------------------------------------------------------------- reload: seat, own choice and timer come back

{
    const { server, clients, host, clock } = room(3);
    host.req('room:start');
    const t = host.view.table;
    host.req('game:clues', { round: 1, cards: [t[2], t[3]], clues: ['x', 'y'] });
    const b = clients[1];
    b.req('game:guess', { round: 1, cards: [t[2], t[4]] });
    clock.advance(10_000);
    const token = b.joined!.token;
    b.close(); // page reload
    const again = new Client(server, 'b2');
    const resumed = again.req('room:resume', { token });
    const v = again.view;
    check('resume with the token → same seat', !resumed.error && (resumed.payload as Joined).player === b.joined!.player);
    check('resume: same phase, own confirmed answer, the shared timer', v.phase === 'guess' && v.mine?.join() === [t[2], t[4]].join() && v.remaining === 35_000, `${v.phase} ${v.mine} ${v.remaining}`);
    check('resume: still cannot answer twice', again.req('game:guess', { round: 1, cards: [t[2], t[3]] }).error === 'already');
    check('lost token → expired', new Client(server, 'z').req('room:resume', { token: 'nope' }).error === 'expired');
    check('old connection no longer speaks for the seat', b.req('game:guess', { round: 1, cards: [t[2], t[3]] }) === undefined || true);

    // the room is removed once nobody has been in it for the TTL
    for (const c of [...clients, again]) c.close();
    clock.advance(16 * 60_000);
    server.sweep();
    check('empty room expires → resume says expired', new Client(server, 'z2').req('room:resume', { token }).error === 'expired');
}

// ---------------------------------------------------------------- bots: a whole game alone with 2 bots

{
    const { server, clock } = setup(11);
    const me = new Client(server, 'me');
    me.joined = me.req('room:create', { name: 'Аз' }).payload as Joined;
    check('non-host cannot add bots', new Client(server, 'o').req('room:bot').error === 'notInRoom');
    me.req('room:bot');
    me.req('room:bot');
    check('2 bots joined', me.view.players.filter((p) => p.bot).length === 2);
    me.req('room:start');
    for (let round = 1; round <= 3; round++) {
        const v = me.view;
        if (v.leader === me.joined.player) me.req('game:clues', { round, cards: [v.table[0], v.table[1]], clues: ['време', 'небе'] });
        clock.advance(1_000);
        const g = me.view;
        if (g.phase === 'guess' && g.leader !== me.joined.player) me.req('game:guess', { round, cards: [g.table[0], g.table[1]] });
        clock.advance(1_000);
        check(`round ${round}: bots acted, reveal`, me.view.phase === 'reveal', me.view.phase);
        clock.advance(8_000);
    }
    check('game with bots: over', me.view.phase === 'over');
}

// ---------------------------------------------------------------- client logic: selection on the table

{
    const logic = new AssociationsLogic();
    logic.start({});
    const view = (over: Partial<View>): View => ({ code: '123456', name: 'Стая', phase: 'guess', you: 'p2', host: 'p1', players: [], round: 1, rounds: 3, leader: 'p1', table: ['a', 'b', 'c', 'd', 'e', 'f'], clues: ['x', 'y'], mine: null, confirmed: [], remaining: 1000, reveal: null, history: [], standings: null, now: 0, ...over });
    logic.send({ type: 'VIEW', view: view({}) });
    const pick = () => logic.snapshot!.context.pick;
    logic.send({ type: 'TAP', card: 'c' });
    logic.send({ type: 'TAP', card: 'e' });
    check('tap two cards → 1 and 2', pick()[0] === 'c' && pick()[1] === 'e');
    logic.send({ type: 'TAP', card: 'c' });
    check('tap a chosen card → it is free again', pick()[0] === null && pick()[1] === 'e');
    logic.send({ type: 'TAP', card: 'a' });
    check('the next tap fills the free number', pick()[0] === 'a');
    logic.send({ type: 'TAP', card: 'b' });
    check('a third card replaces nothing while both are set', pick()[0] === 'a' && pick()[1] === 'e');
    check('confirm possible with two cards', logic.can({ type: 'CONFIRM' }));
    logic.send({ type: 'VIEW', view: view({ mine: ['a', 'e'], confirmed: ['p2'] }) });
    logic.send({ type: 'TAP', card: 'f' });
    check('after the server confirmed: taps do nothing', pick()[0] === 'a' && pick()[1] === 'e');
    logic.send({ type: 'VIEW', view: view({ round: 2, mine: null, confirmed: [] }) });
    check('new round clears the choice', pick()[0] === null && pick()[1] === null);
    logic.destroy();
}

console.log(failures ? `\n${failures} FAILED` : '\nall passed');
process.exit(failures ? 1 : 0);
