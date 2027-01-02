import { engineRegistry, processOf, processes, withBots } from './games.mjs';
import { casinoStack } from './stack.mjs';
import { spawn, execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const cwd = fileURLToPath(new URL('.', import.meta.url));
process.chdir(cwd);
const practice = process.argv.includes('--practice');
const games = practice ? Object.keys(engineRegistry).filter((g) => g !== 'flight') : (process.env.GAMES || Object.keys(engineRegistry).join(',')).split(',');
const demo = process.argv.includes('--demo');
const base = Number(process.env.BASE_PORT || (practice ? 9140 : 9120));
const key = () => randomBytes(32).toString('hex');
mkdirSync('.local', { recursive: true });
if (!existsSync('.local/keys.json')) {
    writeFileSync(
        '.local/keys.json',
        JSON.stringify(
            {
                admin: key(),
                operators: { X: key() },
            },
            null,
            2,
        ),
        { flag: 'wx', mode: 0o600 },
    );
}
const { admin, operators } = JSON.parse(readFileSync('.local/keys.json'));
// Retire the two original demo identities without touching archived financial records.
delete operators.Z;
delete operators.N;
execFileSync(process.execPath, ['build.mjs', ...games], { stdio: 'inherit' });
const common = { SERVICE_KEY: key(), AUTH_PORT: base + 1, POLICY_PORT: base };
const sandbox = demo || practice ? { PREVIEW_KEY: key() } : {};
if (demo || practice) {
    if (!practice) execFileSync(process.execPath, ['postgres.mjs', 'start'], { stdio: 'inherit' });
    const { writeGameRegistry } = await import('../../app/scripts/games.mjs');
    writeGameRegistry();
    const { createServer } = await import('../../app/node_modules/vite/dist/node/index.js');
    const vite = await createServer({
        root: fileURLToPath(new URL('../../app/', import.meta.url)),
        configFile: false,
        ...(practice ? { cacheDir: cwd + '.local/practice-vite' } : {}),
        optimizeDeps: { entries: ['play.html'] },
        define: { __APP_VERSION__: JSON.stringify('dev'), __APP_BUILT_AT__: JSON.stringify(new Date().toISOString()) },
        server: {
            host: '127.0.0.1',
            port: base + 11,
            strictPort: true,
            fs: { strict: true, allow: [fileURLToPath(new URL('../../app/', import.meta.url))] },
        },
    });
    await vite.listen();
}
const children = [];
function run(file, env) {
    const child = spawn(process.execPath, [file], { cwd, env: { ...process.env, ...env }, stdio: 'inherit' });
    children.push(child);
    child.once('exit', (code) => shutdown(code ?? 1));
}
function shutdown(code) {
    for (const child of children) child.kill();
    process.exit(code);
}
process.on('SIGTERM', () => shutdown(0));
process.on('SIGINT', () => shutdown(0));
if (process.send) process.on('disconnect', () => shutdown(0));
if (demo && !process.argv.includes('--background')) {
    process.stdin.resume();
    process.stdin.on('end', () => shutdown(0));
}
const stack = !practice && (demo || process.env.CASINO_DEMO === '1') ? casinoStack(base, operators, run) : null;
const enabled = stack ? [...games, 'roulette', 'slots'] : games;
if (stack) {
    const file = '.local/providers.json';
    if (!existsSync(file)) writeFileSync(file, JSON.stringify({ alpha: key(), beta: key() }), { mode: 0o600, flag: 'wx' });
    run('providers/main.mjs', {
        ...common,
        ...stack.game,
        PROVIDER_PORT: base + 8,
        PROVIDER_DB: '.local/providers.sqlite',
        PROVIDER_KEYS: readFileSync(file, 'utf8'),
    });
}
const bots = withBots(games) ? { BOT_PORT: base + 12, BOT_KEY: key() } : {};
const control = bots.BOT_PORT ? { BOT_ADMIN: key(), BOT_PORT: bots.BOT_PORT } : {};
// The players and their ratings (server/players), in SQLite.
const players = { PLAYERS_PORT: base + 15, PLAYERS_KEY: key() };
const crowd = { PLAYERS_PORT: players.PLAYERS_PORT, PLAYERS_ADMIN: key() };
run('../players/main.mjs', { ...players, ...crowd, PLAYERS_DB: cwd + (practice ? '.local/practice-players.sqlite' : '.local/players.sqlite') });
if (bots.BOT_PORT)
    run('.build/bots.mjs', {
        ...bots,
        ...control,
        OPERATORS: JSON.stringify(Object.keys(operators)),
        BOT_DB: practice ? '.local/practice-bots.sqlite' : '.local/bots.sqlite',
        // Bot-players (personas) with local ids.
        ...crowd,
        PERSONAS: process.env.PERSONAS || '120',
        PERSONA_FLOOR: process.env.PERSONA_FLOOR || '15',
        LIVE_GAMES: games.join(','),
    });
run('policy.mjs', {
    ...control,
    ...common,
    ...sandbox,
    ...stack?.report,
    GAMES: enabled.join(','),
    OPERATOR_DB: '.local/operators.sqlite',
    POLICY_DB: practice ? '.local/practice-networks.sqlite' : '.local/networks.sqlite',
    // The settings (global and per operator) in a local file: the demo needs no Supabase database.
    SITE_SQLITE: practice ? '.local/practice-site.sqlite' : '.local/site.sqlite',
    ADMIN_KEY: admin,
    OPERATORS: JSON.stringify(Object.keys(operators)),
});
run('auth.mjs', { ...common, ...sandbox, GAMES: enabled.join(','), OPERATOR_KEYS: JSON.stringify(operators) });
for (const { name, port } of processes(games))
    run('.build/' + name + '.mjs', {
        ...bots,
        ...players,
        ...common,
        ...(name === processOf('flight') ? stack?.game : {}),
        GAME_PORT: base + port,
        CLIENT_URL: demo || practice ? 'http://127.0.0.1:' + (base + 11) + '/' : process.env.CLIENT_URL || 'http://127.0.0.1:5173/',
    });
console.log('Backoffice http://127.0.0.1:' + base + '/ · keys in server/platform/.local/keys.json');
