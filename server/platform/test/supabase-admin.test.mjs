// The platform's Supabase admins (supabase-admin.mjs): only a token signed with the project's key, for this project,
// not expired, of an account marked `app_metadata.admin = true`. Run: node --test server/platform/test/supabase-admin.test.mjs
import { generateKeyPairSync, sign } from 'node:crypto';
import assert from 'node:assert/strict';
import test from 'node:test';
import { supabaseAdmins } from '../supabase-admin.mjs';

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
    iss: URL_ + '/auth/v1', aud: 'authenticated', role: 'authenticated', sub: 'u-1', exp: now() + 3600,
    app_metadata: { provider: 'email', admin: true }, ...extra,
});

function checker() {
    let fetches = 0;
    const check = supabaseAdmins({ url: URL_, key: 'k', fetchKeys: async () => (fetches++, { keys: [jwk] }) });
    return { check, fetches: () => fetches };
}

test('an admin token of the project is accepted', async () => {
    const { check } = checker();
    assert.equal(await check(token(admin())), 'u-1');
});

test('tokens that are not an admin token of this project are refused', async () => {
    const { check } = checker();
    assert.equal(await check(token(admin({ app_metadata: { provider: 'email' } }))), null, 'not an admin');
    assert.equal(await check(token(admin({ app_metadata: { admin: 'true' } }))), null, 'admin must be true, not a string');
    assert.equal(await check(token(admin({ user_metadata: { admin: true }, app_metadata: {} }))), null, 'user_metadata is the user\'s own');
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
    assert.equal(await check(token(admin())), 'u-1', 'the known key still works');
});

test('without a project nothing is accepted', async () => {
    const check = supabaseAdmins({ url: '', fetchKeys: async () => ({ keys: [jwk] }) });
    assert.equal(await check(token(admin())), null);
});
