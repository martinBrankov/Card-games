// The platform's admins by their Supabase account: the backoffice on its own domain sends the account's access token
// (`Authorization: Bearer <JWT>`) instead of the admin key. A token counts if Supabase signed it (ES256, the project's
// public keys from /auth/v1/.well-known/jwks.json), it is not expired and it was made by this project for a signed-in
// user. The account is the platform's main admin if the project's owner marked it (`app_metadata.admin = true`, which
// users cannot set); an operator's own admin is listed in the platform's database (site-store.mjs, by e-mail).
import { createPublicKey, verify } from 'node:crypto';
import { readFileSync } from 'node:fs';

const project = JSON.parse(readFileSync(new URL('../../shared/supabase.json', import.meta.url), 'utf8'));
/** Wait this long before asking Supabase for its keys again after an unknown key id. */
const REFETCH_MS = 60000;
/** The same after an attempt that failed. */
const RETRY_MS = 5000;

/**
 * A checker of admin tokens for the Supabase project `url` (default: shared/supabase.json). `fetchKeys` returns the
 * JWKS (tests give their own). Without a project every token is refused.
 */
export function supabaseAccounts({ url = process.env.SUPABASE_URL || project.url, key = project.key, fetchKeys } = {}) {
    const base = (url || '').replace(/\/+$/, '');
    const load = fetchKeys ?? (async () => {
        const res = await fetch(base + '/auth/v1/.well-known/jwks.json', { headers: { apikey: key }, signal: AbortSignal.timeout(4000) });
        if (!res.ok) throw Error('JWKS ' + res.status);
        return res.json();
    });
    let keys = new Map();
    let fetched = 0;
    let loading = null; // the request for the keys under way: everybody who signs in meanwhile waits for it

    async function fetchKeysNow() {
        fetched = Date.now();
        try {
            const { keys: list } = await load();
            keys = new Map(list.filter((k) => k.kty === 'EC' && k.crv === 'P-256').map((k) => [k.kid, createPublicKey({ key: k, format: 'jwk' })]));
        } catch (error) {
            console.error('Supabase keys', error.message);
            fetched -= REFETCH_MS - RETRY_MS;
        }
        loading = null;
    }

    async function publicKey(kid) {
        if (!keys.has(kid) && !loading && Date.now() - fetched > REFETCH_MS) loading = fetchKeysNow();
        if (!keys.has(kid)) await loading;
        return keys.get(kid);
    }

    /**
     * The account of a valid token (`Bearer <JWT>`): `{ id, email, admin, name }`, else null. `name` is the lobby
     * username the account was made with (its metadata; check it against the e-mail before trusting it).
     */
    return async function account(authorization) {
        if (!base || typeof authorization !== 'string' || !authorization.startsWith('Bearer ')) return null;
        const parts = authorization.slice(7).split('.');
        if (parts.length !== 3) return null;
        try {
            const header = JSON.parse(Buffer.from(parts[0], 'base64url'));
            if (header.alg !== 'ES256' || typeof header.kid !== 'string') return null;
            const keyObject = await publicKey(header.kid);
            const signed = Buffer.from(parts[0] + '.' + parts[1]);
            if (!keyObject || !verify('sha256', signed, { key: keyObject, dsaEncoding: 'ieee-p1363' }, Buffer.from(parts[2], 'base64url'))) return null;
            const claims = JSON.parse(Buffer.from(parts[1], 'base64url'));
            const audience = [].concat(claims.aud);
            const ok = claims.iss === base + '/auth/v1' && audience.includes('authenticated') && claims.role === 'authenticated'
                && Number.isFinite(claims.exp) && claims.exp > Date.now() / 1000 && typeof claims.sub === 'string';
            const name = typeof claims.user_metadata?.name === 'string' ? claims.user_metadata.name : '';
            return ok ? { id: claims.sub, email: typeof claims.email === 'string' ? claims.email : '', admin: claims.app_metadata?.admin === true, name } : null;
        } catch {
            return null;
        }
    };
}
