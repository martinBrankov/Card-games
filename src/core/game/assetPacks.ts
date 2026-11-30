/**
 * Asset packs are stored apart from the code: `public/asset-packs/`
 *   index.json            – the list of packs and what each role means
 *   <pack>/pack.json      – name, description, role → file, extra files
 *   <pack>/<files>        – the pictures (extras: kept with the pack, not used by a game yet)
 * Any game can load any pack that has the roles it needs.
 */

export const ASSET_PACKS_URL = 'asset-packs/';

export interface AssetPackIndex {
    /** Role → what it is (“Фон на масата”…). */
    roles: Record<string, string>;
    packs: string[];
}

export interface AssetPackManifest {
    id: string;
    name: string;
    description: string;
    /** Role → file name inside the pack folder. */
    assets: Record<string, string>;
    /** Role → URL relative to the page (filled in when loaded). */
    urls: Record<string, string>;
    /** Other files of the pack (originals, sheets…), not used by a role. */
    extras: Record<string, AssetPackExtra>;
}

export interface AssetPackExtra {
    file: string;
    note?: string;
    /** URL relative to the page (filled in when loaded). */
    url: string;
}

const manifests = new Map<string, Promise<AssetPackManifest>>();

export async function loadPackIndex(base = ASSET_PACKS_URL): Promise<AssetPackIndex> {
    return fetchJson<AssetPackIndex>(`${base}index.json`);
}

export function loadPackManifest(pack: string, base = ASSET_PACKS_URL): Promise<AssetPackManifest> {
    const key = `${base}${pack}`;
    if (!manifests.has(key)) {
        const loading = readManifest(pack, base).catch((error: unknown) => {
            manifests.delete(key); // try again next time
            throw error;
        });
        manifests.set(key, loading);
    }
    return manifests.get(key)!;
}

async function readManifest(pack: string, base: string): Promise<AssetPackManifest> {
    const folder = `${base}${pack}/`;
    const raw = await fetchJson<Omit<AssetPackManifest, 'urls' | 'extras'> & { extras?: Record<string, Omit<AssetPackExtra, 'url'>> }>(`${folder}pack.json`);
    const urls = Object.fromEntries(Object.entries(raw.assets).map(([role, file]) => [role, folder + file]));
    const extras = Object.fromEntries(Object.entries(raw.extras ?? {}).map(([name, extra]) => [name, { ...extra, url: folder + extra.file }]));
    return { ...raw, urls, extras };
}

async function fetchJson<T>(url: string): Promise<T> {
    const response = await fetch(url, { cache: 'no-cache' });
    if (!response.ok) throw new Error(`Не може да се зареди ${url} (${response.status})`);
    return (await response.json()) as T;
}
