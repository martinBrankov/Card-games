/**
 * The site sections of the backoffice: the lobby (games, categories, recommended) and the feature flags.
 * They edit a draft of the site's settings (kept in this tab's sessionStorage, with undo) and save it into the
 * database through our server (`PUT /v1/site`, server/platform/site-store.mjs); the lobby and the game pages read it
 * live from api.gamuko.com, without a new build. Where the backoffice has no platform (GitHub Pages) the sections
 * show and edit the built settings (`lobby/data/lobby.json`, `shared/flags.json`) but cannot save.
 */
import { GAMES } from '@app/core/game/catalog';
import initial from '../lobby/data/lobby.json';
import { buildLobby, type LobbyCategoryConfig as Category, type LobbyGameConfig as Game, type LobbyConfig } from '../lobby/src/model/lobby';
import { SHAPES } from '../lobby/src/model/shapes';
import initialFlags from '../shared/flags.json';
import { FEATURE_IDS, FEATURES, gameValue, parseFlags, withCategories, type FlagsConfig } from '../shared/flags';
import { choice, flagLines, renderFlags, store, withEveryFlag, type Names } from './flags';
import { button, el, field, form, modal } from './ui';
import { ApiError, apiRequest, hasApi, signedIn } from './api';

/** The site sections, with the name used in the menu and in the address (`#Флагове`). */
export const SITE_TITLES = {
    lobby: 'Игри',
    categories: 'Категории',
    spotlight: 'Препоръчани',
    flags: 'Флагове',
} as const;
export type SiteSection = keyof typeof SITE_TITLES;
/** Menu icons of the site sections (24 × 24 paths). */
export const SITE_ICONS: Record<SiteSection, string> = {
    lobby: 'M3 4h8v7H3z M13 4h8v4h-8z M13 10h8v10h-8z M3 13h8v7H3z',
    categories: 'M4 6h16 M4 12h16 M4 18h10',
    spotlight: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
    flags: 'M5 21V4 M5 4h11l-2 4 2 4H5',
};
export const SITE_HEADINGS: Record<SiteSection, string> = {
    lobby: 'Игри в лобито',
    categories: 'Категории',
    spotlight: 'Препоръчани',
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
const history: string[] = [];
let base = '';
let flagsBase = '';
let notice = '';
/** The saved versions the draft is based on (the database's; 0 = the files of the build). */
const versions = { lobby: 0, flags: 0 };
/** Whether our server reaches the database; null until asked. */
let connected: boolean | null = null;
/** With the platform: false until the saved settings are loaded (the draft is not touched before). */
let ready = !live;
let loading: Promise<void> | null = null;

/** Expose automatic catalog entries too, without changing their category on hide. */
function editable(source: LobbyConfig) {
    const data = structuredClone(source);
    data.spotlight ??= { games: [] };
    const rest = data.categories.find(c => c.rest) ?? data.categories.at(-1)!;
    const listed = new Set(data.categories.flatMap(c => c.games.map(g => g.id)));
    for (const { id } of GAMES) if (!listed.has(id)) rest.games.push({ id });
    return data;
}

let data: LobbyConfig;
let flags: FlagsConfig;
let clean = '';
let cleanFlags = '';

/** The flags as the database keeps them (site-store.mjs: parsed, without the categories of the games). */
function storedFlags(value: unknown) {
    const { categoryOf: _, ...rest } = parseFlags(value);
    return rest;
}

/** Starts from the saved settings, with this tab's draft on top where it was made from the same version. */
function adopt(lobby: LobbyConfig, flagsValue: unknown) {
    base = JSON.stringify(lobby);
    flagsBase = JSON.stringify(storedFlags(flagsValue));
    data = editable(lobby);
    flags = withEveryFlag(parseFlags(flagsValue));
    clean = JSON.stringify(data);
    cleanFlags = JSON.stringify(flags);
    history.length = 0;
    notice = '';
    try {
        const saved = JSON.parse(sessionStorage.getItem(STORAGE) || 'null');
        // Each part of the draft (lobby, flags) is kept only while it differs, and applies only to the version it was made from.
        if (saved?.data && saved.base === base) data = saved.data;
        if (saved?.flags && saved.flagsBase === flagsBase) flags = withEveryFlag(parseFlags(saved.flags));
        if ((saved?.data && saved.base !== base) || (saved?.flags && saved.flagsBase !== flagsBase)) notice = 'Има нова версия. Старата чернова не е приложена.';
    } catch { notice = 'Черновата не може да се зареди.'; }
}
adopt(initial, initialFlags);

/** The saved settings from the database (through our server), once per page; the draft is applied on top. */
function loadSaved(): Promise<void> {
    loading ??= (async () => {
        try {
            const saved = await apiRequest('GET', 'site');
            versions.lobby = saved.lobby.version;
            versions.flags = saved.flags.version;
            connected = saved.connected;
            adopt(saved.lobby.value, saved.flags.value);
            ready = true;
        } catch {
            loading = null;
            notice = 'Настройките не се заредиха. Отвори раздела отново.';
        }
        refresh();
    })();
    return loading;
}

/** The whole draft (lobby and flags) as one string: undo steps, the dirty check. */
const snapshot = () => JSON.stringify({ data, flags });
const restore = (text: string) => ({ data, flags } = JSON.parse(text));
const lobbyDirty = () => clean !== JSON.stringify(data);
const flagsDirty = () => cleanFlags !== JSON.stringify(flags);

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

/** Opens a site section in `main` (the shell has chosen it in the menu). */
export function openSite(main: HTMLElement, section: SiteSection) {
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
            if (confirm('Да се отменят ли всички непубликувани промени?')) change(() => { data = JSON.parse(clean); flags = JSON.parse(cleanFlags); });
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
    filters.hidden = section !== 'lobby';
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
    select.replaceChildren(...data.categories.map(c => new Option(c.name, c.id)));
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
    const dirty = lobbyDirty() || flagsDirty();
    try {
        if (dirty) sessionStorage.setItem(STORAGE, JSON.stringify({ ...(lobbyDirty() ? { base, data } : {}), ...(flagsDirty() ? { flagsBase, flags } : {}) }));
        else sessionStorage.removeItem(STORAGE);
    } catch { notice = 'Промените ще се изгубят при презареждане.'; }
    if (!view?.list.isConnected) return;
    view.undo.disabled = !history.length;
    view.reset.disabled = view.publish.disabled = !dirty;
    const visible = buildLobby(GAMES, data).flatMap(c => c.games).length;
    view.status.textContent = visible + ' от ' + GAMES.length + ' игри са видими · ' + (notice || (dirty ? 'Чернова в този раздел' : 'Без промени'));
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
    if (section === 'flags') return renderFlags(list, { flags, change, ...names() });
    const featured = data.spotlight!.games;
    if (section === 'spotlight') {
        const top = el('div', '', 'item head');
        top.append(el('p', data.spotlight!.manual ? 'Само избраните със звезда.' : 'При по-малко от две избрани игри се показват първите четири.'), button('Настройки', settings));
        list.append(top);
    }
    const games = [];
    for (const [i, c] of data.categories.entries()) {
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
        for (const g of c.games) if (byId.has(g.id)) games.push({ g, c, name: byId.get(g.id)! });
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
    if (!connected) {
        // After the publish dialog's own `close` event, which would clear the new password field.
        setTimeout(databaseDialog);
        return;
    }
    modal.replaceChildren(el('p', 'Запис…'));
    modal.oncancel = e => e.preventDefault();
    modal.showModal();
    try {
        if (lobbyDirty()) {
            const value: LobbyConfig = JSON.parse(JSON.stringify(data));
            versions.lobby = (await apiRequest('PUT', 'site', { name: 'lobby', value, version: versions.lobby })).version;
            base = clean = JSON.stringify(value);
        }
        if (flagsDirty()) {
            const value = storedFlags(flags);
            versions.flags = (await apiRequest('PUT', 'site', { name: 'flags', value, version: versions.flags })).version;
            flagsBase = JSON.stringify(value);
            cleanFlags = JSON.stringify(flags);
        }
        history.length = 0;
        notice = 'Записано. Лобито и игрите го виждат до минута.';
    } catch (error) {
        const status = error instanceof ApiError ? error.status : 0;
        if (status === 503) connected = false;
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
                if (!lobbyDirty() && !flagsDirty()) restore(draft);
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
    if (lobbyDirty()) summary.push(el('p', count ? 'В лобито ще се виждат ' + count + ' игри.' : 'Внимание! Лобито ще остане без игри.'));
    if (flagsDirty()) summary.push(...flagLines(flags, names()).map(line => el('p', line)));
    form('Публикуване', [
        ...summary,
        el('p', 'Записът е в базата през нашия сървър. Лобито и игрите го виждат до минута, без нов билд.'),
    ], () => queueMicrotask(save), 'Публикувай');
}
