// The common tables (app/src/game/online) behind the real gateway: many games in one process, people and bots at them.
import assert from 'node:assert/strict';
import test from 'node:test';
import { bundle, fake, freePort, key, service, until } from './service.mjs';

/** Starts the process of these games. `bots`: what the operators allow. */
async function tables(t, name, games, bots) {
    const people = new Map();
    const auth = await fake(t, (path, { token, game }) => {
        const [player, only, options] = people.get(token) ?? [];
        if (!player || only !== game) return { status: 403 };
        return { token, operator: 'gamuko', player, pool: 'p', name: player, ...options };
    });
    const policy = await fake(t, () => ({ pool: 'p' }));
    const seats = await fake(t, (path, body) => (typeof bots === 'function' ? bots(path, body) : bots));
    const port = await freePort();
    await service(t, bundle(t, name, games), port, {
        GAME_PORT: port, AUTH_PORT: auth.port, POLICY_PORT: policy.port, BOT_PORT: seats.port,
        SERVICE_KEY: key('s'), BOT_KEY: key('b'), PERSONA_SEARCH_MS: '0-1', CLIENT_URL: 'http://127.0.0.1:5173/', PUBLIC_URL: '',
    });
    /** Redeems a ticket and opens the socket of a player; `frames`: what came. */
    return async (player, game, target = game, options = {}) => {
        const token = Buffer.from(player + '/' + game).toString('base64url').padEnd(43, '0').slice(0, 43);
        people.set(token, [player, game, options]);
        const res = await fetch(`http://127.0.0.1:${port}/games/${game}`, { method: 'POST', headers: { authorization: 'Bearer ' + token } });
        assert.equal(res.status, 200);
        assert.match((await res.json()).url, new RegExp(`game=${game}&server=ws.*games%2F${game}(?:&|$)`));
        const cookie = res.headers.get('set-cookie').split(';')[0];
        const frames = [];
        const socket = new WebSocket(`ws://127.0.0.1:${port}/games/${target}`, { headers: { cookie } });
        socket.onmessage = (e) => frames.push(JSON.parse(e.data));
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
        };
    };
}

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
