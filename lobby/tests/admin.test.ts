/**
 * Tests of the admin lock of the docs and the backoffice (shared/adminGate.ts): where it applies, the SQL that makes
 * an account an admin, the link to the SQL Editor, the form's checks and messages. Run by `node lobby/check.mjs`;
 * the gate in a browser: lobby/test_admin.py.
 */
import { adminGateNeeded, formProblem, gateError, grantSql, sqlEditorLink } from '../../shared/adminGate';
import { SupabaseError } from '../../shared/supabaseAuth';

function assert(ok: unknown, message: string): asserts ok {
    if (!ok) throw new Error(message);
}

const at = (url: string) => {
    const { hostname, protocol, search } = new URL(url);
    return { hostname, protocol, search };
};
const ID = '0F8E2C1A-6B7D-4E5F-9A0B-1C2D3E4F5A6B';

export const TESTS: [string, () => Promise<void>][] = [
    ['admin gate: locked on every public host, open on this computer unless ?admin-gate', async () => {
        for (const url of ['https://docs.gamuko.com/', 'https://admin.gamuko.com/lobby/backoffice/',
            'https://martinbrankov.github.io/Card-games/', 'https://gamuko.vercel.app/index.html']) {
            assert(adminGateNeeded(at(url)), 'locked: ' + url);
        }
        for (const url of ['http://localhost:5173/', 'http://127.0.0.1:9120/lobby/backoffice/', 'http://[::1]:8000/']) {
            assert(!adminGateNeeded(at(url)), 'open: ' + url);
        }
        assert(adminGateNeeded(at('http://127.0.0.1:8000/index.html?admin-gate')), 'forced');
        assert(!adminGateNeeded({ hostname: '', protocol: 'file:', search: '' }), 'a file on disk');
    }],
    ['admin gate: the SQL names exactly this account and only sets admin', async () => {
        const sql = grantSql({ id: ID, name: 'Мартин_1' });
        assert(sql !== null, 'made');
        assert(sql.includes(`where id = '${ID.toLowerCase()}';`), 'the account id');
        assert(sql.includes(`raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"admin": true}'::jsonb`), 'admin only');
        assert(sql.includes('„Мартин_1“'), 'the name in the comment');
        assert(grantSql({ id: "x' or true; --", name: 'martin' }) === null, 'no id, no SQL');
        assert(grantSql({ id: ID, name: "a'\n; drop" })?.includes('„?“'), 'an odd name stays out of the SQL');
    }],
    ['admin gate: the SQL Editor link carries the query', async () => {
        const sql = grantSql({ id: ID, name: 'martin' })!;
        const link = new URL(sqlEditorLink('vlzbstpkrsyrulkvymwi', sql));
        assert(link.origin === 'https://supabase.com' && link.pathname === '/dashboard/project/vlzbstpkrsyrulkvymwi/sql/new', link.href);
        assert(link.searchParams.get('content') === sql, 'content');
    }],
    ['admin gate: the form checks the name and passwords like the lobby', async () => {
        assert(formProblem('ab', 'password-123', null).includes('3 до 24'), 'short name');
        assert(formProblem('martin', 'short', null) !== '', 'sign-in: under Supabase floor');
        assert(formProblem('martin', 'nine-char', null) === '', 'sign-in: 9 characters');
        assert(formProblem('martin', 'nine-char', 'nine-char').includes('12'), 'new: 12 characters');
        assert(formProblem('martin', 'twelve-chars!', 'twelve-chars?') === 'Паролите не съвпадат.', 'repeat');
        assert(formProblem('Админ_1', 'twelve-chars!', 'twelve-chars!') === '', 'ok');
    }],
    ['admin gate: Supabase refusals in words', async () => {
        assert(gateError(new SupabaseError(400, 'invalid_credentials', 'x')).startsWith('Грешно'), 'wrong password');
        assert(gateError(new SupabaseError(429, 'whatever', 'x')).includes('минута'), 'rate limit');
        assert(gateError(new SupabaseError(500, 'boom', 'x')).includes('boom'), 'unknown code shown');
        assert(gateError(new TypeError('Failed to fetch')).includes('интернета'), 'offline');
    }],
];
