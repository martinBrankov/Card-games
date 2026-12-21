import { existsSync } from 'node:fs';

/**
 * A file of the repository by its path from the root (e.g. `shared/supabase.json`), found by walking up from here: the
 * same call works from this folder and from a bundle in `.build/` (esbuild keeps `import.meta.url` of the bundle).
 */
export function repoFile(path) {
    let dir = new URL('.', import.meta.url);
    for (let i = 0; i < 6; i++) {
        const url = new URL(path, dir);
        if (existsSync(url)) return url;
        dir = new URL('..', dir);
    }
    throw Error('Missing ' + path);
}
