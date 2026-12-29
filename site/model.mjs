/**
 * The pages of the site for people and search engines: which games have one, their addresses and texts.
 * Pure data (no HTML): used by build.mjs and by the tests.
 *
 * Sources: app/src/game/<folder>/game.json (name, tagline, description, rules), lobby/data/lobby.json (kinds, order),
 * site/data/site.json (kinds, the common pages, `exclude` = kinds without pages) and site/data/games.json
 * (address `slug`, own text `about`, `tip`, `history`; an optional `description` replaces the one of game.json).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SITE = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(SITE, '..');
/** How many other games a page of a game offers. */
const RELATED = 6;
/** The longest description Google shows in full. */
const DESCRIPTION_LENGTH = 158;

const LATIN = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sht', ъ: 'a', ь: 'y', ю: 'yu', я: 'ya' };

const json = (path) => JSON.parse(readFileSync(path, 'utf8'));

/** „Морски шах“ → `morski-shah`: the address of a game that has no `slug` in site/data/games.json yet. */
export function slugOf(name) {
    return [...name.toLowerCase()].map((c) => LATIN[c] ?? c).join('').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/** Whole sentences / words of `text` up to `max` characters. */
export function shorten(text, max = DESCRIPTION_LENGTH) {
    if (text.length <= max) return text;
    const cut = text.slice(0, max - 1);
    return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s,;:–·-]+$/, '')}…`;
}

/** Every game.json of the app by id. */
function readGames(root) {
    const folder = join(root, 'app/src/game');
    const games = new Map();
    for (const name of readdirSync(folder)) {
        const file = join(folder, name, 'game.json');
        if (!existsSync(file)) continue;
        const game = json(file);
        games.set(game.id, game);
    }
    return games;
}

/** { site, kinds: [{ id, name, slug, …texts, games: [page] }], games: [page] } for the kinds that are not excluded. */
export function readSite(root = ROOT) {
    const site = json(join(root, 'site/data/site.json'));
    const texts = json(join(root, 'site/data/games.json'));
    const lobby = json(join(root, 'lobby/data/lobby.json'));
    const catalog = readGames(root);
    const placed = new Set(lobby.categories.flatMap((c) => c.games.map((g) => g.id)));
    const unplaced = [...catalog.values()].filter((g) => !placed.has(g.id)).sort((a, b) => a.order - b.order).map((g) => g.id);

    const kinds = lobby.categories
        .filter((c) => !c.hidden && !site.exclude.includes(c.id))
        .map((c) => ({
            id: c.id,
            name: c.name,
            // a new kind without texts still gets a plain page
            slug: slugOf(c.name),
            h1: c.name,
            title: `${c.name} – безплатни онлайн игри | ${site.brand}`,
            description: `Безплатни онлайн игри на български: ${c.name}. Описание, правила и съвети за всяка игра.`,
            intro: [],
            ...site.kinds[c.id],
            ids: [...c.games.filter((g) => !g.hidden).map((g) => g.id), ...(c.rest ? unplaced : [])].filter((id) => catalog.has(id)),
        }))
        .filter((k) => k.ids.length > 0);

    for (const kind of kinds) kind.games = kind.ids.map((id) => gamePage(catalog.get(id), texts[id], kind, site));
    const games = kinds.flatMap((k) => k.games);
    for (const kind of kinds)
        kind.games.forEach((game, i) => {
            const near = [...kind.games.slice(i + 1), ...kind.games.slice(0, i)];
            const others = games.filter((g) => g.kind !== kind);
            game.related = [...near, ...others].slice(0, RELATED);
        });
    return { site, kinds, games };
}

function gamePage(game, own = {}, kind, site) {
    const description = own.description ?? game.description;
    return {
        id: game.id,
        name: game.name,
        tagline: game.tagline,
        slug: own.slug ?? slugOf(game.name),
        title: `${game.name} онлайн безплатно – правила и съвети | ${site.brand}`,
        description: shorten(`Играй ${game.name} онлайн безплатно, без инсталиране. ${description}`),
        text: description,
        about: own.about ?? '',
        tip: own.tip ?? '',
        history: own.history ?? '',
        rules: game.rules ?? [],
        online: game.online ?? 0,
        kind,
        /** Written for this site, not only the texts of the game. */
        complete: Boolean(own.slug && own.about && own.tip && own.history),
    };
}
