import { createHash } from 'node:crypto';

/** The account e-mail of a lobby username, as shared/supabaseAuth.ts `emailFor` makes it in the browser. */
export function emailFor(name) {
    const key = name.trim().normalize('NFC').toLowerCase();
    return 'p' + createHash('sha256').update(key, 'utf8').digest('hex').slice(0, 32) + '@players.gamuko.com';
}
