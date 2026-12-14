import { resolve } from 'node:path';
import ts from 'typescript';
import { defineConfig, type Plugin } from 'vite';
import { buildDocsGuide, buildDocsModel } from './scripts/docs-model.mjs';
import { gamesJson, writeGameRegistry } from './scripts/games.mjs';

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
    plugins: [gameRegistry(), versionFile(), docsModel(), docsGuide()],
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
            },
        },
    },
});
