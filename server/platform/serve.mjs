// The platform on a real server (server/deploy, systemd unit card-platform): the policy service with the operator API
// of the backoffice, the operator keys and tickets, the game servers and the bots. No demo client, no demo operators,
// no wallet (it needs PostgreSQL: start.mjs --demo).
//
// Settings from the environment (/etc/card-games/platform.env on the server):
//   PLATFORM_STATE  folder for the keys and the SQLite files (default server/platform/.local)
//   PUBLIC_URL      the proxy's address, e.g. https://api.gamuko.com/ (ticket links /games/<game>/enter, wss:// for the play page)
//   CLIENT_URL      the site with play.html, e.g. https://gamuko.com/
//   BASE_PORT       first port (default 9120: policy 9120, tickets 9121, games and bots as in games.mjs / start.mjs)
//   GAMES           game servers to run (default all of games.mjs)
// Admins sign in to the operator API with a Supabase admin account (supabase-admin.mjs) or the admin key in
// $PLATFORM_STATE/keys.json, which is made on the first start and never leaves the server. The site's settings
// (site-store.mjs) live in the project's database once an admin gave its password in the backoffice (the login made with
// it: $PLATFORM_STATE/database.json; the settings the database gave last: settings.json).
import { engineRegistry, processes, withBots } from './games.mjs';
import { whenQuiet } from '../quiet.mjs';
import { spawn, execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const cwd = fileURLToPath(new URL('.', import.meta.url));
process.chdir(cwd);
const state = resolve(process.env.PLATFORM_STATE || '.local');
const base = Number(process.env.BASE_PORT || 9120);
const games = (process.env.GAMES || Object.keys(engineRegistry).join(',')).split(',').filter(Boolean);
const key = () => randomBytes(32).toString('hex');
for (const name of ['PUBLIC_URL', 'CLIENT_URL']) if (!process.env[name]) throw Error(name + ' is missing');

mkdirSync(state, { recursive: true });
const keysFile = join(state, 'keys.json');
if (!existsSync(keysFile)) writeFileSync(keysFile, JSON.stringify({ admin: key() }, null, 2), { flag: 'wx', mode: 0o600 });
const { admin } = JSON.parse(readFileSync(keysFile, 'utf8'));

execFileSync(process.execPath, ['build.mjs', '--no-site', ...games], { stdio: 'inherit' });

const children = [];
function run(file, env, stdio = 'inherit') {
    const child = spawn(process.execPath, [file], { cwd, env: { ...process.env, ...env }, stdio });
    children.push(child);
    child.once('exit', (code) => shutdown(code ?? 1));
    return child;
}
function shutdown(code) {
    for (const child of children) child.kill();
    process.exit(code);
}
process.on('SIGTERM', () => shutdown(0));
process.on('SIGINT', () => shutdown(0));
/** The game servers: they answer `people` with how many are there. */
const gameServers = [];
const people = (child) =>
    new Promise((resolve, reject) => {
        setTimeout(reject, 3000, Error('no answer')).unref();
        child.once('message', resolve);
        child.send('people');
    });
process.on('SIGUSR2', whenQuiet(async () => (await Promise.all(gameServers.map(people))).reduce((a, b) => a + b, 0), () => shutdown(0)));

const common = { SERVICE_KEY: key(), AUTH_PORT: base + 1, POLICY_PORT: base };
// Test sessions of the backoffice (only admins reach them).
const preview = { PREVIEW_KEY: key() };
const bots = withBots(games) ? { BOT_PORT: base + 12, BOT_KEY: key() } : {};
const control = bots.BOT_PORT ? { BOT_ADMIN: key(), BOT_PORT: bots.BOT_PORT } : {};
// Operators live in the registry (operators.sqlite); none is fixed in the environment.
const operators = JSON.stringify([]);
// Bot-players (bots/roster.mjs): PERSONAS of them with accounts in Supabase (PERSONA_ACCOUNTS=supabase, one sign-up at a
// time), at least PERSONA_FLOOR online at any moment; players and ratings in the database once its login is in
// database.json, before that in players.sqlite, which moves into the database at the next start.
if (bots.BOT_PORT)
    run('.build/bots.mjs', {
        ...bots,
        ...control,
        OPERATORS: operators,
        BOT_DB: join(state, 'bots.sqlite'),
        PLAYERS_DB: join(state, 'players.sqlite'),
        SITE_DATABASE: join(state, 'database.json'),
        PERSONAS: process.env.PERSONAS || '500',
        PERSONA_FLOOR: process.env.PERSONA_FLOOR || '40',
        PERSONA_ACCOUNTS: process.env.PERSONA_ACCOUNTS ?? 'supabase',
        LIVE_GAMES: games.join(','),
    });
run('policy.mjs', {
    ...control,
    ...common,
    ...preview,
    SUPABASE_ADMINS: '1',
    SITE_DATABASE: join(state, 'database.json'),
    SITE_SNAPSHOT: join(state, 'settings.json'),
    GAMES: games.join(','),
    OPERATOR_DB: join(state, 'operators.sqlite'),
    POLICY_DB: join(state, 'networks.sqlite'),
    ADMIN_KEY: admin,
    OPERATORS: operators,
});
run('auth.mjs', { ...common, ...preview, GAMES: games.join(','), OPERATOR_KEYS: '{}' });
for (const { name, port } of processes(games))
    gameServers.push(run('.build/' + name + '.mjs', { ...(name === 'flight' ? {} : bots), ...common, GAME_PORT: base + port }, ['inherit', 'inherit', 'inherit', 'ipc']));
console.log('Platform on 127.0.0.1:' + base + ' · public ' + process.env.PUBLIC_URL + ' · state ' + state);
