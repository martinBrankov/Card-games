/**
 * The Gamuko app: the lobby and the games of `app.json` in one native shell (Capacitor), with every file inside, so it
 * starts and plays without internet. (`prepare.mjs` makes an app of a single game, for operators.)
 *
 *   node mobile/app.mjs web       → mobile/.build/app/www      the pages of the app (needs `npm ci` in app/)
 *   node mobile/app.mjs android   → the same + mobile/.build/app/android, the Android project (needs `npm ci` in mobile/)
 *
 * The files inside are served at the site's own address (https://gamuko.com), so with internet the app is the published
 * site for our server: sign-in, tables against people, the live lobby and flags. Without it the built ones are used.
 */
import { execFileSync } from 'node:child_process';
import { cpSync, copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gamesJson, lobbyCategories, readGames, writeGameRegistry } from '../app/scripts/games.mjs';
import { loaderIcons } from '../app/scripts/loader-icons.mjs';
import { packFiles } from '../app/scripts/pack-files.mjs';
import { build as buildLobby } from '../lobby/build.mjs';

const MOBILE = dirname(fileURLToPath(import.meta.url));
const APP = resolve(MOBILE, '../app');
const OUT = join(MOBILE, '.build/app');
const WWW = join(OUT, 'www');
const settings = JSON.parse(readFileSync(join(MOBILE, 'app.json'), 'utf8'));
/** The first Chrome / Android System WebView that runs our build (`es2022`: static blocks in classes). */
const WEBVIEW = 94;
const version = (process.env.GITHUB_SHA ?? `local-${Date.now()}`).slice(0, 12);

const all = readGames();
const games = settings.games.map((id) => all.find((game) => game.id === id) ?? fail(`app.json: there is no game „${id}“`));
/** The flags without internet; the live ones come from our server. */
const flags = {
    ...JSON.parse(readFileSync(join(MOBILE, '../shared/flags.json'), 'utf8')),
    categoryOf: lobbyCategories(APP, all.map((game) => game.id)),
};

function fail(message) {
    throw new Error(message);
}

/** play.html with these games only: the registry is replaced while bundling, never on disk. */
async function buildGames() {
    writeGameRegistry();
    const { build } = await import(pathToFileURL(join(APP, 'node_modules/vite/dist/node/index.js')).href);
    const entries = games.map((g) => `${JSON.stringify(g.id)}: () => import('../../${g.folder}/entry').then((m) => m.entry)`);
    const replaced = {
        '/core/game/entries.generated.ts': `export const GAME_ENTRIES = {${entries.join(', ')}};`,
        '/core/game/games.generated.ts': `export const GAME_LIST = ${gamesJson(games)};`,
        '/src/game/games.generated.ts': games.map((g) => `export * from './${g.dir}';`).join('\n'),
    };
    await build({
        root: APP, configFile: false, publicDir: false, base: './', logLevel: 'warn',
        define: { __APP_VERSION__: JSON.stringify(version), __APP_BUILT_AT__: JSON.stringify(new Date().toISOString()), __NATIVE_APP__: 'true' },
        plugins: [loaderIcons(games), {
            name: 'app-games',
            enforce: 'pre',
            load(id) {
                const file = Object.keys(replaced).find((end) => id.replaceAll('\\', '/').split('?')[0].endsWith(end));
                return file ? replaced[file] : null;
            },
        }],
        build: { target: 'es2022', outDir: WWW, emptyOutDir: true, chunkSizeWarningLimit: 1500, rollupOptions: { input: join(APP, 'play.html') } },
    });
}

/** The files of the asset packs these games use, and each pack's manifest with only their roles. */
function copyPacks() {
    const packs = join(APP, 'public/asset-packs');
    const manifests = {};
    const files = new Set();
    for (const game of games) {
        const needed = packFiles(game, packs);
        for (const file of needed.files) files.add(file);
        for (const [pack, manifest] of Object.entries(needed.manifests)) {
            manifests[pack] = { ...manifest, assets: { ...manifests[pack]?.assets, ...manifest.assets } };
        }
    }
    for (const file of files) {
        const target = join(WWW, 'asset-packs', file);
        mkdirSync(dirname(target), { recursive: true });
        copyFileSync(join(packs, file), target);
    }
    for (const [pack, manifest] of Object.entries(manifests)) writeFileSync(join(WWW, 'asset-packs', pack, 'pack.json'), JSON.stringify(manifest));
    cpSync(join(APP, 'public/licenses'), join(WWW, 'licenses'), { recursive: true });
}

async function buildWeb() {
    await buildGames();
    copyPacks();
    await buildLobby(join(WWW, 'lobby'), { app: { games: games.map((game) => game.id) } });
    writeFileSync(join(WWW, 'version.json'), JSON.stringify({ version }));
    writeFileSync(join(WWW, 'games.json'), gamesJson(games));
    writeFileSync(join(WWW, 'flags.json'), JSON.stringify(flags));
    copyFileSync(join(MOBILE, 'android/old.html'), join(WWW, 'old.html'));
    // The native shell opens the root; the app starts in the lobby.
    writeFileSync(join(WWW, 'index.html'), '<!doctype html><meta charset="utf-8"><style>html{background:#070709}</style><script>location.replace("lobby/")</script>\n');
}

/** The Android project: Capacitor's template (made anew every time) with our files of mobile/android over it. */
function prepareAndroid() {
    const android = join(OUT, 'android');
    rmSync(android, { recursive: true, force: true });
    writeFileSync(join(OUT, 'capacitor.config.json'), JSON.stringify({
        appId: settings.id, appName: settings.name, webDir: 'www', backgroundColor: '#070709',
        android: { minWebViewVersion: WEBVIEW }, server: { errorPath: 'old.html', hostname: 'gamuko.com' },
    }, null, 4));
    copyFileSync(join(MOBILE, 'package.json'), join(OUT, 'package.json'));
    execFileSync(process.execPath, [join(MOBILE, 'node_modules/@capacitor/cli/bin/capacitor'), 'add', 'android'], { cwd: OUT, stdio: 'inherit' });
    const main = join(android, 'app/src/main');
    // Capacitor's own splash pictures; ours is the icon on a dark screen (res/values/styles.xml).
    for (const folder of readdirSync(join(main, 'res'))) rmSync(join(main, 'res', folder, 'splash.png'), { force: true });
    for (const file of ['drawable/ic_launcher_background.xml', 'drawable-v24/ic_launcher_foreground.xml']) rmSync(join(main, 'res', file), { force: true });
    cpSync(join(MOBILE, 'android/res'), join(main, 'res'), { recursive: true });
    const manifest = join(main, 'AndroidManifest.xml');
    const internet = '<uses-permission android:name="android.permission.INTERNET" />';
    const permissions = readFileSync(manifest, 'utf8');
    if (!permissions.includes(internet)) fail('AndroidManifest.xml of Capacitor has no INTERNET permission any more');
    // For `navigator.onLine`: without it the WebView always says that there is internet.
    writeFileSync(manifest, permissions.replace(internet, internet + '\n    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />'));
    const activity = readFileSync(join(MOBILE, 'android/MainActivity.java'), 'utf8').replace('__PACKAGE__', settings.id);
    writeFileSync(join(main, 'java', ...settings.id.split('.'), 'MainActivity.java'), activity);
    const gradle = join(android, 'app/build.gradle');
    const build = process.env.GITHUB_RUN_NUMBER ?? '1';
    const text = readFileSync(gradle, 'utf8');
    const numbered = text.replace('versionCode 1', `versionCode ${Number(build)}`).replace('versionName "1.0"', `versionName "0.1.${Number(build)}-${version}"`);
    if (numbered === text) fail('app/build.gradle of Capacitor has no versionCode 1 any more');
    writeFileSync(gradle, numbered);
}

const target = process.argv[2];
if (!['web', 'android'].includes(target)) fail('node mobile/app.mjs web|android');
await buildWeb();
if (target === 'android') prepareAndroid();
console.log(`✓ app: ${games.map((game) => game.id).join(', ')} → ${target === 'web' ? WWW : join(OUT, 'android')}`);
