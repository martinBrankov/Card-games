/**
 * The settings sections of the backoffice, for a scope: the global settings (`global`: which games and lobby
 * categories each operator may have – shared/siteRules.ts –, the template lobby's recommended games, the global flags
 * with exceptions per operator) or one operator's (its own lobby: games, categories, recommended; its own flags).
 * An operator's lists leave out what the global settings switch off for it. Each scope has its own draft (this tab's
 * sessionStorage, with undo), saved into the database through our server (`PUT /v1/site/<scope>`,
 * server/settings/site-store.mjs); the lobby and the game pages read an operator's settings live from api.gamuko.com.
 * Where the backoffice has no platform (GitHub Pages) the sections show and edit the built settings but cannot save.
 */
import { GAMES } from '@app/core/game/catalog';
import initial from '../lobby/data/lobby.json';
import { buildLobby, withNewGames, type LobbyCategoryConfig as Category, type LobbyGameConfig as Game, type LobbyConfig } from '../lobby/src/model/lobby';
import { SHAPES } from '../lobby/src/model/shapes';
import initialFlags from '../shared/flags.json';
import { FEATURE_IDS, FEATURES, gameValue, parseFlags, withCategories, type FlagsConfig } from '../shared/flags';
import { emptyRules, parseRules, type Availability, type SiteRules } from '../shared/siteRules';
import { choice, flagLines, renderFlags, store, withEveryFlag, type Named, type Names } from './flags';
import { houseAds } from '../shared/houseAds';
import { renderCampaigns } from './campaigns';
import { renderSkins, skinLine } from './skins';
import { button, el, field, form, modal } from './ui';
import { ApiError, apiRequest, hasApi, signedIn } from './api';

/** The settings sections, with the name used in the menu and in the address (`#Флагове`). */
export const SITE_TITLES = {
    lobby: 'Игри',
    games: 'Глобални игри',
    categories: 'Категории',
    spotlight: 'Препоръчани',
    campaigns: 'Реклами',
    skins: 'Скинове',
    flags: 'Флагове',
} as const;
export type SiteSection = keyof typeof SITE_TITLES;
/** The scope of the global settings (server/settings/site-store.mjs `GLOBAL`). */
export const GLOBAL = 'global';
/** The sections of the global settings and of an operator's. */
export const GLOBAL_SECTIONS: SiteSection[] = ['games', 'categories', 'spotlight', 'flags'];
export const OPERATOR_SECTIONS: SiteSection[] = ['lobby', 'categories', 'spotlight', 'skins', 'campaigns', 'flags'];
/** Menu icons of the site sections (24 × 24 paths). */
export const SITE_ICONS: Record<SiteSection, string> = {
    lobby: 'M3 4h8v7H3z M13 4h8v4h-8z M13 10h8v10h-8z M3 13h8v7H3z',
    games: 'M3 4h8v7H3z M13 4h8v4h-8z M13 10h8v10h-8z M3 13h8v7H3z',
    categories: 'M4 6h16 M4 12h16 M4 18h10',
    spotlight: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
    campaigns: 'M3 9h5l12-5v16L8 15H3z M6 15l2 6h4l-2-5 M8 9v6',
    skins: 'M12 3a9 9 0 1 0 0 18c2 0 1-3 2-4s7 1 7-5a9 9 0 0 0-9-9z M7.5 12h.01 M10 7.5h.01 M15 8h.01',
    flags: 'M5 21V4 M5 4h11l-2 4 2 4H5',
};
export const SITE_HEADINGS: Record<SiteSection, string> = {
    lobby: 'Игри в лобито',
    games: 'Игри',
    categories: 'Категории',
    spotlight: 'Препоръчани',
    campaigns: 'Реклами в лобито',
    skins: 'Скинове на игрите',
    flags: 'Флагове',
};

const STORAGE = 'backoffice.draft';
/** This page has the platform (`<meta name="platform">`): the settings come from the database and are saved there. */
const live = !!document.querySelector<HTMLMetaElement>('meta[name=platform]')?.content;
const byId = new Map<string, string>(GAMES.map(g => [g.id, g.name]));
/** Every game by name, for the flag dialog. */
const GAME_NAMES = GAMES.map(g => ({ id: g.id, name: g.name })).sort((a, b) => a.name.localeCompare(b.name, 'bg'));
/** Categories and games by id, for the flags' descriptions (the draft's category names). */
const names = (): Names => ({ categories: data.categories.map(c => ({ id: c.id, name: c.name })), games: GAME_NAMES });

/** „Google реклами: спрян“ for each flag that has its own value in this game (or its category); `category` alone for a category. */
function flagNotes(game: string | null, category?: string): string[] {
    const categorised = withCategories(flags, data);
    return FEATURE_IDS.flatMap(id => {
        const rule = flags.flags[id];
        const value = game ? gameValue(categorised, rule, game) : category && Object.hasOwn(rule.categories, category) ? rule.categories[category] : undefined;
        return value === undefined ? [] : [FEATURES[id].name + ': ' + (value ? 'включен' : 'спрян')];
    });
}
/** What the global settings switch off for the open operator (GET /v1/site/<operator>): hidden from its lists. */
interface Limits {
    games: string[];
    categories: string[];
    flags: FlagsConfig;
}

const history: string[] = [];
let base = '';
let flagsBase = '';
let rulesBase = '';
let notice = '';
/** The saved versions the draft is based on (the database's; 0 = the files of the build). */
let versions = { lobby: 0, flags: 0, rules: 0 };
/** Whether our server reaches the database; null until asked. */
let connected: boolean | null = null;
/** The server has a database, but it does not answer now; the server goes on trying by itself. */
let waiting = false;
/** With the platform: false until the saved settings are loaded (the draft is not touched before). */
let ready = !live;
let loading: Promise<void> | null = null;
/** The open scope: GLOBAL, an operator's id, or 'site' without the platform. */
let scope = 'site';
let limits: Limits | null = null;
/** The operators, for the exceptions of the global settings (GET /v1/site/global). */
let operators: Named[] = [];

/** Expose automatic catalog entries too, without changing their category on hide. */
function editable(source: LobbyConfig) {
    const data = structuredClone(withNewGames(source, initial));
    data.spotlight ??= { games: [] };
    const rest = data.categories.find(c => c.rest) ?? data.categories.at(-1)!;
    const listed = new Set(data.categories.flatMap(c => c.games.map(g => g.id)));
    for (const { id } of GAMES) if (!listed.has(id)) rest.games.push({ id });
    return data;
}

let data: LobbyConfig;
let flags: FlagsConfig;
let rules: SiteRules = emptyRules();
let clean = '';
let cleanFlags = '';
let cleanRules = '';

/** Everything of one scope, kept while another scope is open. */
interface State {
    base: string; flagsBase: string; rulesBase: string; notice: string; versions: typeof versions; ready: boolean;
    loading: Promise<void> | null; data: LobbyConfig; flags: FlagsConfig; rules: SiteRules; clean: string; cleanFlags: string;
    cleanRules: string; history: string[]; limits: Limits | null;
}
const states = new Map<string, State>();

function stash(): State {
    return { base, flagsBase, rulesBase, notice, versions, ready, loading, data, flags, rules, clean, cleanFlags, cleanRules, history: [...history], limits };
}

function unstash(state: State) {
    ({ base, flagsBase, rulesBase, notice, versions, ready, loading, data, flags, rules, clean, cleanFlags, cleanRules, limits } = state);
    history.splice(0, history.length, ...state.history);
}

/** Opens `next` as the scope the sections edit: its kept state, else the built settings until the saved ones come. */
function enter(next: string) {
    if (next === scope) return;
    states.set(scope, stash());
    scope = next;
    const kept = states.get(next);
    if (kept) return unstash(kept);
    versions = { lobby: 0, flags: 0, rules: 0 };
    ready = !live;
    loading = null;
    limits = null;
    adopt(initial, initialFlags, emptyRules());
}

/** Runs `edit` on the state of `target` (a load that ends while another scope is open). */
function inScope(target: string, edit: () => void) {
    if (target === scope) return edit();
    const back = scope;
    enter(target);
    try {
        edit();
    } finally {
        enter(back);
    }
}

const storage = () => STORAGE + '.' + scope;

/** The flags as the database keeps them (site-store.mjs: parsed, without the categories of the games). */
function storedFlags(value: unknown) {
    const { categoryOf: _, ...rest } = parseFlags(value);
    return rest;
}

/** Starts from the saved settings, with this tab's draft on top where it was made from the same version. */
function adopt(lobby: LobbyConfig, flagsValue: unknown, rulesValue: unknown) {
    base = JSON.stringify(lobby);
    flagsBase = JSON.stringify(storedFlags(flagsValue));
    rulesBase = JSON.stringify(parseRules(rulesValue));
    data = editable(lobby);
    flags = withEveryFlag(parseFlags(flagsValue), scope === GLOBAL);
    rules = parseRules(rulesValue);
    clean = JSON.stringify(data);
    cleanFlags = JSON.stringify(flags);
    cleanRules = JSON.stringify(rules);
    history.length = 0;
    notice = '';
    try {
        const saved = JSON.parse(sessionStorage.getItem(storage()) || 'null');
        // Each part of the draft is kept only while it differs, and applies only to the version it was made from.
        if (saved?.data && saved.base === base) data = saved.data;
        if (saved?.flags && saved.flagsBase === flagsBase) flags = withEveryFlag(parseFlags(saved.flags), scope === GLOBAL);
        if (saved?.rules && saved.rulesBase === rulesBase) rules = parseRules(saved.rules);
        if ((saved?.data && saved.base !== base) || (saved?.flags && saved.flagsBase !== flagsBase) || (saved?.rules && saved.rulesBase !== rulesBase)) {
            notice = 'Има нова версия. Старата чернова не е приложена.';
        }
    } catch { notice = 'Черновата не може да се зареди.'; }
}
adopt(initial, initialFlags, emptyRules());

/** The saved settings of the open scope from the database (through our server), once per page; the draft goes on top. */
function loadSaved(): Promise<void> {
    const target = scope;
    loading ??= (async () => {
        try {
            const saved = await apiRequest('GET', 'site/' + target);
            connected = saved.connected;
            waiting = saved.waiting === true;
            if (target === GLOBAL) operators = saved.operators;
            inScope(target, () => {
                versions = { lobby: saved.lobby.version, flags: saved.flags.version, rules: saved.rules?.version ?? 0 };
                adopt(saved.lobby.value, saved.flags.value, saved.rules?.value);
                limits = saved.limits ? { games: saved.limits.games, categories: saved.limits.categories, flags: parseFlags(saved.limits.flags) } : null;
                ready = true;
            });
        } catch {
            inScope(target, () => {
                loading = null;
                notice = 'Настройките не се заредиха. Отвори раздела отново.';
            });
        }
        if (target === scope) refresh();
    })();
    return loading;
}

/** The whole draft (lobby, flags, limits) as one string: undo steps, the dirty check. */
const snapshot = () => JSON.stringify({ data, flags, rules });
const restore = (text: string) => ({ data, flags, rules } = JSON.parse(text));
const lobbyDirty = () => clean !== JSON.stringify(data);
const flagsDirty = () => cleanFlags !== JSON.stringify(flags);
const rulesDirty = () => scope === GLOBAL && cleanRules !== JSON.stringify(rules);
/** True if `game` / `category` is switched off globally for the open operator. */
const limitedGame = (game: string) => !!limits?.games.includes(game);
const limitedCategory = (category: string) => !!limits?.categories.includes(category);

/** The controls of the open section; null while an operator section is shown. */
let view: {
    section: SiteSection;
    status: HTMLElement;
    undo: HTMLButtonElement;
    reset: HTMLButtonElement;
    publish: HTMLButtonElement;
    list: HTMLElement;
    query: HTMLInputElement;
    category: HTMLSelectElement;
    state: HTMLSelectElement;
} | null = null;

function change(edit: () => void) {
    const before = snapshot();
    edit();
    if (snapshot() !== before) history.push(before);
    if (history.length > 50) history.shift();
    notice = '';
    refresh();
}

/**
 * Opens a settings section in `main` (the shell has chosen it in the menu) for `target`: GLOBAL, an operator's id,
 * or 'site' without the platform.
 */
export function openSite(main: HTMLElement, section: SiteSection, target = scope) {
    enter(target);
    if (live && !ready && hasApi() && signedIn()) void loadSaved();
    const action = (label: string, id: string, run: () => void, css = '') => {
        const node = button(label, run, css);
        node.id = id;
        return node;
    };
    const head = el('div', '', 'between');
    const tools = el('div', '', 'toolbar');
    tools.append(
        action('↶ Назад', 'undo', () => { restore(history.pop()!); notice = ''; refresh(); }),
        action('Изчисти черновата', 'reset', () => {
            if (confirm('Да се отменят ли всички непубликувани промени?')) change(() => { data = JSON.parse(clean); flags = JSON.parse(cleanFlags); rules = JSON.parse(cleanRules); });
        }),
        action('Преглед', 'preview', preview),
        action('Публикувай', 'publish', publishDialog, 'primary'),
    );
    head.append(el('h1', SITE_HEADINGS[section]), tools);
    const status = el('p');
    status.id = 'status';
    status.setAttribute('role', 'status');
    const filters = el('div', '', 'filters card');
    const query = el('input');
    query.type = 'search';
    query.id = 'query';
    query.placeholder = 'Търси име или ID…';
    query.setAttribute('aria-label', 'Търси игра');
    const category = el('select');
    category.id = 'category';
    category.setAttribute('aria-label', 'Категория');
    const state = el('select');
    state.id = 'state';
    state.setAttribute('aria-label', 'Видимост');
    for (const [value, label] of [['', 'Всички статуси'], ['on', 'Видими'], ['off', 'Скрити'], ['star', 'Препоръчани']]) state.add(new Option(label, value));
    filters.append(query, category, state);
    filters.hidden = !['lobby', 'games', 'skins'].includes(section);
    if (section === 'skins') state.remove(); // a skin has no on / off
    if (section === 'games') state.replaceChildren(...[['', 'Всички статуси'], ['on', 'Включени за всички'], ['off', 'Спрени за всички'], ['some', 'С изключения']].map(([v, l]) => new Option(l, v)));
    query.oninput = category.onchange = state.onchange = rows;
    const list = el('section', '', 'card list');
    list.id = 'list';
    main.replaceChildren(head, status, filters, list);
    view = {
        section, status, list, query, category, state,
        undo: tools.querySelector('#undo')!, reset: tools.querySelector('#reset')!, publish: tools.querySelector('#publish')!,
    };
    categories(category, '', true);
    refresh();
}

/** Forgets the controls when an operator section takes `main`. The draft stays. */
export function closeSite() {
    view = null;
}

function toggle(item: Game | Category, name: string) {
    const node = button(item.hidden ? 'Спряна' : 'Включена', () => change(() => {
        if (item.hidden) delete item.hidden;
        else item.hidden = true;
    }), item.hidden ? 'switch' : 'switch on');
    node.setAttribute('aria-label', name);
    node.setAttribute('role', 'switch');
    node.setAttribute('aria-checked', String(!item.hidden));
    return node;
}

function categories(select: HTMLSelectElement, value: string, all = false) {
    select.replaceChildren(...data.categories.filter(c => !limitedCategory(c.id)).map(c => new Option(c.name, c.id)));
    if (all) select.prepend(new Option('Всички категории', ''));
    select.value = value;
}

/** Saves the draft, then redraws the open section. */
function refresh() {
    if (!ready) {
        if (view?.list.isConnected) {
            view.status.textContent = notice || 'Зареждане на настройките…';
            view.undo.disabled = view.reset.disabled = view.publish.disabled = true;
        }
        return;
    }
    const dirty = lobbyDirty() || flagsDirty() || rulesDirty();
    try {
        if (dirty) {
            sessionStorage.setItem(storage(), JSON.stringify({ ...(lobbyDirty() ? { base, data } : {}), ...(flagsDirty() ? { flagsBase, flags } : {}),
                ...(rulesDirty() ? { rulesBase, rules } : {}) }));
        } else sessionStorage.removeItem(storage());
    } catch { notice = 'Промените ще се изгубят при презареждане.'; }
    if (!view?.list.isConnected) return;
    view.undo.disabled = !history.length;
    view.reset.disabled = view.publish.disabled = !dirty;
    const summary = view.section === 'campaigns'
        ? 'Активни сайтове · ' + houseAds(data.houseAds).sites.filter(site => site.enabled).length
        : scope === GLOBAL
        ? Object.keys(rules.games).length + ' игри и ' + Object.keys(rules.categories).length + ' категории с ограничения'
        : buildLobby(GAMES.filter(g => !limitedGame(g.id)), data).flatMap(c => c.games).length + ' от ' + (GAMES.length - (limits?.games.length ?? 0)) + ' игри са видими';
    view.status.textContent = summary + ' · ' + (notice || (dirty ? 'Чернова в този раздел' : 'Без промени'));
    categories(view.category, view.category.value, true);
    rows();
}

function arrows<T>(items: T[], i: number, title: string) {
    return [-1, 1].map(step => {
        const node = button(step < 0 ? '↑' : '↓', () => change(() => {
            items.splice(i + step, 0, ...items.splice(i, 1));
        }));
        node.disabled = i + step < 0 || i + step >= items.length;
        node.setAttribute('aria-label', title + (step < 0 ? ' нагоре' : ' надолу'));
        return node;
    });
}

function rows() {
    if (!view) return;
    const { section, list, query, category, state } = view;
    list.replaceChildren();
    if (section === 'campaigns') return renderCampaigns(list, data.houseAds, next => change(() => { data.houseAds = next; }));
    if (section === 'flags') {
        return renderFlags(list, { flags, change, ...names(), ...(scope === GLOBAL ? { operators } : {}), ...(limits ? { limit: limits.flags } : {}) });
    }
    if (section === 'skins') {
        const text = query.value.trim().toLowerCase();
        return renderSkins(list, {
            flags: withCategories(flags, data),
            save: skins => change(() => {
                if (skins) flags.skins = skins;
                else delete flags.skins;
            }),
            categories: data.categories.filter(c => !limitedCategory(c.id)),
            games: data.categories.filter(c => !limitedCategory(c.id) && (!category.value || c.id === category.value)).flatMap(c => c.games
                .filter(g => byId.has(g.id) && !limitedGame(g.id) && (byId.get(g.id) + ' ' + g.id).toLowerCase().includes(text))
                .map(g => ({ id: g.id, name: byId.get(g.id)!, category: c.name }))),
            filtered: !!text || !!category.value,
        });
    }
    if (scope === GLOBAL && (section === 'games' || section === 'categories')) return renderRules(section);
    const featured = data.spotlight!.games;
    if (section === 'spotlight') {
        const top = el('div', '', 'item head');
        top.append(el('p', data.spotlight!.manual ? 'Само избраните със звезда.' : 'При по-малко от две избрани игри се показват първите четири.'), button('Настройки', settings));
        list.append(top);
    }
    const games = [];
    for (const [i, c] of data.categories.entries()) {
        if (limitedCategory(c.id)) continue; // switched off globally for this operator: not its to show
        if (section === 'categories') {
            const row = el('div', '', 'item');
            const info = button('', () => rename(c), 'info');
            const label = el('span', c.name);
            label.append(el('small', c.games.filter(g => byId.has(g.id) && !g.hidden).length + ' вкл.'));
            for (const note of flagNotes(null, c.id)) label.append(el('em', note));
            info.append(label);
            row.append(info, ...arrows(data.categories, i, c.name), toggle(c, c.name), button('Редакция', () => rename(c), 'edit'));
            list.append(row);
        }
        for (const g of c.games) if (byId.has(g.id) && !limitedGame(g.id)) games.push({ g, c, name: byId.get(g.id)! });
    }
    if (section === 'categories') return;
    if (section === 'spotlight') games.sort((a, b) => featured.indexOf(a.g.id) - featured.indexOf(b.g.id));
    for (const { g, c, name } of games) {
        const index = featured.indexOf(g.id);
        const hidden = c.hidden || g.hidden;
        if (section === 'spotlight' ? index < 0 :
            (category.value && c.id !== category.value) ||
            !(name + ' ' + g.id).toLowerCase().includes(query.value.trim().toLowerCase()) ||
            (state.value === 'star' && index < 0) || (state.value === 'on' && hidden) || (state.value === 'off' && !hidden)) continue;
        const row = el('div', '', 'item');
        row.dataset.game = g.id;
        const info = button('', () => editGame(c, g), 'info');
        const art = __BANNERS__[g.id];
        const src = art?.small?.wide ?? art?.wide ?? art?.square ?? art?.tall;
        if (src) {
            const img = el('img');
            img.alt = '';
            img.loading = 'lazy';
            img.src = '../' + src;
            info.append(img);
        }
        const label = el('span', name);
        label.append(el('small', c.name + (g.badge ? ' · ' + g.badge : '')));
        if (hidden) label.append(el('em', c.hidden ? 'Спряна категория' : 'Скрита игра'));
        for (const note of flagNotes(g.id)) label.append(el('em', note));
        info.append(label);
        const star = button(index < 0 ? '☆' : '★', () => change(() => {
            data.spotlight!.manual = true;
            if (index < 0) featured.unshift(g.id);
            else featured.splice(index, 1);
        }), index < 0 ? 'star' : 'star selected');
        star.setAttribute('aria-label', 'Препоръчана · ' + name);
        star.setAttribute('aria-pressed', String(index >= 0));
        row.append(info, star);
        if (section === 'spotlight') row.append(...arrows(featured, index, name));
        else row.append(toggle(g, name), button('Редакция', () => editGame(c, g), 'edit'));
        list.append(row);
    }
    if (list.childElementCount === (section === 'spotlight' ? 1 : 0))
        list.append(el('p', section === 'spotlight' ? 'Добави игра със звездата в „Игри“.' : 'Няма намерени игри.', 'item'));
}

/** A global rule in words: „Спряна за всички · Включена за: Gamuko“; '' = on for every operator. */
function ruleText(rule: Availability | undefined): string {
    if (!rule) return '';
    const name = (id: string) => operators.find(o => o.id === id)?.name ?? id;
    const parts = rule.all ? [] : ['Спряна за всички'];
    for (const on of [false, true]) {
        const ids = Object.keys(rule.operators).filter(id => rule.operators[id] === on);
        if (ids.length) parts.push((on ? 'Включена за: ' : 'Спряна за: ') + ids.map(name).join(', '));
    }
    return parts.join(' · ');
}

/** Sets a global rule; one that changes nothing (on for all, no exception) is removed. */
function setRule(kind: keyof SiteRules, id: string, rule: Availability) {
    if (rule.all && !Object.keys(rule.operators).length) delete rules[kind][id];
    else rules[kind][id] = rule;
}

/** A select „Както за всички“ / Включена / Спряна for one operator's exception. */
function exception(name: string, value: boolean | undefined) {
    const select = el('select');
    select.name = name;
    for (const [v, label] of [['', 'Както за всички'], ['on', 'Включена'], ['off', 'Спряна']]) select.add(new Option(label, v));
    select.value = value === undefined ? '' : value ? 'on' : 'off';
    return select;
}

/** The dialog of one global rule: its value for all operators and an exception per operator. */
function ruleDialog(kind: keyof SiteRules, id: string, title: string) {
    const rule = rules[kind][id] ?? { all: true, operators: {} };
    const all = el('select');
    all.add(new Option('Включена', 'on'));
    all.add(new Option('Спряна', 'off'));
    all.value = rule.all ? 'on' : 'off';
    const selects = operators.map(o => ({ id: o.id, select: exception(o.id, Object.hasOwn(rule.operators, o.id) ? rule.operators[o.id] : undefined), name: o.name }));
    form(title, [
        el('p', (kind === 'games' ? 'Играта' : 'Категорията с всичките ѝ игри') + ' за всички оператори, с изключения. Каквото е спряно за оператор, не се вижда в неговите настройки и в неговото лоби.'),
        field('За всички оператори', all),
        ...(selects.length ? selects.map(({ select, name }) => field(name, select)) : [el('p', 'Още няма оператори.')]),
    ], () => change(() => {
        const values: Record<string, boolean> = {};
        for (const { id: op, select } of selects) if (select.value) values[op] = select.value === 'on';
        setRule(kind, id, { all: all.value === 'on', operators: values });
    }));
}

/** The global settings of the games or the categories: a switch for all operators and the exceptions per operator. */
function renderRules(section: 'games' | 'categories') {
    if (!view) return;
    const { list, query, category, state } = view;
    const kind: keyof SiteRules = section;
    const items = section === 'categories'
        ? data.categories.map(c => ({ id: c.id, name: c.name, sub: c.games.filter(g => byId.has(g.id)).length + ' игри', category: c.id }))
        : data.categories.flatMap(c => c.games.filter(g => byId.has(g.id)).map(g => ({ id: g.id, name: byId.get(g.id)!, sub: c.name, category: c.id })));
    for (const item of items) {
        const rule = rules[kind][item.id];
        if (section === 'games') {
            const text = query.value.trim().toLowerCase();
            const some = !!rule && Object.keys(rule.operators).length > 0;
            if ((category.value && item.category !== category.value) || !(item.name + ' ' + item.id).toLowerCase().includes(text) ||
                (state.value === 'on' && rule && !rule.all) || (state.value === 'off' && (!rule || rule.all)) || (state.value === 'some' && !some)) continue;
        }
        const row = el('div', '', 'item');
        row.dataset[section === 'games' ? 'game' : 'category'] = item.id;
        const info = button('', () => ruleDialog(kind, item.id, item.name), 'info');
        const label = el('span', item.name);
        label.append(el('small', item.sub));
        const words = ruleText(rule);
        if (words) label.append(el('em', words));
        info.append(label);
        const on = !rule || rule.all;
        const all = button(on ? 'Включена' : 'Спряна', () => change(() => {
            const next = rules[kind][item.id] ?? { all: true, operators: {} };
            setRule(kind, item.id, { ...next, all: !next.all });
        }), on ? 'switch on' : 'switch');
        all.setAttribute('role', 'switch');
        all.setAttribute('aria-checked', String(on));
        all.setAttribute('aria-label', item.name + ' за всички оператори');
        row.append(info, all, button('Оператори', () => ruleDialog(kind, item.id, item.name), 'edit'));
        list.append(row);
    }
    if (!list.childElementCount) list.append(el('p', 'Няма намерени игри.', 'item'));
}

function rename(c: Category) {
    const input = el('input');
    input.value = c.name;
    input.required = true;
    input.pattern = '.*\\S.*';
    input.maxLength = 32;
    form(c.name, [field('Име на категорията', input)], () => change(() => { c.name = input.value.trim(); }));
}

function editGame(c: Category, g: Game) {
    const target = el('select');
    categories(target, c.id);
    const position = el('input');
    position.type = 'number';
    position.min = '1';
    position.required = true;
    const destination = () => data.categories.find(k => k.id === target.value)!;
    target.onchange = () => {
        position.max = String(destination().games.length + Number(destination() !== c));
        position.value = position.max;
    };
    position.max = String(c.games.length);
    position.value = String(c.games.indexOf(g) + 1);
    const badge = el('input');
    badge.maxLength = 18;
    badge.value = g.badge ?? '';
    badge.placeholder = 'Хит, Ново…';
    const shape = el('select');
    shape.add(new Option('По подразбиране', ''));
    for (const [key, s] of Object.entries(SHAPES)) shape.add(new Option(s.w + ' × ' + s.h, key));
    if (g.shape && !(g.shape in SHAPES)) shape.add(new Option(g.shape, g.shape));
    shape.value = g.shape ?? '';
    // Each flag in this game: its own value, else the category's / the one for all (shared/flags.json).
    const switches = FEATURE_IDS.map(id => {
        const rule = flags.flags[id];
        return { id, select: choice(id, Object.hasOwn(rule.games, g.id) ? rule.games[g.id] : undefined, 'Както за категорията и всички') };
    });
    form(byId.get(g.id)!, [el('p', g.id), field('Категория', target), field('Позиция в категорията', position),
        field('Размер на банера', shape), field('Етикет', badge),
        ...switches.map(({ id, select }) => field(FEATURES[id].name + ' (флаг)', select))], () => change(() => {
        for (const { id, select } of switches) store(flags.flags[id].games, g.id, select);
        c.games.splice(c.games.indexOf(g), 1);
        destination().games.splice(position.valueAsNumber - 1, 0, g);
        if (badge.value.trim()) g.badge = badge.value.trim();
        else delete g.badge;
        if (shape.value) g.shape = shape.value;
        else delete g.shape;
    }));
}

function settings() {
    const spot = data.spotlight!;
    const interval = el('input');
    interval.type = 'number';
    interval.min = '2';
    interval.max = '60';
    interval.step = '0.1';
    interval.required = true;
    interval.value = String((spot.intervalMs ?? 5500) / 1000);
    const mode = el('select');
    mode.add(new Option('Автоматично допълване', 'auto'));
    mode.add(new Option('Само избраните', 'manual'));
    mode.value = spot.manual ? 'manual' : 'auto';
    form('Препоръчани', [field('Смяна след (секунди)', interval), field('Режим', mode),
        el('p', 'Промяната на звезда включва „Само избраните“. При празен избор банерът се скрива.')],
        () => change(() => {
            spot.intervalMs = Math.round(interval.valueAsNumber * 1000);
            spot.manual = mode.value === 'manual';
        }));
}

/** The draft in the real lobby, in a frame (the lobby reads it from sessionStorage by the id in its address). */
function preview() {
    const id = crypto.randomUUID();
    const key = 'lobby.preview.' + id;
    try { sessionStorage.setItem(key, JSON.stringify(data)); }
    catch { alert('Прегледът изисква достъп до хранилището на браузъра.'); return; }
    const frame = el('iframe');
    frame.title = 'Преглед на лобито';
    frame.src = '../?preview=' + id + '#all';
    const bar = el('div', '', 'between');
    bar.append('Преглед на черновата', button('Затвори', () => modal.close()));
    modal.className = 'view';
    modal.replaceChildren(bar, frame);
    modal.addEventListener('close', () => {
        modal.className = '';
        modal.replaceChildren();
        sessionStorage.removeItem(key);
    }, { once: true });
    modal.showModal();
}

/** Saves the changed parts into the database through our server; each only if nobody saved a newer version meanwhile. */
async function save() {
    if (!connected && waiting) {
        ({ connected, waiting } = await apiRequest('GET', 'site/' + scope).catch(() => ({ connected, waiting })));
        if (!connected && waiting) {
            notice = 'Базата не отговаря в момента. Сървърът опитва сам всяка минута. Черновата е запазена, опитай по-късно.';
            refresh();
            view?.status.scrollIntoView({ block: 'center' });
            return;
        }
    }
    if (!connected) {
        // After the publish dialog's own `close` event, which would clear the new password field.
        setTimeout(databaseDialog);
        return;
    }
    modal.replaceChildren(el('p', 'Запис…'));
    modal.oncancel = e => e.preventDefault();
    modal.showModal();
    try {
        const path = 'site/' + scope;
        if (lobbyDirty()) {
            const value: LobbyConfig = JSON.parse(JSON.stringify(data));
            versions.lobby = (await apiRequest('PUT', path, { name: 'lobby', value, version: versions.lobby })).version;
            base = clean = JSON.stringify(value);
        }
        if (flagsDirty()) {
            const value = storedFlags(flags);
            versions.flags = (await apiRequest('PUT', path, { name: 'flags', value, version: versions.flags })).version;
            flagsBase = JSON.stringify(value);
            cleanFlags = JSON.stringify(flags);
        }
        if (rulesDirty()) {
            const value = parseRules(rules);
            versions.rules = (await apiRequest('PUT', path, { name: 'rules', value, version: versions.rules })).version;
            rulesBase = JSON.stringify(value);
            cleanRules = JSON.stringify(rules);
        }
        history.length = 0;
        notice = scope === GLOBAL ? 'Записано. Важи за операторите до минута.' : 'Записано. Лобито и игрите го виждат до минута.';
    } catch (error) {
        const status = error instanceof ApiError ? error.status : 0;
        if (status === 503) connected = false, waiting = true;
        notice = status === 409 ? 'Някой е записал по-нова версия. Няма презапис. Отвори бекофиса в нов раздел и сравни.' :
            status === 503 ? 'Сървърът няма връзка с базата.' : 'Неуспешен запис. Опитай пак.';
    } finally {
        modal.oncancel = null;
        modal.close();
        refresh();
        view?.status.scrollIntoView({ block: 'center' });
    }
}

/** The database's password, once: our server keeps it and connects (POST /v1/database), then the save goes on. */
function databaseDialog() {
    const password = el('input');
    password.type = 'password';
    password.autocomplete = 'off';
    password.required = true;
    form('Връзка с базата', [
        el('p', 'Настройките се пазят в базата на Supabase (проект gamuko). Сървърът ни още няма паролата ѝ.'),
        el('p', 'В Supabase: Project Settings → Database → Reset database password → Generate a password → копирай я тук. Паролата остава само на нашия сървър.'),
        field('Парола на базата', password),
    ], () => {
        const value = password.value;
        password.value = '';
        queueMicrotask(async () => {
            try {
                await apiRequest('POST', 'database', { password: value });
                connected = true;
                const draft = snapshot();
                loading = null;
                ready = false;
                await loadSaved();
                if (!lobbyDirty() && !flagsDirty() && !rulesDirty()) restore(draft);
                notice = 'Базата е свързана. Натисни „Публикувай“.';
                refresh();
            } catch (error) {
                notice = error instanceof ApiError && error.status === 403 ? 'Грешна парола на базата.' : 'Сървърът не стигна до базата. Опитай пак.';
                refresh();
            }
        });
    }, 'Свържи');
    modal.addEventListener('close', () => { password.value = ''; }, { once: true });
}

function publishDialog() {
    if (!live) {
        form('Публикуване', [el('p', 'Настройките се записват от бекофиса на admin.gamuko.com: там е връзката с нашия сървър и базата.')],
            () => undefined, 'Добре');
        return;
    }
    const count = buildLobby(GAMES, data).flatMap(c => c.games).length;
    const summary = [];
    if (lobbyDirty() && data.houseAds) summary.push(el('p', 'Google ' + data.houseAds.googlePercent + '% · Собствени ' + (100 - data.houseAds.googlePercent) + '% · Активни сайтове ' + data.houseAds.sites.filter(site => site.enabled).length));
    if (lobbyDirty()) summary.push(el('p', count ? 'В лобито ще се виждат ' + count + ' игри.' : 'Внимание! Лобито ще остане без игри.'));
    if (flagsDirty()) summary.push(...flagLines(flags, { ...names(), operators }).map(line => el('p', line)),
        ...(scope === GLOBAL ? [] : [el('p', skinLine(flags, data.categories, GAME_NAMES))]));
    if (rulesDirty()) summary.push(el('p', 'Ограничения: ' + Object.keys(rules.games).length + ' игри, ' + Object.keys(rules.categories).length + ' категории.'));
    form('Публикуване', [
        ...summary,
        el('p', 'Записът е в базата през нашия сървър. Лобито и игрите го виждат до минута, без нов билд.'),
    ], () => queueMicrotask(save), 'Публикувай');
}
