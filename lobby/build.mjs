/**
 * Builds the lobby (lobby/src/main.ts) with esbuild into an output folder.
 *
 *   node lobby/build.mjs                 → lobby/.site   (checks, local preview)
 *   node lobby/build.mjs <out folder>    → that folder    (CI: app/dist/lobby, next to play.html)
 *
 * The lobby imports the app's catalog (`@app/core/game/catalog`, Pixi-free), so the game registry is
 * written first (app/scripts/games.mjs). Pictures: every `lobby/banners/<id>-<wide|tall|square|panorama|tower|logo|front|spark|divider>.<webp|png|jpg|avif>`
 * is copied to `<out>/banners/` and listed in `__BANNERS__` under its id: a game's id, `section-<kind id>` (`section-cards-panorama`
 * = the background of the kind's section), `header-<scene id>` (a scene of the header: `-panorama` + `-front`) or `lobby`
 * (`lobby-logo` = the title, `lobby-spark` / `lobby-divider` = the header's glint and ornament). Other files there (PROMPT.md…) are not published.
 */
import { createHash } from 'node:crypto';
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { lobbyAbout, lobbyHead, lobbyIntro } from '../site/build.mjs';

const LOBBY = dirname(fileURLToPath(import.meta.url));
const APP = resolve(LOBBY, '../app');
const OUT = resolve(process.argv[2] ?? join(LOBBY, '.site'));
const BANNER_FILE = /^(.+)-(wide|tall|square|panorama|tower|logo|front|spark|divider)\.(webp|png|jpe?g|avif)$/i;

/** esbuild from app/node_modules (CI, npm) or from the tool folders of the cloud session. */
async function loadEsbuild() {
    const local = join(APP, 'node_modules/esbuild/lib/main.js');
    if (existsSync(local)) return import(pathToFileURL(local).href);
    const check = await import(pathToFileURL(join(APP, 'tools/check/paths.mjs')).href);
    return import(pathToFileURL(check.requireTool(check.ESBUILD, 'esbuild')).href);
}

/**
 * Game id → { kind → url, small: { kind → url } } for the pictures in lobby/banners/, which are copied to
 * <out>/banners/; their half-size copies in lobby/banners/small/ (`lobby/scripts/small.py`) go to
 * <out>/banners/small/ and are listed only when the full picture is there. `copy: false` only lists them
 * (a server that serves lobby/banners/ itself at <out>/banners/, like the platform's backoffice); `wanted` = which names.
 */
export function collectBanners(from, to, version, copy = true, wanted = () => true) {
    const manifest = {};
    if (!existsSync(from)) return manifest;
    for (const [folder, small] of [['', false], ['small', true]]) {
        const source = join(from, folder);
        if (!existsSync(source)) continue;
        if (copy) mkdirSync(join(to, folder), { recursive: true });
        for (const name of readdirSync(source).sort()) {
            const match = BANNER_FILE.exec(name);
            if (!match || !statSync(join(source, name)).isFile()) continue;
            const [, game, rawKind] = match;
            if (!wanted(game)) continue;
            const kind = rawKind.toLowerCase();
            if (small && !manifest[game]?.[kind]) continue;
            if (copy) copyFileSync(join(source, name), join(to, folder, name));
            const url = `banners/${folder ? `${folder}/` : ''}${encodeURIComponent(name)}?v=${version}`;
            if (small) (manifest[game].small ??= {})[kind] = url;
            else (manifest[game] ??= {})[kind] = url;
        }
    }
    return manifest;
}

/** Pictures of the games themselves: not a section's, the header's or the lobby's own. */
const GAME_BANNER = /^(?!section-|header-|lobby-).+-(wide|tall|square|panorama|tower)$/;

/**
 * Game id → { kind → blurred preview (WebP as base64) } from lobby/data/blur.json (`lobby/scripts/blur.py`), for
 * `__BLURS__`; `stale` = the banners without a preview of the picture as it is now (they show none).
 */
export function collectBlurs(from = join(LOBBY, 'banners'), previews = JSON.parse(readFileSync(join(LOBBY, 'data/blur.json'), 'utf8'))) {
    const blurs = {};
    const stale = [];
    for (const name of readdirSync(from).sort()) {
        const match = BANNER_FILE.exec(name);
        if (!match || !GAME_BANNER.test(`${match[1]}-${match[2].toLowerCase()}`)) continue;
        const [hash, data] = previews[name] ?? [];
        if (hash !== createHash('sha256').update(readFileSync(join(from, name))).digest('hex').slice(0, 12)) stale.push(name);
        else (blurs[match[1]] ??= {})[match[2].toLowerCase()] = data;
    }
    return { blurs, stale };
}

/** The account store when LOBBY_AUTH is not set: Supabase once shared/supabase.json names a project, else this browser. */
function defaultAuth() {
    const project = JSON.parse(readFileSync(join(LOBBY, '../shared/supabase.json'), 'utf8'));
    return project.url && project.key ? 'supabase' : 'local';
}

/** The AdSense account tag (app/src/core/ads/ads.json `client`), by which AdSense verifies the site; empty without one. */
function adsenseTag() {
    const { client } = JSON.parse(readFileSync(join(APP, 'src/core/ads/ads.json'), 'utf8'));
    return /^ca-pub-\d+$/.test(client ?? '') ? `<meta name="google-adsense-account" content="${client}">` : '';
}

/** Which names of lobby/banners/ the mobile app needs: its games, the kinds they are in and the lobby's own. */
function bannersOf(ids) {
    const { categories } = JSON.parse(readFileSync(join(LOBBY, 'data/lobby.json'), 'utf8'));
    const empty = categories.filter((c) => !c.games.some((g) => ids.includes(g.id))).map((c) => c.id);
    return (name) => {
        const part = /^(section|header)-(.+)$/.exec(name);
        return part ? !empty.includes(part[2]) : name === 'lobby' || ids.includes(name);
    };
}

/** The mobile app's lobby: `games` (ids) is the whole catalog and `flags` the built flags. */
const appData = ({ games, flags }, readGames) => ({
    name: 'app-data',
    setup(bundle) {
        const list = readGames().filter((game) => games.includes(game.id));
        bundle.onLoad({ filter: /[\\/]core[\\/]game[\\/]games\.generated\.ts$/ }, () => ({ contents: `export const GAME_LIST = ${JSON.stringify(list)};`, loader: 'ts' }));
        bundle.onLoad({ filter: /[\\/]shared[\\/]flags\.json$/ }, () => ({ contents: JSON.stringify(flags), loader: 'json' }));
    },
});

/**
 * Builds the lobby and its backoffice into `out`; `copyBanners: false` leaves the pictures in lobby/banners/.
 * `app: { games, flags }` = the lobby inside the mobile app (mobile/app.mjs): only these games and their pictures, no
 * backoffice, no ads and no texts for search engines.
 */
export async function build(out = OUT, { copyBanners = true, app = null } = {}) {
    const auth = process.env.LOBBY_AUTH || defaultAuth();
    if (!['local', 'server', 'supabase'].includes(auth)) throw new Error('LOBBY_AUTH must be local, server or supabase');
    const esbuild = await loadEsbuild();
    const { readGames, writeGameRegistry } = await import(pathToFileURL(join(APP, 'scripts/games.mjs')).href);
    writeGameRegistry();
    const version = (process.env.GITHUB_SHA ?? `local-${Date.now()}`).slice(0, 12);

    rmSync(join(out, 'out'), { recursive: true, force: true });
    rmSync(join(out, 'banners'), { recursive: true, force: true });
    mkdirSync(join(out, 'out'), { recursive: true });
    const banners = collectBanners(join(LOBBY, 'banners'), join(out, 'banners'), version, copyBanners, app ? bannersOf(app.games) : undefined);
    // previews only of the pictures that are in this build
    const blurs = Object.fromEntries(Object.entries(collectBlurs().blurs).filter(([id]) => banners[id]));

    await esbuild.build({
        entryPoints: { lobby: join(LOBBY, 'src/main.ts'), profile: join(LOBBY, 'src/profile.ts') },
        bundle: true,
        format: 'esm',
        outdir: join(out, 'out'),
        alias: { '@app': join(APP, 'src') },
        plugins: app ? [appData(app, readGames)] : [],
        define: { __BANNERS__: JSON.stringify(banners), __BLURS__: JSON.stringify(blurs), __LOBBY_VERSION__: JSON.stringify(version) },
        minify: !!process.env.GITHUB_SHA,
        sourcemap: process.env.GITHUB_SHA ? false : 'inline',
        target: 'es2022',
        logLevel: 'error',
    });
    writeFileSync(join(out, 'lobby.css'), ['styles.css', 'sponsor.css', 'profile.css'].map(file => readFileSync(join(LOBBY, 'src', file), 'utf8')).join('\n'));
    // the fonts of the games' interface, beside lobby.css
    cpSync(join(APP, 'public/asset-packs/emerald/fonts'), join(out, 'fonts'), { recursive: true });
    const adsense = app ? '' : adsenseTag();
    const page = (name) => readFileSync(join(LOBBY, name), 'utf8').replaceAll('__VERSION__', version).replace('__AUTH__', auth).replace('<!--ADSENSE-->', adsense);
    // title, description and the text of the first page for search engines (site/data/site.json)
    writeFileSync(join(out, 'index.html'), page('index.html')
        .replace('<!--SEO-->', () => app ? '<title>Gamuko</title>' : lobbyHead())
        .replace('<!--INTRO-->', () => app ? '' : lobbyIntro())
        .replace('<!--ABOUT-->', () => app ? '' : lobbyAbout()));
    writeFileSync(join(out, 'profile.html'), page('profile.html'));
    writeFileSync(join(out, 'privacy.html'), page('privacy.html'));
    writeFileSync(join(out, 'version.json'), JSON.stringify({ version, auth }));
    if (app) return { out, version, banners };
    const { buildBackoffice } = await import('../backoffice/build.mjs');
    await buildBackoffice(esbuild, out, banners, version);
    return { out, version, banners };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const { out, banners } = await build();
    console.log(`✓ lobby built → ${out} (pictures of ${Object.keys(banners).length} games / kinds / the lobby)`);
}
