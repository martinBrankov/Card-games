// The platform's Supabase accounts (supabase-admin.mjs): only a token signed with the project's key, for this project,
// not expired; `admin` only for an account marked `app_metadata.admin = true`. Run: node --test server/platform/test/supabase-admin.test.mjs
import { generateKeyPairSync, sign } from 'node:crypto';
import assert from 'node:assert/strict';
import test from 'node:test';
import { supabaseAccounts } from '../supabase-admin.mjs';

const URL_ = 'https://demo.supabase.co';
const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const other = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'ES256', use: 'sig' };

function token(claims, { kid = 'k1', key = privateKey, alg = 'ES256' } = {}) {
    const part = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const head = part({ alg, kid, typ: 'JWT' }) + '.' + part(claims);
    return 'Bearer ' + head + '.' + sign('sha256', Buffer.from(head), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
}

const now = () => Math.floor(Date.now() / 1000);
const admin = (extra = {}) => ({
    iss: URL_ + '/auth/v1', aud: 'authenticated', role: 'authenticated', sub: 'u-1', email: 'p1@players.gamuko.com', exp: now() + 3600,
    app_metadata: { provider: 'email', admin: true }, ...extra,
});

function checker() {
    let fetches = 0;
    const check = supabaseAccounts({ url: URL_, key: 'k', fetchKeys: async () => (fetches++, { keys: [jwk] }) });
    return { check, fetches: () => fetches };
}

const ADMIN = { id: 'u-1', email: 'p1@players.gamuko.com', admin: true, name: '' };

test('a token of the project is accepted; admin only with app_metadata.admin === true', async () => {
    const { check } = checker();
    assert.deepEqual(await check(token(admin())), ADMIN);
    assert.deepEqual(await check(token(admin({ app_metadata: { provider: 'email' } }))), { ...ADMIN, admin: false }, 'not an admin');
    assert.deepEqual(await check(token(admin({ app_metadata: { admin: 'true' } }))), { ...ADMIN, admin: false }, 'admin must be true, not a string');
    assert.deepEqual(await check(token(admin({ user_metadata: { admin: true }, app_metadata: {} }))), { ...ADMIN, admin: false }, 'user_metadata is the user\'s own');
});

test('tokens that are not of this project, expired or forged are refused', async () => {
    const { check } = checker();
    assert.equal(await check(token(admin({ exp: now() - 1 }))), null, 'expired');
    assert.equal(await check(token(admin({ iss: 'https://other.supabase.co/auth/v1' }))), null, 'other project');
    assert.equal(await check(token(admin({ role: 'anon', aud: 'anon' }))), null, 'not signed in');
    assert.equal(await check(token(admin(), { key: other.privateKey })), null, 'signed with another key');
    assert.equal(await check(token(admin(), { alg: 'HS256' })), null, 'other algorithm');
    const [head, body, signature] = token(admin()).slice(7).split('.');
    const forged = Buffer.from(JSON.stringify(admin({ sub: 'u-2' }))).toString('base64url');
    assert.equal(await check('Bearer ' + head + '.' + forged + '.' + signature), null, 'claims changed after signing');
    assert.equal(await check('Bearer ' + head + '.' + body), null, 'no signature');
    assert.equal(await check('Basic abc'), null, 'not a bearer token');
    assert.equal(await check(undefined), null, 'no header');
});

test('an unknown key id asks Supabase again, at most once a minute', async () => {
    const { check, fetches } = checker();
    assert.equal(await check(token(admin(), { kid: 'k2' })), null);
    assert.equal(await check(token(admin(), { kid: 'k3' })), null);
    assert.equal(fetches(), 1);
    assert.deepEqual(await check(token(admin())), ADMIN, 'the known key still works');
});

test('everybody who signs in while the keys are on their way waits for them', async () => {
    let answer;
    const check = supabaseAccounts({ url: URL_, key: 'k', fetchKeys: () => new Promise((done) => (answer = done)) });
    const both = Promise.all([check(token(admin())), check(token(admin()))]);
    await new Promise((done) => setTimeout(done, 10));
    answer({ keys: [jwk] });
    assert.deepEqual(await both, [ADMIN, ADMIN]);
});

test('without a project nothing is accepted', async () => {
    const check = supabaseAccounts({ url: '', fetchKeys: async () => ({ keys: [jwk] }) });
    assert.equal(await check(token(admin())), null);
});
