import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { friendChance, socialStore } from '../social.mjs';
import { folder } from './service.mjs';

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
