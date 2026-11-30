/** Hash routes of the docs site: #/, #/packages/…, #/games, #/assets[/<pack>], #/guide[/<page>]. */

export type Route =
    | { page: 'overview' }
    | { page: 'packages'; pkg?: string; item?: string; symbol?: string; file?: string }
    | { page: 'games' }
    | { page: 'assets'; pack?: string }
    | { page: 'guide'; doc?: string };

export function parseRoute(hash: string): Route {
    const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
    const [page, pkg, item, third, fourth] = parts;
    if (page === 'packages') {
        if (third === 'file') return { page, pkg, item, file: fourth };
        return { page, pkg, item, symbol: third };
    }
    if (page === 'assets') return { page, pack: pkg };
    if (page === 'games') return { page };
    if (page === 'guide') return { page, doc: pkg };
    return { page: 'overview' };
}
