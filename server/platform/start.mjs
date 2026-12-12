import { spawn, execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const cwd = fileURLToPath(new URL('.', import.meta.url));
process.chdir(cwd);
const games = (process.env.GAMES || 'associations,flight').split(',');
const base = Number(process.env.BASE_PORT || 9120);
const key = () => randomBytes(32).toString('hex');
mkdirSync('.local', { recursive: true });
if (!existsSync('.local/keys.json')) {
    writeFileSync('.local/keys.json', JSON.stringify({
        admin: key(), operators: { X: key(), Z: key(), N: key() }
    }, null, 2), { flag: 'wx', mode: 0o600 });
}
const { admin, operators } = JSON.parse(readFileSync('.local/keys.json'));
execFileSync(process.execPath, ['build.mjs', ...games], { stdio: 'inherit' });
const common = { SERVICE_KEY: key(), AUTH_PORT: base + 1, POLICY_PORT: base };
const children = [];
function run(file, env) {
    const child = spawn(process.execPath, [file], { cwd, env: { ...process.env, ...common, ...env }, stdio: 'inherit' });
    children.push(child);
    child.once('exit', code => shutdown(code ?? 1));
}
function shutdown(code) {
    for (const child of children) child.kill();
    process.exit(code);
}
process.on('SIGTERM', () => shutdown(0));
process.on('SIGINT', () => shutdown(0));
run('policy.mjs', { GAMES: games.join(','), POLICY_DB: '.local/networks.sqlite', ADMIN_KEY: admin, OPERATORS: JSON.stringify(Object.keys(operators)) });
run('auth.mjs', { GAMES: games.join(','), OPERATOR_KEYS: JSON.stringify(operators) });
for (const game of games) run('.build/' + game + '.mjs', {
    GAME_PORT: base + (game === 'flight' ? 3 : 2),
    CLIENT_URL: process.env.CLIENT_URL || 'http://127.0.0.1:5173/'
});
console.log('Backoffice http://127.0.0.1:' + base + '/ · keys in server/platform/.local/keys.json');
