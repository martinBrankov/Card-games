import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Ship the editor with the catalog and artwork of this lobby build. */
export async function buildBackoffice(esbuild, lobby, banners, version) {
    const src = fileURLToPath(new URL('.', import.meta.url));
    const out = join(lobby, 'backoffice');
    mkdirSync(out, { recursive: true });
    await esbuild.build({
        entryPoints: [join(src, 'main.ts')], outfile: join(out, 'main.js'),
        alias: { '@app': join(src, '../app/src') },
        define: { __BANNERS__: JSON.stringify(banners) },
        bundle: true, format: 'esm', target: 'es2022', minify: !!process.env.GITHUB_SHA,
    });
    for (const file of ['index.html', 'style.css']) {
        writeFileSync(join(out, file), readFileSync(join(src, file), 'utf8').replaceAll('__VERSION__', version));
    }
}
