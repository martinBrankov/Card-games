import { engineRegistry, processOf, processes } from './games.mjs';
import { environments, PARTS, passing } from './services.mjs';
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
const keys = { ...passing(), admin };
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
const services = environments({ base, games: enabled, keys, state: cwd + '.local', prefix: practice ? 'practice-' : '', operators });
const { SERVICE_KEY, AUTH_PORT, SETTINGS_PORT } = services.auth;
const common = { SERVICE_KEY, AUTH_PORT, SETTINGS_PORT };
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
// No machines to choose from here: the gateway sends a ticket to the game's own port.
delete services.dispatcher;
delete services.gateway.DISPATCHER_PORT;
// The settings (global and per operator) in a local file: the demo needs no Supabase database.
services.settings.SITE_SQLITE = cwd + '.local/' + (practice ? 'practice-' : '') + 'site.sqlite';
services.coins.COINS_DB = cwd + '.local/' + (practice ? 'practice-' : '') + 'coins.sqlite';
Object.assign(services.gateway, stack?.report);
if (!demo && !practice) for (const service of [services.gateway, services.auth]) delete service.PREVIEW_KEY;
// Bot-players (personas) with local ids.
if (services.bots) Object.assign(services.bots, { LIVE_GAMES: games.join(','), PERSONAS: process.env.PERSONAS || '120', PERSONA_FLOOR: process.env.PERSONA_FLOOR || '15' });
for (const [name, env] of Object.entries(services)) run(PARTS[name].file, env);
const bots = services.bots ? { BOT_PORT: services.bots.BOT_PORT, BOT_KEY: services.bots.BOT_KEY } : {};
const players = { PLAYERS_PORT: services.players.PLAYERS_PORT, PLAYERS_KEY: services.players.PLAYERS_KEY };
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
