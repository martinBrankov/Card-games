// Accounts for the personas, made like a person makes one in the lobby: a Supabase sign-up with the e-mail of the
// username (shared/supabaseAuth.ts `emailFor`) and a random password that nobody keeps (the bot never signs in: our
// servers seat it). So a persona's name is taken exactly like a person's (the lobby answers „заето“), and its id is an
// account id like everyone's. Supabase limits sign-ups per address, so they go one at a time; a refusal for too many
// waits and tries again. Used only where PERSONA_ACCOUNTS=supabase (serve.mjs on the real server).
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { repoFile } from '../files.mjs';

const PROJECT = JSON.parse(readFileSync(repoFile('shared/supabase.json'), 'utf8'));
const EMAIL_DOMAIN = 'players.gamuko.com';

/** The account e-mail of a username (as the lobby makes it). */
export function emailFor(name) {
    const key = name.trim().normalize('NFC').toLowerCase();
    return 'p' + createHash('sha256').update(key, 'utf8').digest('hex').slice(0, 32) + '@' + EMAIL_DOMAIN;
}

/** Thrown when Supabase wants us to wait (too many sign-ups): `wait` ms. */
export class SlowDown extends Error {
    constructor(wait) {
        super('Supabase asks to wait');
        this.wait = wait;
    }
}

/**
 * Makes the account of `name`: `{ id }`, or `{ taken: true }` if someone has the name already. `project` and `fetch`
 * are for tests.
 */
export async function createAccount(name, { project = PROJECT, fetch: get = fetch } = {}) {
    const headers = { apikey: project.key, 'content-type': 'application/json' };
    const response = await get(project.url + '/auth/v1/signup', {
        method: 'POST',
        headers,
        body: JSON.stringify({ email: emailFor(name), password: randomBytes(24).toString('base64url'), data: { name } }),
        signal: AbortSignal.timeout(10000),
    });
    if (response.status === 429) throw new SlowDown(5 * 60_000);
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
        const code = body.error_code ?? body.code;
        if (code === 'user_already_exists' || code === 'email_exists') return { taken: true };
        throw new Error('Supabase sign-up ' + response.status + ' ' + (code ?? ''));
    }
    const id = body.user?.id ?? body.id;
    if (typeof id !== 'string') throw new Error('Supabase gave no account id');
    // The sign-up opened a session: close it, nobody will use it.
    if (body.access_token) {
        await get(project.url + '/auth/v1/logout?scope=local', { method: 'POST', headers: { ...headers, authorization: 'Bearer ' + body.access_token },
            signal: AbortSignal.timeout(10000) }).catch(() => undefined);
    }
    return { id };
}
