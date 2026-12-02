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
    /** The decks the games use (same ids as `DeckKind` in components): which ranks, which games. */
    decks: AssetDeck[];
}

export interface AssetDeck {
    id: string;
    name: string;
    ranks: string[];
    /** Games played with it, for people. */
    games: string;
}

export interface AssetPackManifest {
    id: string;
    name: string;
    description: string;
    /**
     * The look the pictures belong to (e.g. 'gold'). Games that know the skin build their parts from
     * its pictures (picture buttons, plates, framed portraits); others use the pictures they need.
     */
    skin?: string;
    /** Colors (“#rrggbb”) and fonts that replace the app theme while a game with this pack is open. */
    theme?: Record<string, string>;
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

const FACE_ROLE = /^card(10|[2-9JQKA])([CDHS])$/;
const SUIT_SYMBOL: Record<string, string> = { C: '♣', D: '♦', H: '♥', S: '♠' };
const RANK_ORDER = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const SUIT_ORDER = ['C', 'D', 'H', 'S'];

/** The card of a face role ('card10H' → { rank: '10', suit: 'H' }), or null for other roles. */
export function faceOfRole(role: string): { rank: string; suit: string } | null {
    const match = FACE_ROLE.exec(role);
    return match ? { rank: match[1], suit: match[2] } : null;
}

const PIECE_ROLE = /^piece([WB])([KQRBNPM])$/;
const PIECE_NAMES: Record<string, string> = { K: 'цар', Q: 'дама', R: 'топ', B: 'офицер', N: 'кон', P: 'пешак', M: 'пул (дама)' };

/** What a role is, for people: from index.json, „Карта 10♥“ for card faces, „Фигура: бял цар“ for chess pieces. */
export function describeRole(index: AssetPackIndex, role: string): string {
    const face = faceOfRole(role);
    const piece = PIECE_ROLE.exec(role);
    if (index.roles[role]) return index.roles[role];
    if (face) return `Лице на карта ${face.rank}${SUIT_SYMBOL[face.suit]}`;
    const die = /^die([1-6])$/.exec(role);
    if (die) return `Лице на зар: ${die[1]}`;
    return piece ? `Фигура: ${piece[1] === 'W' ? 'бял' : 'черен'} ${PIECE_NAMES[piece[2]]}` : '';
}

/** The face roles of a deck that the pack has (card7C, card8C…), suit by suit. */
export function deckFaces(pack: AssetPackManifest, deck: AssetDeck): string[] {
    return SUIT_ORDER.flatMap((suit) => deck.ranks.map((rank) => `card${rank}${suit}`)).filter((role) => role in pack.urls);
}

/** Sort order of face roles: by suit (♣ ♦ ♥ ♠), then by rank. */
export function faceOrder(role: string): number {
    const face = faceOfRole(role);
    return face ? SUIT_ORDER.indexOf(face.suit) * 100 + RANK_ORDER.indexOf(face.rank) : 0;
}

/** A pack's theme as theme values: “#rrggbb” → number, fonts as they are. */
export function packTheme(pack: AssetPackManifest): Record<string, string | number> {
    return Object.fromEntries(Object.entries(pack.theme ?? {}).map(([key, value]) => [key, /^#[0-9a-f]{6}$/i.test(value) ? parseInt(value.slice(1), 16) : value]));
}

/** Packs that were renamed: old id → new id (old links keep working). */
export const RENAMED_PACKS: Record<string, string> = { 'belot-gold': 'gold' };

const manifests = new Map<string, Promise<AssetPackManifest>>();

export async function loadPackIndex(base = ASSET_PACKS_URL): Promise<AssetPackIndex> {
    return fetchJson<AssetPackIndex>(`${base}index.json`);
}

export function loadPackManifest(pack: string, base = ASSET_PACKS_URL): Promise<AssetPackManifest> {
    pack = RENAMED_PACKS[pack] ?? pack;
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
