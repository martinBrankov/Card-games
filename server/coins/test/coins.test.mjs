// Gamuko Coins: earning with ads, buying once per purchase, the limits; then the service behind the gateway.
import assert from 'node:assert/strict';
import { generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { join } from 'node:path';
import test from 'node:test';
import { emailFor } from '../../platform/account-email.mjs';
import { fake, folder, freePort, key, service } from '../../platform/test/service.mjs';
import { Coins } from '../coins.mjs';
import { AD, OFFERS } from '../offers.mjs';
import { coinsStore } from '../store.mjs';

const ANN = randomUUID(), BOB = randomUUID();
const refused = (status) => (error) => error.status === status;
async function open(t) {
    let now = Date.parse('2027-01-02T10:00:00Z');
    const store = await coinsStore({ sqlite: join(folder(t), 'coins.sqlite') });
    t.after(() => store.close());
    const coins = new Coins({ store, now: () => now });
    const later = (ms) => (now += ms);
    const watch = async (player) => {
        const { id } = await coins.adStart(player);
        later(AD.leastMs);
        return coins.adDone(player, id);
    };
    return { coins, later, watch };
}
const number = () => randomUUID();

test('an ad gives coins once, not before its time, and only so many a day', async (t) => {
    const { coins, later, watch } = await open(t);
    assert.deepEqual([(await coins.state(ANN)).balance, (await coins.state(ANN)).ad.left], [0, AD.perDay]);
    const { id } = await coins.adStart(ANN);
    await assert.rejects(coins.adDone(ANN, id), refused(409), 'too soon');
    later(AD.leastMs);
    await assert.rejects(coins.adDone(BOB, id), refused(409), 'another player`s ad');
    assert.equal((await coins.adDone(ANN, id)).balance, AD.coins);
    assert.equal((await coins.adDone(ANN, id)).balance, AD.coins, 'the answer was lost: asked again, paid once');
    for (let i = 1; i < AD.perDay; i++) await watch(ANN);
    const full = await coins.state(ANN);
    assert.deepEqual([full.balance, full.ad.left], [AD.coins * AD.perDay, 0]);
    await assert.rejects(coins.adStart(ANN), refused(429));
    assert.equal((await watch(BOB)).balance, AD.coins);
    later(13 * 3600_000); // after midnight in Sofia
    assert.equal((await watch(ANN)).ad.left, AD.perDay - 1);
});

test('an ad begun before midnight counts for the new day; a forgotten one gives nothing', async (t) => {
    const { coins, later } = await open(t);
    later(12 * 3600_000 - 3000); // 23:59:57 in Sofia
    const { id } = await coins.adStart(ANN);
    later(AD.leastMs);
    assert.equal((await coins.adDone(ANN, id)).ad.left, AD.perDay - 1);
    const old = await coins.adStart(ANN);
    later(AD.longestMs + 1);
    await assert.rejects(coins.adDone(ANN, old.id), refused(409));
});

test('buying: never below zero, once per number, days are added, a skin once and then worn', async (t) => {
    const { coins, later, watch } = await open(t);
    await assert.rejects(coins.buy(ANN, 'hint', number()), refused(402));
    for (let day = 0; day < 4; day++, later(86_400_000)) for (let i = 0; i < AD.perDay; i++) await watch(ANN);
    const first = number();
    const bought = await coins.buy(ANN, 'ads-1', first);
    assert.deepEqual([bought.balance, bought.adsUntil - bought.now], [400 - OFFERS['ads-1'].price, 86_400_000]);
    assert.equal((await coins.buy(ANN, 'ads-1', first)).balance, bought.balance, 'the same number again');
    assert.equal((await coins.buy(ANN, 'ads-1', number())).adsUntil - bought.now, 2 * 86_400_000);
    await assert.rejects(coins.wear(ANN, 'glass'), refused(403));
    const glass = await coins.buy(ANN, 'skin-glass', number());
    assert.deepEqual([glass.owned, glass.skin], [['glass'], 'glass']);
    await assert.rejects(coins.buy(ANN, 'skin-glass', number()), refused(409));
    assert.equal((await coins.wear(ANN, 'emerald')).skin, 'emerald');
    assert.equal((await coins.wear(ANN, null)).skin, null);
    const { balance } = await coins.state(ANN);
    const many = await Promise.allSettled(Array.from({ length: 300 }, () => coins.buy(ANN, 'hint', number())));
    assert.equal(many.filter((r) => r.status === 'fulfilled').length, Math.floor(balance / OFFERS.hint.price));
    for (const [item, id] of [['gold', number()], ['constructor', number()], ['hint', 'short'], ['hint', undefined]]) await assert.rejects(coins.buy(ANN, item, id), refused(400));
});

test('through the gateway: the signed-in player alone, and only with the flag', async (t) => {
    const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const supabase = await fake(t, () => ({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'k1' }] }));
    const url = 'http://127.0.0.1:' + supabase.port;
    const part = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const token = (sub, name) => {
        const head = part({ alg: 'ES256', kid: 'k1' }) + '.' + part({ iss: url + '/auth/v1', aud: 'authenticated', role: 'authenticated', sub, email: emailFor(name), user_metadata: { name }, exp: Date.now() / 1000 + 120 });
        return head + '.' + sign('sha256', Buffer.from(head), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
    };
    const flags = { flags: { coins: { all: false, groups: { t: true }, categories: {}, games: {} } }, groups: { t: { name: 'T', members: ['ann'] } }, extra: [{ flags: {}, groups: {} }] };
    const settings = await fake(t, () => ({ games: [], flags }));
    const [port, door] = [await freePort(), await freePort()];
    const env = { SERVICE_KEY: key('s'), SETTINGS_PORT: settings.port, COINS_PORT: port, COINS_DB: join(folder(t), 'coins.sqlite'), GATEWAY_PORT: door, GAMES: 'chess', SUPABASE_ADMINS: '1', SUPABASE_URL: url };
    await service(t, '../coins/main.mjs', port, env);
    const ask = await service(t, '../gateway/main.mjs', door, env);
    const coins = (who, body) => ask('/v1/coins', who, body);
    const ann = token(ANN, 'ann');
    assert.equal((await coins(null, { action: 'state' })).status, 401);
    assert.equal((await coins(token(BOB, 'bob'), { action: 'state' })).status, 403, 'the flag is off for him');
    assert.equal((await coins(ann, { action: 'state' })).body.balance, 0);
    assert.equal((await coins(ann, { action: 'buy', item: 'hint', key: number() })).status, 402);
    const { body: { id } } = await coins(ann, { action: 'adStart' });
    assert.equal((await coins(ann, { action: 'adDone', id })).status, 409);
    for (const action of ['give', 'constructor', undefined]) assert.equal((await coins(ann, { action })).status, 400, String(action));
    const res = await fetch('http://127.0.0.1:' + door + '/v1/coins', { method: 'OPTIONS', headers: { origin: 'https://gamuko.com' } });
    assert.deepEqual([res.status, res.headers.get('access-control-allow-origin')], [204, 'https://gamuko.com']);
});
