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
    // PLATFORM_API: where this site reaches the operator platform (Vercel: '/v1/', proxied to api.gamuko.com); empty =
    // no platform (GitHub Pages). The platform's own server fills the same tag when it serves the page.
    const platform = (process.env.PLATFORM_API ?? '').replace(/[^\w/:.-]/g, '');
    for (const file of ['index.html', 'style.css']) {
        const text = readFileSync(join(src, file), 'utf8').replaceAll('__VERSION__', version)
            + (file === 'style.css' ? '\n' + readFileSync(join(src, '../lobby/src/sponsor.css'), 'utf8') : '');
        writeFileSync(join(out, file), platform ? text.replace('<meta name="platform" content="">', `<meta name="platform" content="${platform}">`) : text);
    }
}
