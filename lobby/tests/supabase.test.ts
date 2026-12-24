/**
 * Tests of the Supabase accounts (shared/supabaseAuth.ts) against a fake Supabase Auth: names to e-mails, sign-up,
 * sign-in, renewal, sign-out, the shared cookie on gamuko.com and localStorage elsewhere. Run by `node lobby/check.mjs`.
 */
import {
    emailFor, SupabaseError, supabaseAccessToken, supabaseAccount, supabaseChangePassword, supabaseLogin, supabaseLogout, supabaseProjectRef,
    supabaseRegister, supabaseSession, useSupabaseProject,
} from '../../shared/supabaseAuth';

function assert(ok: unknown, message: string): asserts ok {
    if (!ok) throw new Error(message);
}

type Call = { url: string; method: string; headers: Record<string, string>; body: Record<string, unknown> };
type Answer = { status?: number; body: unknown } | Error;

/** A browser-like global: host, cookie jar, localStorage and a scripted fetch. */
function browser(host: string, answers: Answer[]) {
    const jar = new Map<string, string>();
    const local = new Map<string, string>();
    const calls: Call[] = [];
    const cookies: string[] = [];
    const g = globalThis as unknown as Record<string, unknown>;
    g.location = { hostname: host };
    g.document = {
        get cookie() {
            return [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
        },
        set cookie(text: string) {
            cookies.push(text);
            const [pair] = text.split('; ');
            const at = pair.indexOf('=');
            if (/Max-Age=0(;|$)/.test(text)) jar.delete(pair.slice(0, at));
            else jar.set(pair.slice(0, at), pair.slice(at + 1));
        },
    };
    g.localStorage = {
        getItem: (k: string) => local.get(k) ?? null,
        setItem: (k: string, v: string) => void local.set(k, v),
        removeItem: (k: string) => void local.delete(k),
    };
    g.fetch = async (url: string, init: RequestInit) => {
        calls.push({ url, method: init.method ?? 'GET', headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) });
        const answer = answers.shift();
        if (!answer) throw new Error('unexpected request ' + url);
        if (answer instanceof Error) throw answer;
        return new Response(JSON.stringify(answer.body), { status: answer.status ?? 200 });
    };
    useSupabaseProject({ url: 'https://demo.supabase.co/', key: 'sb_publishable_demo' });
    return { jar, local, calls, cookies };
}

/** An access token as Supabase makes it (base64url JSON; the signature is not checked by the pages). */
function token(sid: string, extra: Record<string, unknown> = {}): string {
    const part = (value: unknown) => btoa(unescape(encodeURIComponent(JSON.stringify(value))))
        .replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
    return `${part({ alg: 'ES256' })}.${part({ sub: 'u1', session_id: sid, ...extra })}.sig`;
}

async function signedIn(name: string, sid: string, expiresIn = 3600, extra: Record<string, unknown> = {}) {
    return {
        body: {
            access_token: token(sid, extra), refresh_token: 'r-' + sid, expires_at: Math.floor(Date.now() / 1000) + expiresIn,
            user: { email: await emailFor(name), user_metadata: { name } },
        },
    };
}

async function rejects(run: () => Promise<unknown>, code: string, message: string) {
    try {
        await run();
    } catch (reason) {
        assert(reason instanceof SupabaseError && reason.code === code, `${message}: got ${String(reason)}`);
        return;
    }
    throw new Error(message + ': no error');
}

export const TESTS: [string, () => Promise<void>][] = [
    ['supabase: a name is one e-mail, whatever the case and outer spaces', async () => {
        const email = await emailFor('Мартин_1');
        assert(email === 'p9ab3c6966acd07d7ae265c9a0a77fb06@players.gamuko.com', 'the server makes the same (server/platform/account-email.mjs)');
        assert(/^p[0-9a-f]{32}@players\.gamuko\.com$/.test(email), 'format ' + email);
        assert(await emailFor(' мартин_1 ') === email, 'case and spaces');
        assert(await emailFor('martin') !== email, 'other names differ');
    }],
    ['supabase: registration keeps the spelling and signs in (localStorage off gamuko.com)', async () => {
        const env = browser('martinbrankov.github.io', [await signedIn('Иван_2', 's1')]);
        const session = await supabaseRegister('Иван_2', 'twelve-chars!');
        assert(session?.name === 'Иван_2' && session.stamp === 's1', 'session ' + JSON.stringify(session));
        const [call] = env.calls;
        assert(call.url === 'https://demo.supabase.co/auth/v1/signup', 'url ' + call.url);
        assert(call.headers.apikey === 'sb_publishable_demo' && !call.headers.Authorization, 'headers');
        assert(call.body.email === await emailFor('иван_2') && (call.body.data as { name: string }).name === 'Иван_2', 'body');
        assert(env.local.has('gamuko_session') && env.jar.size === 0, 'stored in localStorage');
        assert((await supabaseSession())?.stamp === 's1', 'read back');
    }],
    ['supabase: on gamuko.com the sign-in is a cookie for every subdomain', async () => {
        const env = browser('docs.gamuko.com', [await signedIn('martin', 's2')]);
        await supabaseLogin('Martin', 'password-123');
        assert(env.cookies[0].includes('; Domain=gamuko.com; Path=/;') && env.cookies[0].includes('; Secure; SameSite=Lax'), env.cookies[0]);
        assert(env.local.size === 0, 'no localStorage');
        assert((await supabaseSession())?.name === 'martin', 'name from the account');
        await supabaseLogout();
        assert(env.jar.size === 0 && (await supabaseSession()) === null, 'signed out');
    }],
    ['supabase: wrong password is invalid_credentials and stores nothing', async () => {
        const env = browser('gamuko.com', [{ status: 400, body: { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' } }]);
        await rejects(() => supabaseLogin('martin', 'wrong-password'), 'invalid_credentials', 'refused');
        assert(env.calls[0].url.endsWith('/auth/v1/token?grant_type=password'), env.calls[0].url);
        assert(env.jar.size === 0, 'nothing stored');
    }],
    ['supabase: "Confirm email" on (no session) is an error, not a silent sign-in', async () => {
        browser('gamuko.com', [{ body: { id: 'u1', email: 'x' } }]);
        await rejects(() => supabaseRegister('martin', 'twelve-chars!'), 'no_session', 'needs a session');
    }],
    ['supabase: an account whose name is not its e-mail is refused', async () => {
        const answer = await signedIn('martin', 's3');
        (answer.body.user.user_metadata as { name: string }).name = 'Ivan';
        answer.body.user.email = await emailFor('someone');
        browser('gamuko.com', [answer]);
        await rejects(() => supabaseLogin('someone-else', 'password-123'), 'name_mismatch', 'name check');
    }],
    ['supabase: games read the sign-in without a request; the lobby renews it near its end', async () => {
        const env = browser('gamuko.com', [await signedIn('martin', 's4', 30), await signedIn('martin', 's4')]);
        const requests = () => env.calls.length;
        await supabaseLogin('martin', 'password-123');
        assert((await supabaseSession())?.stamp === 's4' && requests() === 1, 'game check: no request');
        assert((await supabaseSession(true))?.stamp === 's4' && requests() === 2, 'lobby renews');
        assert(env.calls[1].url.endsWith('/token?grant_type=refresh_token') && env.calls[1].body.refresh_token === 'r-s4', 'refresh');
        assert((await supabaseSession(true)) !== null && requests() === 2, 'fresh: no second renewal');
    }],
    ['supabase: offline the old sign-in stays; a refused one is dropped', async () => {
        const env = browser('gamuko.com', [await signedIn('martin', 's5', 10), new TypeError('offline'),
            { status: 400, body: { error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' } }]);
        await supabaseLogin('martin', 'password-123');
        assert((await supabaseSession(true))?.stamp === 's5', 'offline keeps playing');
        assert((await supabaseSession(true)) === null && env.jar.size === 0, 'refused → signed out');
    }],
    ['supabase: sign-out clears even when Supabase cannot be reached', async () => {
        const env = browser('gamuko.com', [await signedIn('martin', 's6'), new TypeError('offline')]);
        await supabaseLogin('martin', 'password-123');
        assert((await supabaseLogout()) === null && env.jar.size === 0, 'cleared');
        assert(env.calls[1].url.endsWith('/logout?scope=local') && env.calls[1].headers.Authorization === 'Bearer ' + token('s6'), 'logout call');
    }],
    ['supabase: a new password goes to PUT /user with the access token', async () => {
        const env = browser('gamuko.com', [await signedIn('martin', 's7'), { body: { id: 'u1' } }]);
        await supabaseLogin('martin', 'password-123');
        const session = await supabaseChangePassword('a-new-password!');
        assert(session?.stamp === 's7', 'same sign-in');
        const call = env.calls[1];
        assert(call.method === 'PUT' && call.url.endsWith('/auth/v1/user') && call.body.password === 'a-new-password!', 'request');
    }],
    ['supabase: the admin mark is app_metadata.admin of the token; a forced renewal picks up a new one', async () => {
        const id = '0f8e2c1a-6b7d-4e5f-9a0b-1c2d3e4f5a6b';
        const env = browser('admin.gamuko.com', [
            await signedIn('martin', 's8', 3600, { sub: id, app_metadata: { provider: 'email' } }),
            await signedIn('martin', 's8', 3600, { sub: id, app_metadata: { provider: 'email', admin: true } }),
        ]);
        const requests = () => env.calls.length;
        assert((await supabaseAccount()) === null, 'signed out: no account');
        await supabaseLogin('martin', 'password-123');
        const before = await supabaseAccount();
        assert(before?.id === id && before.name === 'martin' && before.admin === false && requests() === 1, 'not yet');
        assert((await supabaseAccessToken()) === token('s8', { sub: id, app_metadata: { provider: 'email' } }), 'token for APIs');
        const after = await supabaseAccount(true);
        assert(env.calls[1].url.endsWith('/token?grant_type=refresh_token') && after?.admin === true, 'renewed: admin');
        assert((await supabaseAccount())?.admin === true && requests() === 2, 'kept without a request');
    }],
    ['supabase: only admin === true counts; a refused renewal signs out', async () => {
        const env = browser('gamuko.com', [await signedIn('martin', 's9', 3600, { app_metadata: { admin: 'true' } }),
            { status: 400, body: { error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' } }]);
        await supabaseLogin('martin', 'password-123');
        assert((await supabaseAccount())?.admin === false, 'a string is no admin');
        assert((await supabaseAccount(true)) === null && env.jar.size === 0, 'refused → signed out');
    }],
    ['supabase: the project ref names the project in the dashboard', async () => {
        useSupabaseProject({ url: 'https://vlzbstpkrsyrulkvymwi.supabase.co/', key: 'k' });
        assert(supabaseProjectRef() === 'vlzbstpkrsyrulkvymwi', 'ref');
        useSupabaseProject({ url: 'https://auth.example.com', key: 'k' });
        assert(supabaseProjectRef() === null, 'a custom domain has none');
        useSupabaseProject(null);
        assert(supabaseProjectRef() === null, 'no project');
    }],
];
