/**
 * Section „Скинове“ of the backoffice: the skin of all games, of a lobby category and of a single game (shared/flags.ts
 * `SkinRule`; a game's own wins over its category's). Kept in the operator's flags, so it is drafted, published and
 * read live by the game pages together with them.
 */
import { DEFAULT_SKIN, isSkin, parseSkins, SKINS, skinFor, type FlagsConfig, type Skin, type SkinRule } from '../shared/flags';
import type { Named } from './flags';
import { el } from './ui';

export interface SkinsTab {
    /** The draft, with `categoryOf` of the draft lobby. */
    flags: FlagsConfig;
    /** Stores the new skins in the draft (undefined = the default everywhere). */
    save(skins: SkinRule | undefined): void;
    categories: Named[];
    /** The games to list, with the name of their category. */
    games: (Named & { category: string })[];
    /** Games are being searched: only they are shown. */
    filtered: boolean;
}

/** „Скинове · За всички: Изумруд · Карти: Стъкло“ for the publish dialog. */
export function skinLine(flags: FlagsConfig, categories: Named[], games: Named[]): string {
    const { skins } = flags;
    const own = (values: Record<string, Skin> = {}, list: Named[]) =>
        Object.entries(values).map(([id, skin]) => (list.find(x => x.id === id)?.name ?? id) + ': ' + SKINS[skin]);
    return ['Скинове', 'За всички: ' + SKINS[skins?.all ?? DEFAULT_SKIN], ...own(skins?.categories, categories), ...own(skins?.games, games)].join(' · ') + '.';
}

function picker(label: string, value: Skin | undefined, inherit: string | null, set: (skin: Skin | undefined) => void) {
    const select = el('select');
    select.setAttribute('aria-label', 'Скин · ' + label);
    if (inherit) select.add(new Option(inherit, ''));
    for (const [id, name] of Object.entries(SKINS)) select.add(new Option(name, id));
    select.value = value ?? '';
    select.onchange = () => set(isSkin(select.value) ? select.value : undefined);
    return select;
}

export function renderSkins(list: HTMLElement, tab: SkinsTab) {
    const rule: SkinRule = structuredClone(tab.flags.skins ?? { all: DEFAULT_SKIN, categories: {}, games: {} });
    const save = () => tab.save(parseSkins(rule));
    const row = (name: string, small: string, select: HTMLSelectElement) => {
        const node = el('div', '', 'item skin');
        const label = el('span', name);
        if (small) label.append(el('small', small));
        node.append(label, select);
        list.append(node);
        return node;
    };
    const head = (text: string) => {
        const node = el('div', '', 'item head');
        node.append(el('h2', text));
        list.append(node);
    };
    const own = (values: Record<string, Skin>, id: string) => (skin: Skin | undefined) => {
        if (skin) values[id] = skin;
        else delete values[id];
        save();
    };
    if (!tab.filtered) {
        row('Всички игри', 'Ако категорията и играта нямат свой скин', picker('Всички игри', rule.all, null, skin => { rule.all = skin!; save(); })).dataset.skin = 'all';
        const lab = el('a', 'Настройки на „Стъкло“ ↗');
        lab.href = 'https://gamuko.com/glass-lab.html';
        lab.target = '_blank';
        lab.rel = 'noopener noreferrer';
        const note = el('p', '', 'item');
        note.append(lab);
        list.append(note);
        head('По категории');
        for (const c of tab.categories) row(c.name, '', picker(c.name, rule.categories[c.id], 'Както за всички', own(rule.categories, c.id))).dataset.category = c.id;
        head('По игри');
    }
    for (const g of tab.games) {
        row(g.name, g.category + ' · ' + SKINS[skinFor(tab.flags, g.id)],
            picker(g.name, rule.games[g.id], 'Както за категорията', own(rule.games, g.id))).dataset.game = g.id;
    }
    if (!tab.games.length) list.append(el('p', 'Няма намерени игри.', 'item'));
}
