import { defineConfig, type Plugin } from 'vite';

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

export default defineConfig({
    // Relative base so the build works on GitHub Pages under /Card-games/
    base: './',
    define: {
        __APP_VERSION__: JSON.stringify(version),
        __APP_BUILT_AT__: JSON.stringify(builtAt),
    },
    plugins: [versionFile()],
    build: {
        target: 'es2022',
        chunkSizeWarningLimit: 1500,
    },
});
