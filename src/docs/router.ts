/** Hash routes of the docs site: #/, #/packages/…, #/games, #/assets. */

export type Route =
    | { page: 'overview' }
    | { page: 'packages'; pkg?: string; item?: string; symbol?: string; file?: string }
    | { page: 'games' }
    | { page: 'assets' };

export function parseRoute(hash: string): Route {
    const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
    const [page, pkg, item, third, fourth] = parts;
    if (page === 'packages') {
        if (third === 'file') return { page, pkg, item, file: fourth };
        return { page, pkg, item, symbol: third };
    }
    if (page === 'games' || page === 'assets') return { page };
    return { page: 'overview' };
}
