/**
 * The Gamuko app: the lobby and every game in one native shell (Capacitor). Inside are all the code, the pictures the
 * lobby shows on a phone and the files of the games `builtIn` in `app.json`, which play without internet at once. The
 * files of the other games come from the site with their first start and stay on the phone (`app/files.json` lists them,
 * android/AppFiles.java downloads them). (`prepare.mjs` makes an app of a single game, for operators.)
 *
 *   node lobby/build.mjs && python3 mobile/banners.py      first: which pictures of the lobby a phone shows
 *   node mobile/app.mjs web       → mobile/.build/app/www      the pages of the app (needs `npm ci` in app/)
 *   node mobile/app.mjs android   → the same + mobile/.build/app/android, the Android project (needs `npm ci` in mobile/)
 *
 * The files inside are served at the site's own address (https://gamuko.com), so with internet the app is the published
 * site for our server: sign-in, tables against people, the live lobby and flags. Without it the built ones are used.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gamesJson, lobbyCategories, readGames, writeGameRegistry } from '../app/scripts/games.mjs';
import { loaderIcons } from '../app/scripts/loader-icons.mjs';
import { packFiles } from '../app/scripts/pack-files.mjs';
import { build as buildLobby } from '../lobby/build.mjs';

const MOBILE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(MOBILE, '..');
const APP = join(ROOT, 'app');
const PACKS = join(APP, 'public/asset-packs');
const BANNERS = join(ROOT, 'lobby/banners');
const OUT = join(MOBILE, '.build/app');
const WWW = join(OUT, 'www');
const settings = JSON.parse(readFileSync(join(MOBILE, 'app.json'), 'utf8'));
const ADMOB = JSON.parse(readFileSync(join(ROOT, 'shared/admob.json'), 'utf8'));
/** The first Chrome / Android System WebView that runs our build (`es2022`: static blocks in classes). */
const WEBVIEW = 94;
const version = (process.env.GITHUB_SHA ?? `local-${Date.now()}`).slice(0, 12);
/** Where the files of exactly this version stay, also after the site has newer ones. */
const COMMIT = process.env.GITHUB_SHA ?? execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT }).toString().trim();
const SOURCE = `https://raw.githubusercontent.com/martinBrankov/Card-games/${COMMIT}/`;

const games = readGames();
const builtIn = settings.builtIn.map((id) => games.find((game) => game.id === id) ?? fail(`app.json: there is no game „${id}“`));
/** The flags without internet; the live ones come from our server. */
const flags = {
    ...JSON.parse(readFileSync(join(ROOT, 'shared/flags.json'), 'utf8')),
    categoryOf: lobbyCategories(APP, games.map((game) => game.id)),
};

function fail(message) {
    throw new Error(message);
}

/** The pages of the games (the two with their own renderer too: where Pixi does not start). */
async function buildGames() {
    writeGameRegistry();
    const { build } = await import(pathToFileURL(join(APP, 'node_modules/vite/dist/node/index.js')).href);
    await build({
        root: APP, configFile: false, publicDir: false, base: './', logLevel: 'error',
        define: { __APP_VERSION__: JSON.stringify(version), __APP_BUILT_AT__: JSON.stringify(new Date().toISOString()), __NATIVE_APP__: 'true' },
        plugins: [loaderIcons()],
        build: {
            target: 'es2022', outDir: WWW, emptyOutDir: true, chunkSizeWarningLimit: 1500,
            rollupOptions: { input: Object.fromEntries(['play', 'sprint', 'wolf'].map((page) => [page, join(APP, page + '.html')])) },
        },
    });
}

/** What a game asks for by the address on the site: its packs' files and its pictures of the loader and the menu. */
function filesOf(game) {
    const banners = [[`small/${game.id}-square`, `${game.id}-square`, `${game.id}-wide`], [`small/${game.id}-panorama`]]
        .map((names) => names.map((name) => name + '.webp').find((name) => existsSync(join(BANNERS, name)))).filter(Boolean);
    return [...packFiles(game, PACKS).files.map((file) => 'asset-packs/' + file), ...banners.map((name) => 'lobby/banners/' + name)];
}

const sourceOf = (path) => (path.startsWith('asset-packs/') ? join(APP, 'public', path) : join(ROOT, path));

/** Copies what is inside the app and lists the rest in app/files.json. */
function placeFiles() {
    const list = join(MOBILE, '.build/banners.json');
    if (!existsSync(list)) fail('Run first: node lobby/build.mjs && python3 mobile/banners.py');
    const inside = new Set([...builtIn.flatMap(filesOf), ...JSON.parse(readFileSync(list, 'utf8')).map((name) => 'lobby/banners/' + name)]);
    for (const path of inside) {
        mkdirSync(dirname(join(WWW, path)), { recursive: true });
        copyFileSync(sourceOf(path), join(WWW, path));
    }
    const files = [];
    const index = new Map();
    const add = (path) => {
        if (inside.has(path)) return null;
        if (!index.has(path)) {
            const content = readFileSync(sourceOf(path));
            index.set(path, files.push([path, createHash('sha256').update(content).digest('hex').slice(0, 20), content.length]) - 1);
        }
        return index.get(path);
    };
    const byGame = {};
    for (const game of games) {
        const own = filesOf(game).map(add).filter((i) => i !== null);
        if (own.length) byGame[game.id] = own;
    }
    // the lobby's pictures for bigger screens: only if a tablet or another arrangement of the backoffice asks for them
    for (const folder of ['', 'small/']) for (const name of readdirSync(join(BANNERS, folder))) if (name.endsWith('.webp')) add('lobby/banners/' + folder + name);
    mkdirSync(join(WWW, 'app'), { recursive: true });
    writeFileSync(join(WWW, 'app/files.json'), JSON.stringify({ site: 'https://gamuko.com/', source: SOURCE, files, games: byGame }));

    for (const pack of readdirSync(PACKS)) {
        const file = join(PACKS, pack, 'pack.json');
        if (!existsSync(file)) continue;
        const { extras: _extras, ...manifest } = JSON.parse(readFileSync(file, 'utf8'));
        mkdirSync(join(WWW, 'asset-packs', pack), { recursive: true });
        writeFileSync(join(WWW, 'asset-packs', pack, 'pack.json'), JSON.stringify(manifest));
    }
    cpSync(join(APP, 'public/licenses'), join(WWW, 'licenses'), { recursive: true });
    const mb = (paths) => (paths.reduce((sum, path) => sum + statSync(sourceOf(path)).size, 0) / 1e6).toFixed(1) + ' MB';
    console.log(`inside: ${builtIn.length} games and the lobby, ${mb([...inside])}; with the first start: ${Object.keys(byGame).length} games, ${mb([...new Set(Object.values(byGame).flat())].map((i) => files[i][0]))}`);
}

async function buildWeb() {
    await buildGames();
    // removes the loader's pictures of every game (loader-icons.mjs), too
    await buildLobby(join(WWW, 'lobby'), { app: true, copyBanners: false });
    placeFiles();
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
    // AdMob's id of the app (shared/admob.json): its SDK stops an app without one.
    const admob = `        <meta-data android:name="com.google.android.gms.ads.APPLICATION_ID" android:value="${ADMOB.android.app}" />\n`;
    const permissions = readFileSync(manifest, 'utf8');
    if (!permissions.includes(internet)) fail('AndroidManifest.xml of Capacitor has no INTERNET permission any more');
    if (!permissions.includes('    </application>')) fail('AndroidManifest.xml of Capacitor has another shape');
    // For `navigator.onLine`: without it the WebView always says that there is internet.
    writeFileSync(manifest, permissions.replace(internet, internet + '\n    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />').replace('    </application>', admob + '    </application>'));
    for (const name of ['MainActivity.java', 'AppFiles.java']) {
        const code = readFileSync(join(MOBILE, 'android', name), 'utf8').replace('__PACKAGE__', settings.id);
        writeFileSync(join(main, 'java', ...settings.id.split('.'), name), code);
    }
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
console.log(`✓ app → ${target === 'web' ? WWW : join(OUT, 'android')}`);
