/** Belot through a server: the tables (server/), what each player gets, and the game that shows it (BelotOnline). */
import './dom';
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { BehaviorSubject, Subject, filter, map } from 'rxjs';
import { cardCode } from '../../../src/components';
import type { GameNetwork, NetState, ServerSession, WireMessage } from '../../../src/game/base/GameNetwork';
import { BelotOnline } from '../../../src/game/belot/BelotOnline';
import { chooseCall, chooseCard } from '../../../src/game/belot/bot';
import type { Outcome } from '../../../src/game/online/meeting';
import { DEFAULT_BELOT_CONFIG } from '../../../src/game/belot/config';
import { onlineBase } from '../../../src/game/belot/tableView';
import { BelotServer, type BelotIdentity, type BelotResult, type TablePace, type TableView } from '../../../src/game/belot/server';
import { sleep, until } from './app';

/** Quick tables; a turn is long enough for a busy machine, unless a test is about time running out. */
const PACE: TablePace = { turn: 5000, away: 1, trick: 1, score: 5000, empty: 60 };

/** One connection: it keeps every frame and plays when told to. */
class Player {
    readonly frames: WireMessage[] = [];
    readonly session: ServerSession;
    /** Plays its turns like the computer opponent. */
    plays = false;
    /** The answer to the players who were found; null: none. */
    accepts: boolean | null = true;
    private seen = 0;

    constructor(server: BelotServer, readonly identity: BelotIdentity) {
        this.session = server.connect({ send: (frame) => { this.frames.push(frame); if (frame.type === 'match:found' && this.accepts !== null) this.ask('match:answer', { yes: this.accepts }); if (this.plays) setTimeout(() => this.act(), 0); } }, identity);
    }
    get id(): string {
        return JSON.stringify([this.identity.operator, this.identity.player, this.identity.botName]);
    }
    get views(): TableView[] {
        return this.frames.filter((f) => f.type === 'belot:view' && f.payload).map((f) => f.payload as TableView);
    }
    get view(): TableView {
        return this.views.at(-1)!;
    }
    /** What came with the last message of this kind. */
    last(type: string): any {
        return this.frames.filter((f) => f.type === type).at(-1)?.payload;
    }
    has(type: string): boolean {
        return this.frames.some((f) => f.type === type && !f.replyTo);
    }
    /** A request; the error of its answer. */
    ask(type: string, payload?: object): string | undefined {
        const id = String(this.frames.length);
        this.session.receive({ type, payload, id, ts: 0 });
        return this.frames.find((f) => f.replyTo === id)?.error;
    }
    act(): void {
        const v = this.view;
        if (!v || v.revision === this.seen) return;
        const { revision } = v;
        if (v.phase === 'handOver') this.ask('belot:next', { revision });
        if (v.turn !== 'south') return;
        this.seen = revision;
        const state = { ...v, seat: 'south' as const };
        if (v.phase === 'bidding') this.ask('belot:bid', { revision, call: chooseCall({ ...state, legal: v.bids }) });
        else this.ask('belot:play', { revision, card: chooseCard({ ...state, contract: v.contract!, legal: v.playable }) });
    }
}

function tableOf(t: TestContext, pace: Partial<TablePace> = {}, identities: BelotIdentity[] = person('Ана', 'Борис', 'Вера', 'Георги'), meetPace = 1) {
    let seed = 7;
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const server = new BelotServer({ random, pace: { ...PACE, ...pace }, meetPace });
    t.after(() => server.dispose());
    const results: BelotResult[] = [];
    const outcomes: Outcome[] = [];
    const quits: [string, string][] = [];
    server.onOutcome = (outcome) => outcomes.push(outcome);
    server.onQuit = (id, how) => quits.push([id, how]);
    server.onResult = (result) => results.push(result);
    const players = identities.map((identity) => new Player(server, identity));
    for (const player of players) player.ask('belot:join');
    return { server, results, outcomes, quits, players };
}
const person = (...names: string[]): BelotIdentity[] => names.map((name, i) => ({ operator: 'gamuko', player: 'p' + i, name, rating: 1200 + i }));
const persona = (...names: string[]): BelotIdentity[] => names.map((name) => ({ operator: '', player: name, name, rating: 1500 }));

test('four people get one table: their own cards only, names and ratings from their own seat', (t) => {
    const { server, players: [ana, boris, vera, georgi] } = tableOf(t);
    assert.deepEqual(ana.frames.filter((f) => f.type === 'belot:waiting').map((f) => (f.payload as { count: number }).count), [1, 2, 3]);
    assert.equal(server.roomCount, 1);
    assert.deepEqual(server.waitingIds, []);
    const hands = [ana, boris, vera, georgi].flatMap((p) => p.view.hand.map(cardCode));
    assert.equal(new Set(hands).size, 20);
    for (const key of ['hands', 'stock', 'shuffle', 'dealQueue']) assert.ok(!(key in ana.view), key);
    assert.deepEqual(ana.view.names, { east: 'Борис', north: 'Вера', west: 'Георги' });
    assert.deepEqual(boris.view.names, { east: 'Вера', north: 'Георги', west: 'Ана' });
    assert.deepEqual(boris.view.ratings, { south: 1201, east: 1202, north: 1203, west: 1200 });
    assert.equal(JSON.stringify(ana.frames).includes('"p1"'), false, 'the others` ids stay on the server');
    // the first on turn has the whole time, everybody sees it
    assert.deepEqual([ana.view.turn, boris.view.turn], ['south', 'west']);
    assert.ok(boris.view.clock!.total === 5000 && boris.view.clock!.left > 4000);
    assert.equal(boris.ask('belot:bid', { call: 'S', revision: 1 }), 'turn');
    assert.equal(ana.ask('belot:bid', { call: 'DOUBLE', revision: 1 }), 'bid');
    assert.equal(ana.ask('belot:play', { card: ana.view.hand[0], revision: 1 }), 'command');
    assert.equal(ana.ask('belot:bid', { call: 'S', revision: 0 }), 'stale');
    assert.equal(ana.ask('belot:bid', { call: 'S', revision: 1 }), undefined);
    assert.deepEqual(vera.view.lastCall, { seat: 'north', call: 'S' });
});

test('a whole match: both teams see the same score, announcements are said once, the result goes out once', async (t) => {
    const { server, results, players } = tableOf(t);
    for (const player of players) { player.plays = true; player.act(); }
    await until(() => results.length > 0, 60_000);
    const [ana, boris] = players;
    assert.equal(ana.view.phase, 'matchOver');
    const { us, them } = ana.view.points;
    assert.deepEqual(boris.view.points, { us: them, them: us });
    assert.deepEqual(results, [{ teams: [[players[0].id, players[2].id], [players[1].id, players[3].id]], winner: us > them ? 0 : 1 }]);
    assert.equal(server.roomCount, 0, 'the table is free');
    const ends = (p: Player) => p.views.filter((v) => v.phase === 'handOver' || v.phase === 'matchOver');
    const total = ends(ana).reduce((sum, v) => sum + v.score!.gamePoints.us, 0);
    assert.equal(total, us, 'the scores of the hands add up');
    ends(ana).forEach((v, i) => {
        const other = ends(boris)[i].score!;
        assert.deepEqual([other.gamePoints.us, other.cards.them, other.outcome], [v.score!.gamePoints.them, v.score!.cards.us, v.score!.outcome]);
        assert.equal(v.score!.contract.bidder, v.contract!.bidder);
    });
    const said = ana.views.filter((v) => v.said);
    assert.ok(said.length > 0, 'nobody announced anything in a whole match');
    assert.ok(said.every((v) => v.said!.declarations.length || v.said!.belot));
    assert.ok(ana.views.every((v) => !v.away?.length));
    // a new match is another search
    ana.plays = false;
    ana.ask('belot:join');
    assert.deepEqual(server.waitingIds, [ana.id]);
    server.setRating(ana.id, 1216);
    assert.equal(server.ratingOf(ana.id), 1216);
});

test('the time runs out: the player has lost and is away from the table, the others play on with a bot', async (t) => {
    const { server, outcomes, quits, players: [ana, boris, vera, georgi] } = tableOf(t, { turn: 400 });
    // the others are asked first: with everybody's consent the turn has its whole time once more
    await until(() => boris.has('match:late'));
    assert.equal(ana.last('match:late').own, true);
    assert.equal(boris.ask('belot:bid', { revision: boris.view.revision, call: 'PASS' }), 'stale', 'the table waits');
    for (const player of [boris, vera]) player.ask('match:more', { yes: true });
    assert.equal(ana.has('match:more'), false, 'one has not answered yet');
    georgi.ask('match:more', { yes: true });
    assert.deepEqual(ana.last('match:more'), { name: 'Ана', own: true, yes: true });
    assert.ok(ana.view.clock!.left > 300 && ana.view.turn === 'south');
    // it runs out again, and one refusal is enough
    await until(() => boris.frames.filter((f) => f.type === 'match:late').length === 2);
    for (const player of [boris, vera, georgi]) { player.plays = true; player.act(); }
    vera.ask('match:more', { yes: false });
    await until(() => ana.has('match:end'));
    assert.deepEqual(ana.last('match:end'), { won: false, why: 'time' });
    assert.deepEqual(outcomes, [{ won: [], lost: [ana.id], drew: [], against: [boris.id, georgi.id] }]);
    assert.deepEqual(quits, [], 'too slow is a loss, not a game that was left');
    assert.deepEqual(boris.last('match:gone'), { name: 'Ана', why: 'time' });
    assert.deepEqual(boris.view.away, ['west']);
    await until(() => boris.views.some((v) => v.phase === 'handOver'), 20_000);
    assert.ok(boris.views.some((v) => v.phase === 'handOver'), 'the others finish the hand');
    assert.equal(server.openTable({ operator: 'gamuko', player: 'p0' }), null);
});

test('whoever leaves loses and looks for another table; the others finish with a bot in the seat', async (t) => {
    const { server, results, outcomes, quits, players } = tableOf(t);
    const [ana, ...others] = players;
    ana.ask('belot:leave');
    assert.deepEqual(server.waitingIds, [ana.id]);
    assert.deepEqual(outcomes[0].lost, [ana.id]);
    assert.deepEqual(quits, [[ana.id, 'leave']]);
    const before = ana.views.length;
    for (const player of others) { player.plays = true; player.act(); }
    await until(() => results.length > 0, 60_000);
    assert.equal(ana.views.length, before, 'nothing more from the table that was left');
    assert.deepEqual(others[0].view.away, ['west']);
    const [{ teams }] = results;
    assert.deepEqual(teams, [[players[2].id], [players[1].id, players[3].id]], 'who left has lost already');
});

test('a whole team left: the others have won and say whether they play on with bots', async (t) => {
    const { server, results, outcomes, players: [ana, boris, vera, georgi] } = tableOf(t, {}, undefined, 0.02);
    ana.ask('match:leave');
    assert.equal(boris.has('match:left'), false, 'the partner still plays');
    vera.ask('match:leave');
    assert.deepEqual(outcomes[1], { won: [boris.id, georgi.id], lost: [vera.id], drew: [], against: [boris.id, georgi.id] });
    assert.equal(boris.last('match:left').won, true);
    assert.equal(boris.ask('belot:bid', { revision: boris.view.revision, call: 'PASS' }), 'stale', 'the match waits for the answer');
    boris.ask('match:bot', { yes: true });
    // no answer in time: away as a winner
    await until(() => georgi.has('match:end'));
    assert.deepEqual(georgi.last('match:end'), { won: true, why: 'left' });
    assert.equal(server.roomCount, 1, 'Борис plays on');
    boris.ask('match:leave');
    assert.equal(server.roomCount, 0);
    assert.deepEqual([outcomes.length, results.length], [2, 0], 'the match was decided already');
});

test('the four who are found see each other`s games first; who refuses waits for others', (t) => {
    const { server, players } = tableOf(t, {}, person('Ана', 'Борис', 'Вера'));
    const record = { rating: 1300, wins: 4, losses: 2, leaves: 1, drops: 3 };
    const georgi = new Player(server, { operator: 'gamuko', player: 'g', name: 'Георги', record });
    georgi.accepts = null;
    georgi.ask('belot:join');
    const [ana] = players;
    assert.deepEqual(ana.last('match:found').players.at(-1), { name: 'Георги', record });
    assert.equal(ana.views.length, 0, 'nobody plays before everybody has accepted');
    assert.deepEqual(ana.last('match:accepted'), { count: 3, of: 4 });
    georgi.ask('match:answer', { yes: false });
    assert.deepEqual([ana.last('match:off'), georgi.last('match:off')], [{ own: false, name: 'Георги' }, { own: true }]);
    assert.deepEqual(server.waitingIds, [...players.map((p) => p.id), georgi.id], 'the three wait before the one who refused');
    const [dora] = [new Player(server, { operator: 'gamuko', player: 'd', name: 'Дора' })];
    dora.ask('belot:join');
    assert.equal(ana.views.length, 1, 'the three got a new fourth');
    assert.deepEqual(server.waitingIds, [georgi.id]);
});

test('a lost connection keeps the seat; with nobody left the match is broken off as a loss', async (t) => {
    const { server, results, outcomes, quits, players: [ana, ...bots] } = tableOf(t, {}, [...person('Ана'), ...persona('Gogata_83', 'Мария_Варна', 'Super_Player')]);
    assert.deepEqual(ana.view.bots, {}, 'a bot-player is not told from a person');
    assert.deepEqual(ana.view.names, { east: 'Gogata_83', north: 'Мария_Варна', west: 'Super_Player' });
    const cards = ana.view.hand;
    ana.session.close();
    const again = new Player(server, ana.identity);
    again.ask('belot:join');
    assert.deepEqual(again.view.hand, cards);
    await sleep(PACE.empty * 2);
    assert.equal(server.roomCount, 1, 'back in time');
    assert.equal(server.openTable(ana.identity)!.opponents.length, 2, 'the lobby knows about the match');
    again.session.close();
    await until(() => results.length > 0);
    assert.deepEqual(results, [{ teams: [[ana.id, bots[1].id], [bots[0].id, bots[2].id]], winner: 1 }]);
    assert.ok(bots.every((bot) => bot.has('belot:expired')));
    assert.equal(server.roomCount, 0);
    // leaving is the same, at once
    const boris = new Player(server, { operator: 'gamuko', player: 'b' });
    boris.ask('belot:join');
    for (const bot of bots) bot.ask('belot:join');
    boris.ask('belot:leave');
    assert.deepEqual(outcomes.at(-1)!.lost, [boris.id]);
    assert.deepEqual(quits.at(-1), [boris.id, 'leave']);
});

test('bots sit only beside those who agreed; who waits for people goes on waiting', (t) => {
    const { server, players: [ana, boris] } = tableOf(t, {}, person('Ана', 'Борис'));
    assert.equal(ana.ask('belot:bot'), undefined);
    assert.equal(server.botWanted, false, 'agreed before anybody asked');
    assert.equal(server.offerBot(), true);
    assert.equal(server.offerBot(), false, 'asked once');
    assert.ok(ana.has('belot:botOffer') && boris.has('belot:botOffer'));
    ana.ask('belot:bot');
    boris.ask('belot:wait');
    assert.ok(server.waitingSince > 0);
    assert.deepEqual([server.botWanted, server.botSeats], [true, 3]);
    for (const botName of ['Алекс', 'Крис', 'Сами']) new Player(server, { operator: '', player: botName, botName }).ask('belot:join');
    assert.deepEqual(ana.view.bots, { east: 'Алекс', north: 'Крис', west: 'Сами' });
    assert.equal(boris.views.length, 0);
    assert.deepEqual([server.waitingIds, server.botWanted], [[boris.id], false]);
    assert.equal(server.offerBot(), true, 'after „keep waiting“ the question may come again');
});

test('the next deal comes when everybody has read the score, or after its time', async (t) => {
    const { players } = tableOf(t);
    for (const player of players) { player.plays = true; player.act(); }
    const slow = players[3];
    const act = slow.act;
    slow.act = function () { if (this.view.phase !== 'handOver') act.call(this); };
    await until(() => slow.view.phase === 'handOver', 20_000);
    await sleep(50);
    assert.equal(slow.view.phase, 'handOver', 'dealt while somebody still read the score');
    slow.plays = false;
    slow.ask('belot:next', { revision: slow.view.revision });
    assert.equal(slow.view.phase, 'bidding');
    assert.equal(slow.view.hand.length, 5);
});

test('the view of an online table: names, notes and cards left, also from a server that sends less', () => {
    const texts = DEFAULT_BELOT_CONFIG.texts.online;
    const c = (rank: string, suit: string) => ({ rank, suit }) as TableView['hand'][number];
    const view: TableView = {
        bots: { west: 'Алекс' }, names: { east: 'Gogata_83' }, ratings: { south: 1200.4, east: 1312 }, away: ['east'], played: [], revision: 4, phase: 'playing',
        turn: 'north', dealer: 'west', hand: [c('7', 'S'), c('8', 'S')], playable: [], bids: [], trick: [{ seat: 'south', card: c('9', 'S') }, { seat: 'east', card: c('A', 'S') }],
        contract: { bid: 'S', bidder: 'south', multiplier: 1 }, points: { us: 0, them: 0 },
    };
    const table = onlineBase(view, texts);
    assert.deepEqual(table.names, { south: 'Ти', east: 'Gogata_83', north: 'Партньор', west: 'Бот Алекс' });
    assert.deepEqual(table.notes, { south: '1200', east: texts.away, north: '', west: '' });
    assert.deepEqual(table.counts, { south: 2, east: 2, north: 3, west: 3 });
    const { names, ratings, away, ...old } = view;
    assert.ok(names && ratings && away);
    assert.deepEqual(onlineBase(old, texts).names, { south: 'Ти', east: 'Играч 2', north: 'Партньор', west: 'Бот Алекс' });
});

/** The online side of a game over a connection to `server` that the test drops and restores; `log`: what the game shows. */
function client(t: TestContext, server: BelotServer) {
    const state$ = new BehaviorSubject<NetState>('idle');
    const received = new Subject<WireMessage>();
    let session: ServerSession;
    const open = () => {
        session = server.connect({ send: (frame) => received.next(frame) }, { operator: 'gamuko', player: 'me' });
        state$.next('open');
    };
    let error: string | undefined;
    const watch = received.pipe(filter((f) => !!f.replyTo)).subscribe((f) => (error = f.error));
    // what the panel of the page does (core/net/MatchPanel)
    const meet = received.pipe(filter((f) => f.type === 'match:found')).subscribe(() => session.receive({ type: 'match:answer', payload: { yes: true }, ts: 0 }));
    t.after(() => meet.unsubscribe());
    t.after(() => watch.unsubscribe());
    const network = {
        kind: 'mock', state$, connect: async () => open(), destroy: () => session.close(),
        request: async (type: string, payload?: unknown) => {
            error = undefined;
            session.receive({ type, payload, id: 'r', ts: 0 });
            if (error) throw new Error(error);
        },
        messages: (type: string) => received.pipe(filter((f) => f.type === type && !f.replyTo), map((f) => f.payload)),
    } as unknown as GameNetwork;
    const log: string[] = [];
    const online = new BelotOnline(network, DEFAULT_BELOT_CONFIG.texts.online, {
        table: (view, previous) => log.push(`table ${view.revision}${previous ? '' : ' new'}`),
        standby: (text, clear) => log.push((clear ? 'empty: ' : 'line: ') + text),
        question: (question) => log.push(question ? 'ask: ' + question.buttons.map((b) => b.value).join() : 'asked no more'),
        notice: (text) => log.push('notice: ' + text),
    });
    online.start();
    t.after(() => online.destroy());
    const lose = () => { session.close(); state$.next('reconnecting'); };
    return { online, log, open, lose };
}

test('the online side of the game: the search, the question about bots, the table, a lost connection', async (t) => {
    const server = new BelotServer({ pace: PACE });
    t.after(() => server.dispose());
    const { online, log, open, lose } = client(t, server);
    await sleep(1);
    assert.deepEqual(log.splice(0), ['empty: Търсене на играчи…', 'empty: Търсене на играчи · 1 от 4']);
    server.offerBot();
    assert.deepEqual(log.splice(0), ['ask: bots,no']);
    online.answer('back'); // closed without a choice: keep waiting
    assert.equal(server.botWanted, false);
    server.offerBot();
    online.answer('bots');
    assert.equal(server.botWanted, true);
    log.length = 0;
    const bots = ['Алекс', 'Крис', 'Сами'].map((botName) => new Player(server, { operator: '', player: botName, botName }));
    for (const bot of bots) { bot.plays = true; bot.ask('belot:join'); }
    assert.equal(log.filter((line) => line === 'table 1 new').length, 1);
    online.send('bid', { call: 'DOUBLE' });
    await sleep(1);
    assert.equal(log.at(-1), 'notice: Действието не е прието');
    // a lost connection: the line stays over the table, and the same table goes on
    log.length = 0;
    const { hand } = online.table!;
    lose();
    assert.deepEqual(log.splice(0), ['line: Възстановяване на връзката…']);
    open();
    await sleep(1);
    assert.ok(log.length && log.every((line) => /^(table|ask|asked)/.test(line)), log.join(' | '));
    assert.ok(online.table!.hand.length <= hand.length || online.table!.phase === 'playing');
    online.leave();
    await sleep(1);
    assert.equal(online.table, null);
    assert.equal(log.at(-1), 'empty: Търсене на играчи · 1 от 4');
});

test('after a match a restored connection starts no new search by itself', async (t) => {
    const server = new BelotServer({ pace: PACE });
    t.after(() => server.dispose());
    const { online, open, lose } = client(t, server);
    await sleep(1);
    const others = persona('Б', 'В', 'Г').map((identity) => new Player(server, identity));
    for (const other of others) other.ask('belot:join');
    online.table = { ...online.table!, phase: 'matchOver' };
    lose();
    open();
    await sleep(1);
    assert.equal(online.table?.phase, 'matchOver');
    online.join();
    await sleep(1);
    assert.equal(online.table?.phase, 'bidding', 'only the player asks for another table');
});
