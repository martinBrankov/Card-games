import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { socialStore } from '../social.mjs';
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
