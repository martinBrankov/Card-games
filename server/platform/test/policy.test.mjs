// The policy service as its own process: the operators and their keys, saves that meet each other, what happens to the
// limits while the database is away, and the copies of this server's own files.
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { emailFor } from '../account-email.mjs';
import { socialStore } from '../social.mjs';
import { guestOf, isGuest, limiter } from '../guests.mjs';
import { GLOBAL, siteStore } from '../site-store.mjs';
import { fake, folder, freePort, key, service, sleep, until } from './service.mjs';

const [ADMIN, SERVICE] = [key('a'), key('s')];

/** A policy service with its files in `dir`; `api(method, path, body)` as the main admin, `inner(path, body)` as a game server. */
async function policy(t, dir, env = {}) {
    const port = await freePort();
    const ask = await service(t, 'policy.mjs', port, {
        POLICY_PORT: port, POLICY_DB: join(dir, 'networks.sqlite'), OPERATOR_DB: join(dir, 'operators.sqlite'), SITE_SQLITE: join(dir, 'site.sqlite'),
        ADMIN_KEY: ADMIN, SERVICE_KEY: SERVICE, OPERATORS: '[]', GAMES: 'chess,belot', ...env,
    });
    return {
        ask,
        api: (method, path, body) => ask('/v1/' + path, ADMIN, body, method),
        inner: (path, body) => ask(path, SERVICE, body),
    };
}

/** Allows chess for `operator` (its own tables). */
async function allowChess({ api }, operator) {
    const { version, rows } = (await api('GET', 'networks')).body;
    assert.equal((await api('PUT', 'networks', { version, rows: [...rows, { operator, game: 'chess', pool: '' }] })).status, 200);
}

test('an operator`s key can be replaced, and the operator stopped', async (t) => {
    const p = await policy(t, folder(t));
    const { key: first } = (await p.api('POST', 'operators', { name: 'Партньор', id: 'partner' })).body;
    await allowChess(p, 'partner');
    const identify = async (value) => (await p.inner('/identify', { key: value })).status;
    const resolve = async () => (await p.inner('/resolve', { operator: 'partner', game: 'chess' })).status;
    assert.deepEqual([first.length, await identify(first), await resolve()], [64, 200, 200]);

    const { key: second } = (await p.api('POST', 'operators/key', { operator: 'partner' })).body;
    assert.notEqual(second, first);
    assert.deepEqual([await identify(first), await identify(second), await resolve()], [401, 200, 200], 'the old key stops at once');

    assert.equal((await p.api('POST', 'operators/stop', { operator: 'partner', stopped: true })).status, 200);
    assert.deepEqual([await identify(second), await resolve()], [401, 403]);
    assert.deepEqual((await p.api('GET', 'networks')).body.stopped, ['partner']);
    await p.api('POST', 'operators/stop', { operator: 'partner', stopped: false });
    assert.deepEqual([await identify(second), await resolve()], [200, 200]);

    for (const [path, body, status] of [['key', { operator: 'nobody' }, 404], ['stop', { operator: 'nobody', stopped: true }, 404], ['stop', { operator: 'partner' }, 400], ['key', {}, 400]])
        assert.equal((await p.api('POST', 'operators/' + path, body)).status, status, path + JSON.stringify(body));
    assert.equal((await p.ask('/v1/operators/key', second, { operator: 'partner' })).status, 401, 'only the main admins');
});

test('a save that waited for its sign-in does not overwrite a newer one', async (t) => {
    const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1' };
    const supabase = await fake(t, async () => (await sleep(1500), { keys: [jwk] }));
    const url = 'http://127.0.0.1:' + supabase.port;
    const part = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const head = part({ alg: 'ES256', kid: 'k1' }) + '.' + part({ iss: url + '/auth/v1', aud: 'authenticated', role: 'authenticated', sub: 'u1', exp: Date.now() / 1000 + 600, app_metadata: { admin: true } });
    const token = head + '.' + sign('sha256', Buffer.from(head), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');

    const p = await policy(t, folder(t), { SUPABASE_ADMINS: '1', SUPABASE_URL: url });
    await p.api('POST', 'operators', { name: 'A', id: 'a1' });
    const { version } = (await p.api('GET', 'networks')).body;
    const slow = p.ask('/v1/networks', token, { version, rows: [] }, 'PUT');
    await until(() => supabase.asked.length > 0);
    await allowChess(p, 'a1');
    assert.equal((await slow).status, 409);
    assert.equal((await p.api('GET', 'networks')).body.rows.length, 1);
    assert.equal((await p.ask('/v1/me', token, null, 'GET')).status, 200, 'the sign-in itself was fine');
});

test('while the database has never answered there are no tickets; with the settings it gave last there are', async (t) => {
    const dir = folder(t);
    const first = await policy(t, dir);
    await first.api('POST', 'operators', { name: 'A', id: 'a1' });
    await allowChess(first, 'a1');

    const login = join(dir, 'database.json');
    writeFileSync(login, JSON.stringify({ password: 'long-enough' }));
    const away = { SITE_SQLITE: '', SITE_DATABASE: login, SITE_SNAPSHOT: join(dir, 'settings.json'), SITE_PG: JSON.stringify({ host: '127.0.0.1', port: 1, user: 'x', database: 'x' }) };
    const resolve = async (p) => (await p.inner('/resolve', { operator: 'a1', game: 'chess' })).status;
    const unknown = await policy(t, dir, away);
    assert.equal(await resolve(unknown), 403);
    const { connected, waiting } = (await unknown.api('GET', 'site/global')).body;
    assert.deepEqual([connected, waiting], [false, true]);
    assert.equal((await unknown.api('POST', 'operators', { name: 'B', id: 'b1' })).body.key.length, 64, 'the key is shown all the same');

    const store = siteStore({ sqlite: ':memory:', snapshot: away.SITE_SNAPSHOT }); // the database, while it answered
    await store.start(['a1']);
    assert.equal(await resolve(await policy(t, dir, away)), 200);
    await store.save(GLOBAL, 'rules', { games: { chess: { all: false } } }, 1, 'admin');
    assert.equal(await resolve(await policy(t, dir, away)), 403, 'and what was switched off stays off');
});

test('a server that starts from nothing gets its operators and their games back from the database', async (t) => {
    const dir = folder(t);
    const before = await policy(t, dir);
    const { key: value } = (await before.api('POST', 'operators', { name: 'Партньор', id: 'partner' })).body;
    await allowChess(before, 'partner');
    await before.api('GET', 'site/global'); // copies now instead of within a minute
    const empty = join(folder(t), 'x');
    const after = await policy(t, dir, { POLICY_DB: empty + '.networks', OPERATOR_DB: empty + '.operators' });
    assert.equal((await after.inner('/identify', { key: value })).body.operator, 'partner', 'with the same key');
    assert.equal((await after.inner('/resolve', { operator: 'partner', game: 'chess' })).status, 200);
    assert.equal((await after.api('GET', 'networks')).body.operatorNames.partner, 'Партньор');
});

test('the account e-mail of a name is the one the lobby makes (lobby/tests/supabase.test.ts has the same)', () => {
    assert.equal(emailFor(' Мартин_1 '), 'p9ab3c6966acd07d7ae265c9a0a77fb06@players.gamuko.com');
});

test('a guest gets a ticket for a public table of a multiplayer game, and nothing that belongs to accounts', async t => {
    const auth = await fake(t, (_,data)=>({game:data.game,ticket:'t'.repeat(43)}));
    const p = await policy(t,folder(t),{AUTH_PORT:auth.port, PREVIEW_KEY:key('p'), SITE_OPERATOR:'a1'});
    await p.api('POST','operators',{name:'Site',id:'a1'});
    await allowChess(p,'a1');
    const guest = '5'.repeat(64);
    const ask = data => p.ask('/v1/guest',null,{action:'play',game:'chess',guest,...data});
    assert.deepEqual((await ask({action:'check'})).body,{available:true});
    assert.match((await ask({room:'r1',name:'ann',player:'ann'})).body.url,/#t{43}$/);
    const {body} = auth.asked.at(-1);
    assert.deepEqual([body.player,body.name,body.operator,body.room],[guestOf(guest).id,guestOf(guest).name,'a1',undefined],'the browser chooses neither id, name nor room');
    for (const [data,status] of [[{guest:'x'},400],[{guest:undefined},400],[{action:'sync'},400],[{game:'belot'},403],[{game:'flight'},403],[{game:undefined},403]])
        assert.equal((await ask(data)).status,status,JSON.stringify(data));
    for (const path of ['/v1/social','/v1/play']) assert.equal((await p.ask(path,null,{action:'sync',game:'chess',guest})).status,401,path);
    const {flags} = (await p.api('GET','site/a1')).body;
    await p.api('PUT','site/a1',{name:'flags',version:flags.version,value:{flags:{multiplayer:{all:true,games:{chess:false}}}}});
    assert.deepEqual((await ask({action:'check'})).body,{available:false});
    assert.equal((await ask({})).status,403,'switched off');
});

test('guests: the same browser is the same guest; an address may not ask without end', () => {
    const [a,b] = [guestOf('a'.repeat(64)),guestOf('b'.repeat(64))];
    assert.deepEqual(a,guestOf('a'.repeat(64)));
    assert.notEqual(a.id,b.id);
    assert.ok(isGuest(a.id) && !isGuest('3f0c1f5e-0000-4000-8000-000000000000'));
    assert.match(a.name,/^Гост_\d{4}$/);
    let now = 0;
    const call = limiter(2,1000,()=>now), from = ip => ({headers:{'x-forwarded-for':ip}});
    call(from('1')); call(from('1'));
    assert.throws(()=>call(from('9, 1')),{status:429},'an address the caller wrote itself does not count');
    call(from('2'));
    now = 1000;
    call(from('1'));
});

test('site account, table invitations and the per-game multiplayer switch', async t => {
    const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve:'P-256' });
    const supabase = await fake(t, () => ({ keys:[{ ...publicKey.export({format:'jwk'}), kid:'k1' }] }));
    const url = 'http://127.0.0.1:' + supabase.port;
    const token = name => {
        const part = value => Buffer.from(JSON.stringify(value)).toString('base64url');
        const head = part({alg:'ES256',kid:'k1'})+'.'+part({iss:url+'/auth/v1', aud:'authenticated',role:'authenticated',
            sub:name, email:emailFor(name), user_metadata:{name}, exp:Date.now()/1000+120});
        return head+'.'+sign('sha256',Buffer.from(head),{key:privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url');
    };
    const auth = await fake(t, (_,data)=>({game:data.game,ticket:'t'.repeat(43)}));
    const bots = await fake(t, (path,{id,ids})=> path === '/presence' ? {online:ids} : id === 'persona-1' ? {id,name:'Гошо_77'} : {status:404});
    const p = await policy(t,folder(t),{SUPABASE_ADMINS:'1', SUPABASE_URL:url, AUTH_PORT:auth.port, PREVIEW_KEY:key('p'), SITE_OPERATOR:'a1', BOT_PORT:bots.port, BOT_ADMIN:key('b')});
    await p.api('POST','operators',{name:'Site',id:'a1'});
    await allowChess(p,'a1');
    const sync = (user,action,data={})=>p.ask('/v1/social',token(user),{action,game:'chess',...data},'POST');
    assert.equal((await p.ask('/v1/social','bad',{action:'sync'},'POST')).status,401);
    assert.equal((await sync('ann','sync')).body.available,true);
    await sync('bob','sync');
    await sync('ann','request',{player:'bob'});
    // A bot-player from a table is asked like anybody; an id nobody has is not found.
    assert.equal((await sync('ann','request',{player:'persona-1'})).status,200);
    assert.deepEqual((await sync('ann','search',{query:'гошо'})).body.map(p=>[p.name,p.known]),[['Гошо_77',true]]);
    assert.equal((await sync('ann','request',{player:'nobody'})).status,404);
    assert.equal((await sync('ann','request',{name:'bob'})).status,404,'never by the shown name');
    await sync('bob','accept',{player:'ann'});
    const {room} = (await sync('ann','create')).body;
    assert.ok(room);
    await sync('ann','invite',{room,player:'bob'});
    const play = user => p.ask('/v1/play',token(user),{game:'chess',room},'POST');
    assert.equal((await play('bob')).status,403);
    assert.equal((await sync('bob','join',{room})).status,200);
    assert.equal((await play('bob')).status,200);
    assert.equal((await play('eve')).status,403);
    const {flags} = (await p.api('GET','site/a1')).body;
    assert.equal((await p.api('PUT','site/a1',{name:'flags',version:flags.version,value:{flags:{multiplayer:{all:true,games:{chess:false}}}}})).status,200);
    assert.equal((await sync('ann','sync')).body.available,false);
    assert.equal((await p.inner('/resolve',{operator:'a1',game:'chess'})).status,403);
    // On for a group only: its players get bots too (the matchmaker asks without names).
    const next = (await p.api('GET','site/a1')).body.flags.version;
    assert.equal((await p.api('PUT','site/a1',{name:'flags',version:next,value:{flags:{multiplayer:{all:false,groups:{t:true}}},groups:{t:{name:'T',members:['ann']}}}})).status,200);
    const resolve = async more => (await p.inner('/resolve',{operator:'a1',game:'chess',...more})).status;
    assert.deepEqual([await resolve({name:'ann'}),await resolve({name:'bob'}),await resolve({table:true})],[200,403,200]);
});

test('only a guest seated via the shared link gets the private ticket', async t => {
    const auth = await fake(t, (_,data)=>({game:data.game,ticket:'t'.repeat(43)}));
    const dir = folder(t);
    const p = await policy(t,dir,{AUTH_PORT:auth.port,PREVIEW_KEY:key('p'),SITE_OPERATOR:'a1'});
    await p.api('POST','operators',{name:'Site',id:'a1'});
    await allowChess(p,'a1');
    const social = socialStore(join(dir,'networks.sqlite.social.sqlite'),new Map([['chess',2]]),()=>true);
    const {room,code} = social.request({id:'owner',name:'Owner'},{action:'create',game:'chess'});
    social.close();
    const guest = 'a'.repeat(64);
    const ask = (action,data={})=>p.ask('/v1/guest',null,{guest,game:'chess',action,...data});
    assert.equal((await ask('privatePlay',{room})).status,403);
    assert.equal((await ask('joinLink',{code,display:'Иван 7!'})).body.room,room);
    assert.equal((await ask('ready',{room})).body.here,2);
    assert.equal((await ask('privatePlay',{room,guest:'b'.repeat(64)})).status,403);
    assert.equal((await ask('privatePlay',{room})).status,200);
    assert.equal(auth.asked.at(-1).body.room,room);
    assert.equal(auth.asked.at(-1).body.player,guestOf(guest).id);
});

test('spectators only receive frames, cannot publish or reuse an ended link', async t => {
    const { WebSocket } = await import('ws');
    const { once } = await import('node:events');
    const port = await freePort();
    const dir = folder(t);
    await service(t,'policy.mjs',port,{
        POLICY_PORT:port,POLICY_DB:join(dir,'networks.sqlite'),OPERATOR_DB:join(dir,'operators.sqlite'),
        SITE_SQLITE:join(dir,'site.sqlite'),ADMIN_KEY:ADMIN,SERVICE_KEY:SERVICE,OPERATORS:'[]',GAMES:'chess',
    });
    const connect = async ()=>{
        const ws = new WebSocket('ws://127.0.0.1:'+port+'/v1/watch',{origin:'https://gamuko.com'});
        t.after(()=>ws.terminate());
        await once(ws,'open');
        return ws;
    };
    const host = await connect();
    host.send('publish');
    const code = String((await once(host,'message'))[0]);
    const spectator = await connect();
    spectator.send(code);
    assert.equal(String((await once(host,'message'))[0]),'viewers:1');
    const bytes = Buffer.from([255,216,255,1,2,3]);
    host.send(bytes);
    assert.deepEqual((await once(spectator,'message'))[0],bytes);
    spectator.send('table:join');
    assert.equal((await once(spectator,'close'))[0],1008);
    const viewer = await connect();
    const attached = once(host,'message');
    viewer.send(code);
    await attached;
    const closed = once(viewer,'close');
    host.close();
    assert.equal((await closed)[0],4001);
    const late = await connect();
    late.send(code);
    assert.equal((await once(late,'close'))[0],4001);
});

/** The relay of the spectators on a server of its own, with short waits. */
async function relay(t, options) {
    const { WebSocket } = await import('ws');
    const { createServer } = await import('node:http');
    const { spectators } = await import('../spectators.mjs');
    const port = await freePort();
    const server = createServer().listen(port,'127.0.0.1');
    await new Promise(done=>server.once('listening',done));
    t.after(()=>{ server.closeAllConnections(); server.close(); });
    spectators(server,['https://gamuko.com'],port,options);
    /** Sends `first` and keeps what comes back in `got`, and the reason of the end in `ended`. */
    return async (first, address = '1.1.1.1') => {
        const ws = new WebSocket('ws://127.0.0.1:'+port+'/v1/watch',{origin:'https://gamuko.com',headers:{'x-forwarded-for':address}});
        t.after(()=>ws.terminate());
        const peer = {ws,got:[],ended:undefined,refused:false};
        ws.on('message',(data,binary)=>peer.got.push(binary ? data : String(data)));
        ws.on('close',reason=>{ peer.ended = reason; });
        ws.on('error',()=>{ peer.refused = true; });
        await until(()=>ws.readyState === WebSocket.OPEN || peer.refused);
        if (!peer.refused && first) ws.send(first);
        return peer;
    };
}

test('a publisher who lost the connection takes the same link back; „stop“ ends it', async t => {
    const connect = await relay(t,{away:400,beatMs:50});
    const key = '11111111-2222-4333-8444-555555555555';
    const picture = Buffer.from([255,216,255,7]);
    const host = await connect('publish:'+key);
    await until(()=>host.got.length);
    const code = host.got[0];
    assert.notEqual(code,key);
    assert.equal((await (async()=>{ const v = await connect(key); await until(()=>v.ended); return v; })()).ended,4001,'the key is not a link');
    const viewer = await connect(code);
    await until(()=>host.got.includes('viewers:1'));
    host.ws.terminate();
    await until(()=>viewer.got.includes('paused'));
    const late = await connect(code);
    await until(()=>late.got.includes('paused'));
    const back = await connect('resume:'+key);
    await until(()=>back.got.includes('viewers:2'));
    assert.equal(back.got[0],code,'the same link');
    back.ws.send(picture);
    await until(()=>viewer.got.length === 2 && late.got.length === 2);
    assert.deepEqual(viewer.got[1],picture);
    // a second connection of the publisher takes over from one that hangs
    const third = await connect('resume:'+key);
    await until(()=>back.ended);
    assert.equal(viewer.ended,undefined);
    third.ws.close();
    await until(()=>viewer.ended && late.ended);
    assert.deepEqual([viewer.ended,late.ended],[4001,4001]);
    const over = await connect('resume:'+key);
    await until(()=>over.ended);
    assert.equal(over.ended,4001);
});

test('a publisher who does not come back ends the link', async t => {
    const connect = await relay(t,{away:100,beatMs:50});
    const host = await connect('publish:11111111-2222-4333-8444-555555555555');
    await until(()=>host.got.length);
    const viewer = await connect(host.got[0]);
    await until(()=>host.got.length === 2);
    host.ws.terminate();
    await until(()=>viewer.ended);
    assert.equal(viewer.ended,4001);
});

test('one address cannot take all the places of the spectators', async t => {
    const connect = await relay(t);
    const first = await Promise.all(Array.from({length:40},()=>connect('publish')));
    assert.ok(first.every(p=>!p.refused));
    assert.equal((await connect('publish')).refused,true);
    assert.equal((await connect('publish','2.2.2.2')).refused,false);
    first[0].ws.close();
    await until(()=>first[0].ended);
    await sleep(50);
    assert.equal((await connect('publish')).refused,false);
});
