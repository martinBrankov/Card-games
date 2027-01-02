// Runs the services of the platform on a real server (server/deploy; services.mjs says what each of them is):
//
//   node serve.mjs <name>   one service, in this process: the systemd unit card-service@<name>
//   node serve.mjs --keys   only makes the keys that are missing (setup.sh, before the first start)
//   node serve.mjs          all of them, each in its own process (to try the server here)
//
// A service may start anew at any time: nobody plays in it, and those who ask it knock until it is back. The games run
// in instances of their own (instance.mjs), here and on other machines, and reach the services through the gateway's
// /fleet/…. No demo client, no demo operators, no wallet (it needs PostgreSQL: start.mjs --demo).
//
// Settings from the environment (/etc/card-games/platform.env on the server):
//   PLATFORM_STATE  folder for the keys and the SQLite files (default server/platform/.local)
//   PUBLIC_URL      the proxy's address, e.g. https://api.gamuko.com/ (ticket links /games/<game>/enter)
//   BASE_PORT       first port (default 9120: the gateway; the others in services.mjs)
//   GAMES           the games of the platform (default all of games.mjs)
// Admins sign in with a Supabase admin account (supabase-admin.mjs) or the admin key in $PLATFORM_STATE/keys.json, which
// is made on the first start and never leaves the server. The site's settings (server/settings/site-store.mjs) live in
// the project's database once an admin gave its password in the backoffice (the login made with it:
// $PLATFORM_STATE/database.json; the settings the database gave last: settings.json).
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { engineRegistry } from './games.mjs';
import { environments, keep, PARTS } from './services.mjs';

const cwd = fileURLToPath(new URL('.', import.meta.url));
const only = process.argv[2];
const state = resolve(process.env.PLATFORM_STATE || join(cwd, '.local'));
process.chdir(cwd);
mkdirSync(state, { recursive: true });
const keys = keep(join(state, 'keys.json'));
if (only !== '--keys') {
    if (!process.env.PUBLIC_URL) throw Error('PUBLIC_URL is missing');
    const games = (process.env.GAMES || Object.keys(engineRegistry).join(',')).split(',').filter(Boolean);
    const all = environments({ base: Number(process.env.BASE_PORT || 9120), games, keys, state });
    const database = { SITE_DATABASE: join(state, 'database.json') };
    Object.assign(all.settings, database, { SITE_SNAPSHOT: join(state, 'settings.json'), SUPABASE_ADMINS: '1' });
    // The players and their ratings: in the database once its login is there, before that in players.sqlite, which moves
    // into the database at the next start.
    Object.assign(all.players, database);
    Object.assign(all.coins, database);
    all.gateway.SUPABASE_ADMINS = '1';
    all.auth.AUTH_DB = join(state, 'sessions.sqlite');
    // Bot-players (bots/roster.mjs): PERSONAS of them with accounts in Supabase (one sign-up at a time), at least
    // PERSONA_FLOOR online at any moment.
    if (all.bots)
        Object.assign(all.bots, {
            PERSONAS: process.env.PERSONAS || '500', PERSONA_FLOOR: process.env.PERSONA_FLOOR || '40', PERSONA_ACCOUNTS: process.env.PERSONA_ACCOUNTS ?? 'supabase',
        });
    if (only) {
        if (!Object.hasOwn(all, only)) throw Error('No service ' + only);
        Object.assign(process.env, all[only]);
        await import(new URL(PARTS[only].file, import.meta.url));
    } else {
        const children = Object.keys(all).map((name) => spawn(process.execPath, ['serve.mjs', name], { cwd, stdio: 'inherit' }));
        const end = (code) => (children.forEach((child) => child.kill()), process.exit(code));
        for (const child of children) child.once('exit', (code) => end(code ?? 1));
        for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => end(0));
    }
}
