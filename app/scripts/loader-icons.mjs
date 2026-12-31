import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readGames } from './games.mjs';

// Keep the initial paint independent of Pixi and the login check. The deployed
// lobby uses the same URLs, so its cached banners can also serve as icons.
/** `only`: the game of a single-game build, or the list of games of the mobile app; none = every game. */
export function loaderIcons(only) {
    const singleGame = Array.isArray(only) ? undefined : only;
    const icons = new Map();
    const backgrounds = {};
    const files = new Map();
    const games = only ? [only].flat() : readGames();
    for (const { id } of games) {
        // Use the full lobby image beside the stage, also in builds distributed without the lobby.
        for (const shape of ['panorama', 'wide', 'square']) {
            const url = '/lobby/banners/' + id + '-' + shape + '.webp';
            const path = fileURLToPath(new URL('../..' + url, import.meta.url));
            if (!existsSync(path)) continue;
            backgrounds[id] = url;
            files.set(url, path);
            break;
        }
        if (!backgrounds[id]) throw new Error('Missing desktop artwork for ' + id);
        // The menu's picture (core/belotEmerald/adventure.ts): the same cached panorama in dev, Pages and single-game builds.
        const panorama = '/lobby/banners/small/' + id + '-panorama.webp';
        const picture = fileURLToPath(new URL('../..' + panorama, import.meta.url));
        if (existsSync(picture)) files.set(panorama, picture);
        for (const suffix of ['small/' + id + '-square', id + '-square', id + '-wide']) {
            const url = 'lobby/banners/' + suffix + '.webp';
            const path = fileURLToPath(new URL('../../' + url, import.meta.url));
            if (!existsSync(path)) continue;
            icons.set(id, url);
            files.set('/' + url, path);
            break;
        }
    }

    return {
        name: 'loader-icons',
        config() {
            return { define: { __PLAY_BACKGROUNDS__: JSON.stringify(backgrounds) } };
        },
        transformIndexHtml(html) {
            if (!html.includes('data-loading-icon')) return;
            const fixed = singleGame?.id ?? html.match(/data-game="([a-z0-9-]+)"/)?.[1];
            if (fixed && icons.has(fixed)) {
                return html.replace('data-loading-icon', 'data-loading-icon style="background-image:url(./' + icons.get(fixed) + ')"');
            }
            const paths = JSON.stringify(Object.fromEntries(icons));
            const fallback = JSON.stringify(games[0].id);
            return html.replace('<span data-loading-icon></span>', `<span data-loading-icon></span>
            <script>
                (() => {
                    const icon = document.currentScript.previousElementSibling;
                    const params = new URLSearchParams(location.search);
                    const id = params.get('game');
                    const paths = ${paths};
                    const path = Object.prototype.hasOwnProperty.call(paths, id) ? paths[id] : paths[${fallback}];
                    if (!path) return;
                    const url = new URL(path, document.baseURI);
                    if (params.has('v')) url.searchParams.set('v', params.get('v'));
                    // Before the scripts and everything the game needs: the loader is what the player sees first.
                    const first = new Image();
                    first.fetchPriority = 'high';
                    first.src = url.href;
                    icon.style.backgroundImage = 'url("' + url.href + '")';
                })();
            </script>`);
        },
        configureServer(server) {
            server.middlewares.use((req, res, next) => {
                const file = files.get(req.url?.split('?')[0]);
                if (!file) return next();
                res.setHeader('Content-Type', 'image/webp');
                res.end(readFileSync(file));
            });
        },
        generateBundle() {
            for (const [url, file] of files) {
                this.emitFile({ type: 'asset', fileName: url.slice(1), source: readFileSync(file) });
            }
        },
    };
}
