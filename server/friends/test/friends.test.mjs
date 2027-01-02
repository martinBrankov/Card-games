import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { friendChance, socialStore } from '../store.mjs';
import { folder } from '../../platform/test/service.mjs';

test('verified friends, durable presence, room access, deferred invitations and capacity', t => {
    let now = Date.now(), enabled = true;
    const file = join(folder(t),'friends.sqlite');
    const open = () => socialStore(file,new Map([['tabla',2]]),()=>enabled,()=>now);
    let store = open();
    t.after(()=>store.close());
    const act = (id,action='sync',data={}) => store.request({id,name:'Играч_'+id},{action,...data});
    for (const id of ['a','b','c']) act(id);
    assert.deepEqual(act('a','search',{query:'ИгРаЧ_b'}).map(x=>x.id),['b']);
    const {room} = act('a','create',{game:'tabla',variant:'dilbara'});
    assert.throws(()=>act('a','invite',{room,player:'b'}),{status:403});
    for (const player of ['b','c']) {
        act('a','request',{player});
        assert.throws(()=>act('a','accept',{player}),{status:409});
        assert.equal(act(player).requests[0].id,'a');
        act(player,'accept',{player:'a'});
        act('a','invite',{room,player});
    }
    assert.throws(()=>store.roomFor(room,'c'),{status:403});
    assert.equal(act('b','sync',{playing:true}).invites.length,0);
    store.close();
    now += 90000;
    store = open();
    assert.equal(act('a').friends[0].seen,now-90000);
    assert.equal(act('b').invites.length,0,'nobody is at the table');
    act('a','room',{room});
    assert.equal(act('b').invites[0].id,room);
    act('c','settings',{inGame:true});
    assert.equal(act('c','sync',{playing:true}).invites[0].name,'Играч_a');
    act('b','join',{room});
    assert.equal(store.roomFor(room,'b').variant,'dilbara');
    assert.equal(act('a','room',{room}).here,2);
    assert.throws(()=>act('c','join',{room}),{status:409});
    assert.equal(act('c').invites.length,0);
    const next = act('a','create',{game:'tabla'}).room;
    act('a','invite',{room:next,player:'b'});
    act('b','refuse',{room:next});
    assert.equal(act('a','room',{room:next}).members[0].status,'refused');
    assert.throws(()=>store.roomFor(next,'b'),{status:403});
    enabled = false;
    assert.throws(()=>act('a','create',{game:'tabla'}),{status:403});
    now += 7200001;
    assert.throws(()=>store.roomFor(room,'a'),{status:403});
});

/** A store in memory with a clock of its own. */
function world(t, random = () => 0.5) {
    const at = { now: 1_800_000_000_000 };
    const store = socialStore(':memory:',new Map([['chess',2],['ludo',3]]),()=>true,()=>at.now,random);
    t.after(()=>store.close());
    const act = (id,action='sync',data={}) => store.request({id,name:'Име_'+id},{action,...data});
    const befriend = (a,b) => { act(b); act(a,'request',{player:b}); act(b,'accept',{player:a}); };
    return { at, store, act, befriend };
}

test('an account made again with an old name works; the old profile is not found any more', t => {
    const { store, act, befriend } = world(t);
    act('old');
    befriend('old','x');
    const again = action => store.request({id:'new',name:'ИМЕ_old'},action);
    assert.equal(again({action:'sync',game:'chess'}).available,true);
    assert.deepEqual(act('x','search',{query:'име_old'}).map(p=>p.id),['new']);
    assert.equal(act('x').friends[0].id,'old','what they had stays');
});

test('a guest who lost the connection keeps the seat for a while; one who went away frees it', t => {
    const { at, store, act, befriend } = world(t);
    for (const id of ['b','c','d']) befriend('a',id);
    const {room} = act('a','create',{game:'ludo'});
    for (const player of ['b','c','d']) act('a','invite',{room,player});
    act('b','join',{room});
    at.now += 20000;
    act('a','room',{room});
    assert.equal(act('b','ready',{room}).here,2,'a missed check or two changes nothing');
    at.now += 31000;
    assert.equal(act('a','room',{room}).here,1);
    act('c','join',{room});
    act('d','join',{room});
    assert.equal(act('a','room',{room}).here,3);
    assert.throws(()=>act('b','ready',{room}),{status:403});
    // Full once: the same three may enter, also a while later.
    at.now += 60000;
    for (const id of ['a','c','d']) assert.equal(store.roomFor(room,id).game,'ludo');
    assert.throws(()=>store.roomFor(room,'b'),{status:403});
});

test('a table whose host is gone invites nobody, and comes back with the host', t => {
    const { at, store, act, befriend } = world(t);
    befriend('a','b');
    const {room} = act('a','create',{game:'chess'});
    act('a','invite',{room,player:'b'});
    at.now += 31000;
    assert.equal(act('b').invites.length,0);
    assert.throws(()=>act('b','join',{room}),{status:409});
    act('a','room',{room}); // the host was in another app
    act('b','join',{room});
    assert.equal(store.roomFor(room,'b').game,'chess');

    const second = act('a','create',{game:'ludo'}).room;
    act('a','invite',{room:second,player:'b'});
    act('b','join',{room:second});
    at.now += 31000;
    assert.equal(act('b','ready',{room:second}).here,1,'the guest sees that the host is away');
    act('b','leave',{room:second});
    act('a','create',{game:'chess'});
    assert.throws(()=>act('a','room',{room:second}),{status:403},'a new table clears the abandoned one');
});

test('a bot-player answers a request later, by chance, a lonely one more gladly', t => {
    assert.ok(friendChance(0) > friendChance(1) && friendChance(1) > friendChance(4) && friendChance(100) > 0);
    let dice = 0.5;
    const { at, store, act } = world(t, () => dice);
    store.addBot({id:'bot',name:'Гошо_77'});
    for (const id of ['a','b']) act(id,'request',{player:'bot'});
    assert.equal(act('a').friends.length,0,'not at once');
    dice = 0.7; // enough for the first friend, too much for the second
    at.now += 121000;
    assert.deepEqual([act('a').friends.map(f=>f.name),act('b').friends],[['Гошо_77'],[]]);
    act('b','request',{player:'bot'});
    dice = 0.1;
    at.now += 121000;
    assert.equal(act('b').friends.length,1,'asked again');
    // Seen like a person, and too busy for a private table.
    assert.deepEqual(store.botFriends('a'),['bot']);
    store.seen(['bot']);
    assert.deepEqual([store.botFriends('a'),act('a').friends[0].seen],[[],at.now]);
    const {room} = act('a','create',{game:'chess'});
    act('a','invite',{room,player:'bot'});
    assert.equal(act('a','room',{room}).members[0].status,'pending');
    at.now += 26000;
    act('a','room',{room});
    assert.equal(act('a','room',{room}).members[0].status,'refused');
});

test('a bot-player with a person`s name never takes it', t => {
    const { store, act } = world(t);
    act('person');
    store.addBot({id:'bot',name:'Име_person'});
    act('a');
    assert.deepEqual(act('a','search',{query:'име_person'}).map(p=>p.id),['person']);
});

test('link seats share capacity with friends, without guest profiles or duplicate seats', t => {
    let now = Date.now();
    const store = socialStore(':memory:',new Map([['tabla',4]]),()=>true,()=>now);
    t.after(()=>store.close());
    const act = (id,action,data={}) => store.request({id,name:'Player_'+id},{action,...data});
    const {room,code} = act('owner','create',{game:'tabla',variant:'tapa'});
    const join = id => act(id,'joinLink',{code,game:'tabla',display:'Гост А'});
    assert.throws(()=>act('guest-a','joinLink',{code:room,game:'tabla'}),{status:410});
    assert.throws(()=>join('owner'),{status:403});
    assert.throws(()=>act('guest-a','create',{game:'tabla'}),{status:403});
    assert.deepEqual(join('guest-a'),{room,variant:'tapa'});
    join('guest-a');
    assert.equal(store.known('guest-a'),false);
    assert.equal(act('owner','room',{room}).here,2);
    act('guest-a','leave',{room});
    assert.throws(()=>act('guest-a','ready',{room}),{status:403});
    join('guest-away');
    now+=31000;
    act('owner','room',{room});
    act('friend','sync');
    act('owner','request',{player:'friend'});
    act('friend','accept',{player:'owner'});
    act('owner','invite',{room,player:'friend'});
    act('friend','join',{room});
    join('stranger');
    assert.throws(()=>store.roomFor(room,'stranger'),{status:409});
    join('guest-a');
    assert.throws(()=>join('guest-b'),{status:410});
    assert.throws(()=>store.roomFor(room,'guest-away'),{status:403});
    assert.equal(act('guest-a','ready',{room}).here,4);
    for(const id of ['friend','owner','stranger','guest-a']) assert.equal(store.roomFor(room,id).variant,'tapa');
    const next = act('owner','create',{game:'tabla'});
    act('owner','cancel',{room:next.room});
    assert.throws(()=>act('guest-b','joinLink',{code:next.code,game:'tabla'}),{status:410});
});

test('only the host starts a full manual table and controls its reserved bots', t => {
    const {store,act} = world(t);
    const {room,code} = act('owner','create',{game:'ludo',manual:true});
    const join = display => act('guest-a','joinLink',{game:'ludo',code,display});
    assert.throws(()=>join('   '),{status:400});
    join('  Иван 7!  ');
    assert.throws(()=>act('owner','start',{room}),{status:409});
    assert.throws(()=>act('guest-a','addBot',{room}),{status:403});
    act('owner','addBot',{room});
    assert.throws(()=>act('owner','addBot',{room}),{status:409});
    const state = act('owner','room',{room});
    assert.equal(state.here,3);
    assert.equal(state.roster[0].name,'Иван 7!');
    assert.equal(act('guest-a','ready',{room}).started,false);
    assert.throws(()=>store.roomFor(room,'owner'),{status:409});
    act('owner','removeBot',{room});
    act('another','joinLink',{game:'ludo',code});
    assert.throws(()=>act('another','start',{room}),{status:403});
    act('another','leave',{room});
    act('owner','addBot',{room});
    act('owner','start',{room});
    assert.equal(act('guest-a','ready',{room}).started,true);
    assert.equal(store.roomFor(room,'guest-a').display,'Иван 7!');
    assert.equal(store.roomFor(room,'owner').bots,1);
    assert.throws(()=>act('owner','removeBot',{room}),{status:409});
});

test('the host starts with fewer players where the game allows it', t => {
    const store = socialStore(':memory:',new Map([['ludo',4],['belot',4]]),()=>true,Date.now,Math.random,new Map([['ludo',2]]));
    t.after(()=>store.close());
    const act = (id,action,data={}) => store.request({id,name:'Player_'+id},{action,...data});
    const table = (game, guests) => {
        const {room,code} = act('owner','create',{game,manual:true});
        for (const id of guests) act(id,'joinLink',{game,code,display:id});
        return room;
    };
    const alone = table('ludo',[]);
    assert.equal(act('owner','room',{room:alone}).min,2);
    assert.throws(()=>act('owner','start',{room:alone}),{status:409});
    const two = table('ludo',['guest-a']);
    assert.deepEqual([act('guest-a','ready',{room:two}).min,act('guest-a','ready',{room:two}).started],[2,false],'not before the host says so');
    act('owner','start',{room:two});
    assert.equal(act('guest-a','ready',{room:two}).started,true);
    assert.equal(store.roomFor(two,'guest-a').players,2);
    assert.equal(store.roomFor(two,'owner').players,2);
    const withBot = table('ludo',['guest-a']);
    act('owner','addBot',{room:withBot});
    act('owner','start',{room:withBot});
    assert.deepEqual([store.roomFor(withBot,'owner').players,store.roomFor(withBot,'owner').bots],[3,1]);
    const belot = table('belot',['guest-a','guest-b']);
    assert.equal(act('owner','room',{room:belot}).min,4);
    assert.throws(()=>act('owner','start',{room:belot}),{status:409});
});

test('the host may leave the page to send the link: the table and its guests wait for them', t => {
    const { at, store, act, befriend } = world(t);
    befriend('owner','friend');
    const {room,code} = act('owner','create',{game:'ludo',manual:true});
    act('owner','invite',{room,player:'friend'});
    at.now += 120000;
    const join = (id,display) => act(id,'joinLink',{game:'ludo',code,display});
    assert.equal(act('guest-a','linkStatus',{game:'ludo',code}).open,true);
    join('guest-a','Иван');
    assert.equal(act('guest-a','ready',{room}).here,1,'the host is away, and it shows');
    assert.equal(act('friend').invites.length,1);
    act('friend','join',{room});
    assert.equal(act('guest-a','ready',{room}).started,false);
    assert.equal(act('owner','room',{room}).here,3,'back at the table');
    act('owner','start',{room});
    assert.equal(store.roomFor(room,'guest-a').display,'Иван');
    // who does not come back loses the table
    const next = act('owner','create',{game:'ludo',manual:true});
    act('guest-b','joinLink',{game:'ludo',code:next.code,display:'Б'});
    at.now += 301000;
    assert.throws(()=>act('guest-b','linkStatus',{game:'ludo',code:next.code}),{status:410});
    assert.throws(()=>act('guest-b','ready',{room:next.room}),{status:403});
});

test('a guest`s name can be seen', t => {
    const { act } = world(t);
    const {code} = act('owner','create',{game:'ludo',manual:true});
    for (const display of ['\u200b','\u2060\u200d'])
        assert.throws(()=>act('guest-a','joinLink',{game:'ludo',code,display}),{status:400});
    act('guest-a','joinLink',{game:'ludo',code,display:'🙂'});
});
