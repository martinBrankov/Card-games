// The backoffice and the lobby of its preview (built by server/platform/build.mjs) under /lobby/ of the gateway;
// the pictures straight from lobby/banners/.
import { readFileSync, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireThat } from '../platform/http.mjs';

const SITE = fileURLToPath(new URL('../platform/.build/lobby/', import.meta.url));
const BANNERS = fileURLToPath(new URL('../../lobby/banners/', import.meta.url));
const TYPES = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
    '.avif': 'image/avif', '.svg': 'image/svg+xml',
};
// Scripts and styles only from the page's own files; Supabase for the admin's sign-in (the settings go through /v1/).
// vercel.json has the same policy for the backoffice on admin.gamuko.com (platform/test/deploy.test.mjs compares them).
export const BACKOFFICE_CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; " +
    "connect-src 'self' https://*.supabase.co; frame-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";

/** A file of the built lobby under /lobby/. The backoffice gets the platform's API in its <meta name="platform">. */
export function serveBackoffice(url, res) {
    let path;
    try {
        path = decodeURIComponent(new URL(url, 'http://local').pathname).slice('/lobby/'.length);
    } catch {
        requireThat(false, 404);
    }
    if (path === '' || path.endsWith('/')) path += 'index.html';
    const [root, rest] = path.startsWith('banners/') ? [BANNERS, path.slice('banners/'.length)] : [SITE, path];
    const file = resolve(root, rest);
    requireThat(file.startsWith(resolve(root) + sep) && statSync(file, { throwIfNoEntry: false })?.isFile(), 404);
    res.setHeader('Content-Type', TYPES[extname(file).toLowerCase()] || 'application/octet-stream');
    if (path === 'backoffice/index.html') {
        res.setHeader('Content-Security-Policy', BACKOFFICE_CSP);
        return res.end(readFileSync(file, 'utf8').replace('<meta name="platform" content="">', '<meta name="platform" content="/v1/">'));
    }
    res.setHeader('Content-Security-Policy', "frame-ancestors 'self'");
    return res.end(readFileSync(file));
}
