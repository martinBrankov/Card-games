import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { readGames } from '../app/scripts/games.mjs';

const game = readGames().find((g) => g.id === process.argv[2]);
if (!game) throw Error('Expected game ID');
const root = fileURLToPath(new URL('.', import.meta.url));
const dir = join(root, '.build', game.id);
const web = join(root, '../server/platform/.build/web', game.id);
const appId = process.env.MOBILE_APP_ID || 'dev.sandbox.game' + game.id.replaceAll('-', '');
if (!/^[a-zA-Z]\w*(\.[a-zA-Z]\w*){2,}$/.test(appId)) throw Error('Invalid application ID');
execFileSync(process.execPath, [join(root, '../app/scripts/standalone.mjs'), game.id], { stdio: 'inherit' });
mkdirSync(dir, { recursive: true });
const webDir = 'www-' + Date.now();

const write = (name, object) => writeFileSync(join(dir, name), JSON.stringify(object, null, 2));
write('capacitor.config.json', { appId, appName: game.name, webDir });
cpSync(join(root, 'package.json'), join(dir, 'package.json'));
function cap(command, platform) {
    execFileSync(process.execPath, [join(root, 'node_modules/@capacitor/cli/bin/capacitor'), command, platform], {
        cwd: dir,
        stdio: 'inherit',
    });
}
// Generate the native shell before copying assets. SwiftPM resolution runs on the macOS builder.
for (const platform of ['android', 'ios']) if (!existsSync(join(dir, platform))) cap('add', platform);
cpSync(web, join(dir, webDir), { recursive: true });
cap('sync', 'android');
cap(process.platform === 'darwin' ? 'sync' : 'copy', 'ios');
