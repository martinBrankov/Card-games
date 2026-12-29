import { createReadStream } from 'node:fs';
import { loaderIcons } from './scripts/loader-icons.mjs';
import { resolve } from 'node:path';
import ts from 'typescript';
import { defineConfig, type Plugin } from 'vite';
import { buildDocsGuide, buildDocsModel } from './scripts/docs-model.mjs';
import { gamesJson, writeGameRegistry } from './scripts/games.mjs';
import ads from './src/core/ads/ads.json';
import flags from '../shared/flags.json';
import lobby from '../lobby/data/lobby.json';
import { parseFlags, withCategories } from '../shared/flags';

// Build id: the git commit on GitHub Actions, a timestamp elsewhere, "dev" for the dev server.
const isBuild = process.argv.includes('build');
const version = isBuild ? (process.env.GITHUB_SHA ?? `local-${Date.now()}`).slice(0, 12) : 'dev';
const builtAt = new Date().toISOString();

/** Writes dist/version.json – the running app polls it to detect a newer deploy. */
function versionFile(): Plugin {
    return {
        name: 'version-file',
        apply: 'build',
        generateBundle() {
            this.emitFile({
                type: 'asset',
                fileName: 'version.json',
                source: JSON.stringify({ version, builtAt }),
            });
        },
    };
}

/**
 * Writes dist/ads.txt once src/core/ads/ads.json has an AdSense publisher id: the list of who may sell ads
 * on the site. Google reads it at the root of the domain, so it counts only where the app is served there.
 */
function adsTxt(): Plugin {
    return {
        name: 'ads-txt',
        apply: 'build',
        generateBundle() {
            const publisher = ads.client.replace(/^ca-/, '');
            if (!publisher) return;
            this.emitFile({ type: 'asset', fileName: 'ads.txt', source: `google.com, ${publisher}, DIRECT, f08c47fec0942fa0\n` });
        },
        // AdSense finds the site's account by this tag (the way to verify the site under Sites). No Google script loads.
        transformIndexHtml() {
            return ads.client ? [{ tag: 'meta', attrs: { name: 'google-adsense-account', content: ads.client }, injectTo: 'head' }] : [];
        },
    };
}

/**
 * Writes dist/flags.json – the feature flags of the backoffice (shared/flags.json) with `categoryOf`, the lobby category
 * of every game (lobby/data/lobby.json; unlisted games in its `rest` one). Pages read it fresh on every start
 * (app/src/featureFlags.ts), so a change published by the backoffice applies with its deploy.
 */
function flagsFile(): Plugin {
    return {
        name: 'flags-file',
        apply: 'build',
        generateBundle() {
            const ids = (JSON.parse(gamesJson()) as { id: string }[]).map((g) => g.id);
            const published = withCategories(parseFlags(flags), lobby, ids);
            this.emitFile({ type: 'asset', fileName: 'flags.json', source: `${JSON.stringify(published, null, 4)}\n` });
        },
    };
}

/** `virtual:docs-model` – the code model of src/ for the docs site (rebuilt when src/ changes in dev). */
function docsModel(): Plugin {
    const id = 'virtual:docs-model';
    const resolvedId = `\0${id}`;
    return {
        name: 'docs-model',
        resolveId: (source) => (source === id ? resolvedId : null),
        load: (loading) => (loading === resolvedId ? `export default ${JSON.stringify(buildDocsModel(ts, process.cwd()))};` : null),
        configureServer(server) {
            server.watcher.on('change', (file) => {
                if (!file.includes(`${resolve('src')}`)) return;
                const module = server.moduleGraph.getModuleById(resolvedId);
                if (module) server.moduleGraph.invalidateModule(module);
            });
        },
    };
}

/** `virtual:docs-guide` – the written guide (docs/*.md) for the docs site. */
function docsGuide(): Plugin {
    const id = 'virtual:docs-guide';
    const resolvedId = `\0${id}`;
    return {
        name: 'docs-guide',
        resolveId: (source) => (source === id ? resolvedId : null),
        load: (loading) => (loading === resolvedId ? `export default ${JSON.stringify(buildDocsGuide(process.cwd()))};` : null),
        configureServer(server) {
            server.watcher.add(resolve('docs'));
            server.watcher.on('change', (file) => {
                if (!file.startsWith(resolve('docs'))) return;
                const module = server.moduleGraph.getModuleById(resolvedId);
                if (module) server.moduleGraph.invalidateModule(module);
            });
        },
    };
}

/**
 * The game registry from the game folders (every `src/game/<folder>/game.json` + `entry.ts`, see scripts/games.mjs):
 * regenerated at start and whenever a game.json is added or changed; `dist/games.json` lists the games
 * for tools outside the app (the AI Team panel).
 */
function gameRegistry(): Plugin {
    return {
        name: 'game-registry',
        buildStart() {
            writeGameRegistry();
        },
        generateBundle() {
            this.emitFile({ type: 'asset', fileName: 'games.json', source: gamesJson() });
        },
        configureServer(server) {
            // In production the lobby build serves these same desktop panoramas.
            server.middlewares.use('/lobby/banners', (req, res, next) => {
                const file = /^[/]([a-z0-9-]+-(?:panorama|wide)[.]webp)$/.exec(req.url ?? '');
                if (!file) return next();
                res.setHeader('Content-Type', 'image/webp');
                createReadStream(resolve('../lobby/banners', file[1])).on('error', next).pipe(res);
            });
            const regenerate = (file: string) => {
                if (file.endsWith('game.json') || file.endsWith('entry.ts')) writeGameRegistry();
            };
            server.watcher.on('add', regenerate);
            server.watcher.on('change', regenerate);
            server.watcher.on('unlink', regenerate);
        },
    };
}

export default defineConfig({
    // Relative base so the build works on GitHub Pages under /Card-games/
    base: './',
    define: {
        __APP_VERSION__: JSON.stringify(version),
        __APP_BUILT_AT__: JSON.stringify(builtAt),
    },
    plugins: [gameRegistry(), loaderIcons(), versionFile(), adsTxt(), flagsFile(), docsModel(), docsGuide()],
    build: {
        target: 'es2022',
        chunkSizeWarningLimit: 1500,
        rollupOptions: {
            // Docs, showcase, game player and standalone forest runner.
            input: {
                index: resolve('index.html'),
                showcase: resolve('showcase.html'),
                play: resolve('play.html'),
                sprint: resolve('sprint.html'),
                carrot: resolve('carrot.html'),
                wolf: resolve('wolf.html'),
                samuraiStage: resolve('samurai-stage.html'),
                glassLab: resolve('glass-lab.html'),
            },
        },
    },
});
