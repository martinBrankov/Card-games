// The common tables (app/src/game/online) behind the real gateway: many games in one process, people and bots at them.
import assert from 'node:assert/strict';
import test from 'node:test';
import { whenQuiet } from '../../quiet.mjs';
import { bundle, fake, freePort, key, service, sleep, until } from './service.mjs';

/** Starts the process of these games. `bots`: what the operators allow. */
async function tables(t, name, games, bots) {
    const people = new Map();
    let trouble = null;
    const auth = await fake(t, (path, { token, game }) => {
        if (trouble) return trouble();
        const [player, only, options] = people.get(token) ?? [];
        if (!player || only !== game) return { status: 403 };
        return { token, operator: 'gamuko', player, pool: 'p', name: player, ...options };
    });
    const settings = await fake(t, () => ({ pool: 'p' }));
    const RECORD = { rating: 1200, wins: 3, losses: 1, leaves: 2, drops: 0 };
    const players = await fake(t, (path, body) => {
        if (path === '/player') return { id: body.player, rating: 1200, record: RECORD };
        if (path === '/outcome') return { records: [...body.won, ...body.lost, ...body.drew].map(() => RECORD) };
        if (path === '/quit') return { record: RECORD };
        return { status: 404 };
    });
    const seats = await fake(t, (path, body) => (typeof bots === 'function' ? bots(path, body) : bots));
    const port = await freePort();
    const { child } = await service(t, bundle(t, name, games), port, {
        GAME_PORT: port, AUTH_PORT: auth.port, SETTINGS_PORT: settings.port, BOT_PORT: seats.port, PLAYERS_PORT: players.port,
        SERVICE_KEY: key('s'), BOT_KEY: key('b'), PLAYERS_KEY: key('g'), PERSONA_SEARCH_MS: '0-1', SESSION_CHECK_MS: 500, CLIENT_URL: 'http://127.0.0.1:5173/', PUBLIC_URL: '',
    });
    /** Redeems a ticket and opens the socket of a player; `frames`: what came. */
    const sit = async (player, game, target = game, { accepts = true, ...options } = {}) => {
        const token = Buffer.from(player + '/' + game).toString('base64url').padEnd(43, '0').slice(0, 43);
        people.set(token, [player, game, options]);
        const res = await fetch(`http://127.0.0.1:${port}/games/${game}`, { method: 'POST', headers: { authorization: 'Bearer ' + token } });
        assert.equal(res.status, 200);
        assert.match((await res.json()).url, new RegExp(`game=${game}&server=ws.*games%2F${game}(?:&|$)`));
        const cookie = res.headers.get('set-cookie').split(';')[0];
        const frames = [];
        const socket = new WebSocket(`ws://127.0.0.1:${port}/games/${target}`, { headers: { cookie } });
        socket.onmessage = (e) => {
            const frame = JSON.parse(e.data);
            frames.push(frame);
            if (frame.type === 'match:found' && accepts) socket.send(JSON.stringify({ type: 'match:answer', payload: { yes: true } }));
        };
        let state = '';
        socket.onopen = () => (state = 'open');
        socket.onclose = () => (state = 'closed');
        socket.onerror = () => {};
        await until(() => state);
        t.after(() => socket.close());
        return {
            frames,
            state: () => state,
            last: (type) => frames.filter((f) => f.type === type).at(-1)?.payload,
            send: (type, payload = {}) => socket.send(JSON.stringify({ type, payload })),
            close: () => socket.close(),
            /** What the lobby asks. */
            table: async () => (await fetch(`http://127.0.0.1:${port}/games/${target}`, { headers: { cookie } })).json(),
        };
    };
    /** Somebody who only watches: no session, `first` is what they say. */
    sit.watch = async (game, first, address = '1.1.1.1') => {
        const frames = [];
        const socket = new WebSocket(`ws://127.0.0.1:${port}/games/${game}?watch`, { headers: { 'x-forwarded-for': address } });
        let state = '';
        socket.onmessage = (e) => frames.push(JSON.parse(e.data));
        socket.onopen = () => (state = 'open');
        socket.onclose = (e) => (state = 'closed ' + e.code);
        socket.onerror = () => {};
        await until(() => state);
        t.after(() => socket.close());
        if (first && state === 'open') socket.send(typeof first === 'string' ? first : JSON.stringify(first));
        return { frames, state: () => state, last: (type) => frames.filter((f) => f.type === type).at(-1)?.payload, send: (text) => socket.send(text), close: () => socket.close() };
    };
    /** From now on the service of the sessions answers with `answer()`; null: as it should. */
    sit.trouble = (answer) => (trouble = answer);
    /** What the services of the bots and the players were told, by path. */
    sit.told = (path) => [...seats.asked, ...players.asked].filter((a) => a.path === path).map((a) => a.body);
    /** What the instance hears before a new version starts. */
    sit.people = () => new Promise((done) => (child.once('message', done), child.send('people')));
    return sit;
}

test('a new version waits while anybody is here, also for a lost connection in the middle of a game', async (t) => {
    const sit = await tables(t, 'tables', ['tic-tac-toe'], { enabled: false, delay: 10 });
    assert.equal(await sit.people(), 0);
    let ended = 0, over = false;
    const [ann, eve] = [await sit('ann', 'tic-tac-toe'), await sit('eve', 'tic-tac-toe')];
    const restart = whenQuiet(() => (over ? 0 : sit.people()), () => ended++, { every: 30, rounds: 3, log: () => {} });
    restart();
    restart();
    for (const player of [ann, eve]) player.send('table:join');
    await until(() => ann.last('table:view') && eve.last('table:view'));
    assert.equal(await sit.people(), 2);
    for (const player of [ann, eve]) player.close();
    await until(() => ann.state() === 'closed' && eve.state() === 'closed');
    await sleep(300);
    assert.equal(await sit.people(), 1, 'the unfinished table waits for them');
    assert.equal(ended, 0);
    const back = await sit('ann', 'tic-tac-toe');
    back.send('table:join');
    await until(() => back.last('table:start'));
    assert.equal(back.last('table:closed'), undefined);
    assert.equal(ended, 0);
    over = true;
    await until(() => ended);
    assert.equal(ended, 1);
});

test('whenQuiet: only after several quiet checks in a row, once, and not without an answer', async () => {
    const answers = [2, 0, 0, 1, null, 0, 0, 0, 0];
    let asked = 0, ended = 0;
    const restart = whenQuiet(() => { const n = answers[asked++]; if (n === null) throw Error('no answer'); return n; }, () => ended++, { every: 1, rounds: 3, log: () => {} });
    restart();
    restart();
    await until(() => ended);
    await sleep(30);
    assert.deepEqual([asked, ended], [8, 1]);
});

test('two people meet at a table, each game apart, and the game goes on after a lost connection', async (t) => {
    const sit = await tables(t, 'tables', ['tic-tac-toe', 'santase'], { enabled: false, delay: 10 });
    const [ann, bob] = [await sit('ann', 'tic-tac-toe'), await sit('bob', 'santase')];
    ann.send('table:join');
    bob.send('table:join');
    await until(() => ann.last('table:waiting') && bob.last('table:waiting'));
    assert.equal(ann.last('table:start'), undefined, 'the waiting ones of another game are not opponents');
    const eve = await sit('eve', 'tic-tac-toe');
    eve.send('table:join');
    await until(() => ann.last('table:view') && eve.last('table:view'));
    assert.ok(ann.last('table:view') && eve.last('table:view'));
    assert.deepEqual([ann, eve].map((p) => p.last('table:start').names.map((pair) => pair.at(-1))), [['eve'], ['ann']]); // what each one's page calls the other
    const seen = ann.frames.filter((f) => f.payload?.n !== undefined).at(-1).payload.n;
    ann.close();
    await until(() => ann.state() === 'closed');
    const back = await sit('ann', 'tic-tac-toe');
    back.send('table:join', { resume: seen - 1 });
    await until(() => back.frames.some((f) => f.payload?.n === seen));
    assert.ok(back.frames.some((f) => f.payload?.n === seen), 'what was missed comes again');
    assert.equal(back.last('table:waiting'), undefined, 'the seat was kept');
    assert.equal(back.last('table:closed'), undefined);
    // a session of one game opens no table of another
    assert.equal((await sit('ann', 'tic-tac-toe', 'santase')).state(), 'closed');
});

test('War: everybody turns only the cards of their own deck, and only when it is their turn', async (t) => {
    const sit = await tables(t, 'tables', ['war'], { enabled: false, delay: 10 });
    const players = [await sit('ann', 'war'), await sit('eve', 'war')];
    for (const player of players) player.send('table:join');
    await until(() => players.every((player) => player.last('table:view')));
    const state = (player) => player.last('table:view').state;
    const placed = (player) => player.frames.filter((f) => f.type === 'table:view').flatMap((f) => f.payload.events ?? []).filter((e) => e.type === 'placed').map((e) => e.side);
    const first = players.find((player) => state(player) === 'ready');
    const second = players.find((player) => player !== first);
    assert.equal(state(second), 'rivalReady');
    second.send('table:event', { event: { type: 'FLIP' } });
    await sleep(200);
    assert.deepEqual(placed(second), [], 'not their turn');
    first.send('table:event', { event: { type: 'FLIP' } });
    await until(() => placed(first).length && state(second) === 'ready');
    assert.deepEqual([placed(first), placed(second)], [['you'], ['georgi']]);
    second.send('table:event', { event: { type: 'FLIP' } });
    await until(() => placed(second).length === 2);
    assert.deepEqual([placed(first), placed(second)], [['you', 'georgi'], ['georgi', 'you']]);
    // and so to the end of some pairs: a tap never plays a card of the other deck
    for (let pair = 0; pair < 6; pair++) {
        await until(() => players.some((player) => ['ready', 'tie'].includes(state(player))));
        const player = players.find((p) => ['ready', 'tie'].includes(state(p)));
        const before = placed(player).length;
        player.send('table:event', { event: { type: state(player) === 'tie' ? 'WAR' : 'FLIP' } });
        await until(() => placed(player).length > before);
        assert.equal(placed(player)[before], 'you');
        await until(() => state(player) !== 'moving');
    }
});

test('bots sit down where the operator allows them and the player says yes', async (t) => {
    const sit = await tables(t, 'arcade', ['air-hockey'], { enabled: true, delay: 0 });
    const ann = await sit('ann', 'air-hockey');
    ann.send('table:join');
    await until(() => ann.last('table:botOffer'));
    assert.equal(ann.last('table:view'), undefined, 'never without asking');
    ann.send('table:bots', { yes: true });
    await until(() => ann.frames.filter((f) => f.type === 'table:view').length > 20);
    assert.ok(ann.frames.filter((f) => f.type === 'table:view').length > 20, 'the server moves the puck');
});

test('bot-players take the free seats like people, without a question, and are free again when the table is gone', async (t) => {
    const calls = [];
    let free = [];
    const sit = await tables(t, 'tables', ['hearts', 'poker'], (path, body) => {
        calls.push([path, body]);
        if (path === '/seat') return { personas: free.length >= body.count ? free.slice(0, body.count) : [] };
        return path === '/admit' ? { enabled: true, delay: 5, persona: true } : {};
    });
    const names = ['Гошо_77', 'Mimi', 'Rook_12'];
    free = names.map((name, i) => ({ id: 'persona-' + i, name, rating: 1200 }));
    const ann = await sit('ann', 'hearts');
    ann.send('table:join');
    await until(() => ann.last('table:view'));
    assert.equal(ann.last('table:botOffer'), undefined, 'nobody asks');
    const others = ann.last('table:start').players.slice(1);
    assert.deepEqual(others.map((p) => p.name).sort(), [...names].sort());
    assert.ok(others.every((p) => p.bot === false && p.contact.startsWith('persona-')));
    assert.ok(!calls.some(([path]) => path === '/release'));
    ann.send('table:leave');
    await until(() => calls.filter(([path]) => path === '/release').length === 3);
    assert.deepEqual(calls.filter(([path]) => path === '/release').map(([, b]) => b.id).sort(), free.map((p) => p.id));

    // None at a game with stakes; without enough free ones the player is asked about plain bots.
    const seats = calls.filter(([path]) => path === '/seat').length;
    const bob = await sit('bob', 'poker');
    bob.send('table:join');
    await until(() => bob.last('table:botOffer'));
    assert.equal(calls.filter(([path]) => path === '/seat').length, seats);
    free = [];
    const eve = await sit('eve', 'hearts');
    eve.send('table:join');
    await until(() => eve.last('table:botOffer'));
    assert.ok(eve.last('table:botOffer'));
    assert.equal(eve.last('table:start'), undefined);
});

for (const variant of ['tapa','dilbara']) test('private tabla games exclude the public queue and start ' + variant, async t => {
    const sit = await tables(t,'tables',['tabla'],{enabled:true,delay:0});
    const join = async (name,options) => {
        const seat = await sit(name,'tabla','tabla',options);
        seat.send('table:join');
        return seat;
    };
    const room = {room:'friends',variant};
    const a = await join('Ann',room);
    const b = await join('Ben',{variant});
    const c = await join('Chris',{room:'another',variant});
    await until(()=>c.last('table:waiting'));
    const d = await join('Dora',room);
    await until(()=>a.last('table:view') && d.last('table:view'));
    assert.equal(a.last('table:start').players[1].name,'Dora');
    assert.equal(a.last('table:start').players[1].contact,'Dora','who can be asked for friendship');
    assert.equal(b.last('table:start'),undefined);
    assert.equal(c.last('table:start'),undefined);
    for (const seat of [a,d]) {
        const pos = seat.last('table:view').context.position;
        assert.equal(pos.variant,variant);
        assert.equal(pos.points[24],15);
        assert.equal(pos.points[variant === 'tapa' ? 1 : 12],-15);
    }
});

test('private host chooses one bot and the game waits for the remaining human seats', async t => {
    const sit = await tables(t,'tables',['ludo'],{enabled:true,delay:0});
    const options = {room:'friends',privateBots:1};
    const join = async (id,extra={})=>{
        const player = await sit(id,'ludo','ludo',{...options,...extra});
        player.send('table:join');
        return player;
    };
    const host = await join('ann');
    const guest = await join('guest-a',{display:'Моят гост!'});
    await until(()=>guest.last('table:waiting'));
    assert.equal(guest.last('table:waiting').here,3,'the bot has its seat already: one more person is missing');
    assert.equal(host.last('table:start'),undefined);
    await join('bob');
    await until(()=>host.last('table:start'));
    const players = host.last('table:start').players;
    assert.equal(players.filter(p=>p.bot).length,1);
    assert.ok(players.some(p=>p.name==='Моят гост!'));
});

test('a private table starts with fewer players: the other seats stay empty', async t => {
    const sit = await tables(t,'tables',['ludo'],{enabled:true,delay:0});
    const options = {room:'few',privatePlayers:2};
    const ann = await sit('ann','ludo','ludo',options);
    ann.send('table:join');
    await until(()=>ann.last('table:waiting'));
    assert.deepEqual([ann.last('table:waiting').here,ann.last('table:waiting').seats],[1,2]);
    const bob = await sit('bob','ludo','ludo',options);
    bob.send('table:join');
    await until(()=>ann.last('table:view') && bob.last('table:view'));
    const players = ann.last('table:start').players;
    assert.deepEqual(players.map(p=>p.name),['ann','','bob','']);
    assert.ok(!players.some(p=>p.bot));
    assert.deepEqual(ann.last('table:view').context.pieces.map(p=>p.length),[4,0,4,0]);
});

test('the two who are found see each other`s games first; who leaves loses, the other one may play on with a bot', async (t) => {
    const sit = await tables(t, 'tables', ['tic-tac-toe'], { enabled: false, delay: 10 });
    const ann = await sit('ann', 'tic-tac-toe', 'tic-tac-toe', { accepts: false });
    const bob = await sit('bob', 'tic-tac-toe');
    ann.send('table:join');
    bob.send('table:join');
    await until(() => ann.last('match:accepted'));
    assert.deepEqual(ann.last('match:found').players, [{ name: 'bob', record: { rating: 1200, wins: 3, losses: 1, leaves: 2, drops: 0 } }]);
    assert.equal(ann.last('match:found').ms, 60_000);
    assert.equal(ann.last('table:start'), undefined, 'not before both accept');
    assert.deepEqual(await ann.table(), { table: null });
    ann.send('match:answer', { yes: false });
    await until(() => ann.last('match:off') && bob.last('match:off'));
    assert.deepEqual([ann.last('match:off').own, bob.last('match:off')], [true, { own: false, name: 'ann' }]);
    // Bob gets somebody else
    const eve = await sit('eve', 'tic-tac-toe');
    eve.send('table:join');
    await until(() => bob.last('table:view') && eve.last('table:view'));
    assert.equal(ann.last('table:start'), undefined);
    // away for a while: the lobby knows, a new page shows the same game
    eve.close();
    await until(() => bob.last('match:away'));
    const { table } = await eve.table();
    assert.deepEqual(table.opponents, ['bob']);
    assert.ok(table.left === null || (table.left > 20000 && table.left <= 30000), 'the time for a move is 30 s');
    const back = await sit('eve', 'tic-tac-toe');
    back.send('table:join');
    await until(() => back.last('table:view') && bob.last('match:back'));
    assert.ok(back.last('table:view'));
    assert.equal(back.last('table:waiting'), undefined);
    // gone for good
    back.send('match:leave');
    await until(() => bob.last('match:left') && sit.told('/quit').length);
    assert.equal(bob.last('match:left').won, true);
    assert.ok(bob.last('match:left').ms > 14000 && bob.last('match:left').ms <= 15000);
    const [result] = sit.told('/outcome');
    assert.deepEqual([result.won, result.lost, result.rated], [[{ operator: 'gamuko', player: 'bob' }], [{ operator: 'gamuko', player: 'eve' }], true]);
    assert.deepEqual(sit.told('/quit').map((q) => [q.who.player, q.how]), [['eve', 'leave']]);
    bob.send('match:bot', { yes: true });
    await until(() => bob.frames.at(-1).type !== 'match:left');
    bob.send('match:leave');
    await sleep(200);
    assert.equal(sit.told('/outcome').length, 1, 'the rest with a bot changes nothing');
});

test('whoever opens a link watches the game without a session and can say nothing to it', async (t) => {
    const sit = await tables(t, 'tables', ['tic-tac-toe', 'santase'], { enabled: false, delay: 10 });
    const [ann, bob] = [await sit('ann', 'tic-tac-toe'), await sit('bob', 'tic-tac-toe')];
    for (const player of [ann, bob]) player.send('table:join');
    await until(() => ann.last('table:view') && bob.last('table:view'));
    ann.send('watch:share');
    await until(() => ann.last('watch:shared'));
    const join = { type: 'watch:join', payload: { code: ann.last('watch:shared').code } };
    const viewer = await sit.watch('tic-tac-toe', join);
    await until(() => viewer.last('table:view'));
    assert.deepEqual(viewer.last('table:start').players.map((p) => p.name), ['ann', 'bob']);
    await until(() => bob.last('watch:shared').viewers === 1);
    const onTurn = [ann, bob].find((p) => p.last('table:view').turn === 0);
    onTurn.send('table:event', { event: { type: 'PLAY', cell: 4 } });
    await until(() => viewer.last('table:view').context.board[4]);
    // a second message, also a harmless one, ends the watching
    viewer.send(JSON.stringify({ type: 'table:event', payload: { event: { type: 'PLAY', cell: 0 } } }));
    await until(() => viewer.state() === 'closed 1008');
    await until(() => ann.last('watch:shared').viewers === 0);
    assert.ok(ann.last('watch:shared').viewers === 0 && !ann.last('table:view').context.board[0]);
    // no such link, a link of another game, no code at all
    const [unknown, other, silly] = [
        await sit.watch('tic-tac-toe', { type: 'watch:join', payload: { code: '11111111-2222-4333-8444-555555555555' } }),
        await sit.watch('santase', join),
        await sit.watch('tic-tac-toe', 'table:join'),
    ];
    await until(() => [unknown, other, silly].every((v) => v.state().startsWith('closed')));
    assert.deepEqual([unknown, other].map((v) => v.last('watch:over')), [{ reason: 'ended' }, { reason: 'ended' }]);
    assert.equal(silly.state(), 'closed 1008');
    // one address cannot take every place
    const many = await Promise.all(Array.from({ length: 41 }, () => sit.watch('tic-tac-toe', null, '2.2.2.2')));
    assert.equal(many.filter((v) => v.state() === 'open').length, 40);
});

test('a slow or broken check of the session drops nobody, a refusal does', async (t) => {
    const sit = await tables(t, 'tables', ['tic-tac-toe'], { enabled: false, delay: 10 });
    const [ann, bob] = [await sit('ann', 'tic-tac-toe'), await sit('bob', 'tic-tac-toe')];
    // no answer at all: a check gives up after 2 s
    sit.trouble(() => new Promise(() => {}));
    await sleep(3500);
    assert.deepEqual([ann.state(), bob.state()], ['open', 'open'], 'no answer in time');
    sit.trouble(() => ({ status: 503 }));
    await sleep(1200);
    for (const player of [ann, bob]) player.send('table:join');
    await until(() => ann.last('table:view') && bob.last('table:view'));
    assert.ok(ann.last('table:view') && bob.last('table:view'), 'they play on meanwhile');
    sit.trouble(() => ({ status: 403 }));
    await until(() => ann.state() === 'closed' && bob.state() === 'closed');
    assert.deepEqual([ann.state(), bob.state()], ['closed', 'closed'], 'a session that was refused ends');
});
