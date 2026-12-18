import { GAMES } from '@app/core/game/catalog';
import initial from '../lobby/data/lobby.json';
import { buildLobby, type LobbyCategoryConfig as Category, type LobbyGameConfig as Game, type LobbyConfig } from '../lobby/src/model/lobby';
import { SHAPES } from '../lobby/src/model/shapes';
import { readFile, writeFile, ConflictError } from '../design/src/model/github';
import initialFlags from '../shared/flags.json';
import { parseFlags, type FlagsConfig } from '../shared/flags';
import { flagLines, renderFlags, withEveryFlag } from './flags';
import { button, el, field, form, modal } from './ui';

const file = 'lobby/data/lobby.json';
const flagsFile = 'shared/flags.json';
const storage = 'backoffice.draft';
const TABS = ['Игри', 'Категории', 'Препоръчани', 'Флагове'];
const FLAGS_TAB = 3;
const byId = new Map<string, string>(GAMES.map(g => [g.id, g.name]));
const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const query = get<HTMLInputElement>('query');
const category = get<HTMLSelectElement>('category');
const state = get<HTMLSelectElement>('state');
const list = get('list');
const undo = get<HTMLButtonElement>('undo');
const publish = get<HTMLButtonElement>('publish');
const reset = get<HTMLButtonElement>('reset');
const history: string[] = [];
/** The tab named in the address (`#Флагове`), else the first. */
function tabOfAddress() {
    try { return Math.max(0, TABS.indexOf(decodeURIComponent(location.hash.slice(1)))); } catch { return 0; }
}
let tab = tabOfAddress();
let base = JSON.stringify(initial);
let flagsBase = JSON.stringify(initialFlags);
let notice = '';

/** Expose automatic catalog entries too, without changing their category on hide. */
function editable(source: LobbyConfig) {
    const data = structuredClone(source);
    data.spotlight ??= { games: [] };
    const rest = data.categories.find(c => c.rest) ?? data.categories.at(-1)!;
    const listed = new Set(data.categories.flatMap(c => c.games.map(g => g.id)));
    for (const { id } of GAMES) if (!listed.has(id)) rest.games.push({ id });
    return data;
}

let data = editable(initial);
let flags: FlagsConfig = withEveryFlag(parseFlags(initialFlags));
let clean = JSON.stringify(data);
let cleanFlags = JSON.stringify(flags);
try {
    const saved = JSON.parse(sessionStorage.getItem(storage) || 'null');
    // Each part of the draft (lobby, flags) is kept only while it differs, and applies only to the version it was made from.
    if (saved?.data && saved.base === base) data = saved.data;
    if (saved?.flags && saved.flagsBase === flagsBase) flags = withEveryFlag(parseFlags(saved.flags));
    if ((saved?.data && saved.base !== base) || (saved?.flags && saved.flagsBase !== flagsBase)) notice = 'Има нова версия. Старата чернова не е приложена.';
} catch { notice = 'Черновата не може да се зареди.'; }

/** The whole draft (lobby and flags) as one string: undo steps, the dirty check. */
const snapshot = () => JSON.stringify({ data, flags });
const restore = (text: string) => ({ data, flags } = JSON.parse(text));
const lobbyDirty = () => clean !== JSON.stringify(data);
const flagsDirty = () => cleanFlags !== JSON.stringify(flags);

function change(edit: () => void) {
    const before = snapshot();
    edit();
    if (snapshot() !== before) history.push(before);
    if (history.length > 50) history.shift();
    notice = '';
    render();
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

function render() {
    const dirty = lobbyDirty() || flagsDirty();
    try {
        if (dirty) sessionStorage.setItem(storage, JSON.stringify({ ...(lobbyDirty() ? { base, data } : {}), ...(flagsDirty() ? { flagsBase, flags } : {}) }));
        else sessionStorage.removeItem(storage);
    } catch { notice = 'Промените ще се изгубят при презареждане.'; }
    undo.disabled = !history.length;
    reset.disabled = publish.disabled = !dirty;
    const visible = buildLobby(GAMES, data).flatMap(c => c.games).length;
    get('status').textContent = visible + ' от ' + GAMES.length + ' игри са видими · ' +
        (notice || (dirty ? 'Чернова в този раздел' : 'Без промени'));
    get('tabs').replaceChildren(...TABS.map((name, i) =>
        button(name, () => { tab = i; window.history.replaceState(null, '', '#' + name); render(); }, tab === i ? 'active' : '')));
    categories(category, category.value, true);
    get('filters').hidden = tab !== 0;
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
    list.replaceChildren();
    if (tab === FLAGS_TAB) return renderFlags(list, { flags, change });
    const featured = data.spotlight!.games;
    if (tab === 2) {
        const top = el('div', '', 'row');
        top.append(el('p', data.spotlight!.manual ? 'Само избраните със звезда.' : 'При по-малко от две избрани игри се показват първите четири.'), button('Настройки', settings));
        list.append(top);
    }
    const games = [];
    for (const [i, c] of data.categories.entries()) {
        if (tab === 1) {
            const row = el('div', '', 'row');
            const info = button(c.name, () => rename(c), 'info');
            info.append(el('small', c.games.filter(g => byId.has(g.id) && !g.hidden).length + ' вкл.'));
            row.append(info, ...arrows(data.categories, i, c.name), toggle(c, c.name), button('Редакция', () => rename(c), 'edit'));
            list.append(row);
        }
        for (const g of c.games) if (byId.has(g.id)) games.push({ g, c, name: byId.get(g.id)! });
    }
    if (tab === 1) return;
    if (tab === 2) games.sort((a,b) => featured.indexOf(a.g.id) - featured.indexOf(b.g.id));
    for (const { g, c, name } of games) {
        const index = featured.indexOf(g.id);
        const hidden = c.hidden || g.hidden;
        if (tab === 2 ? index < 0 :
            (category.value && c.id !== category.value) ||
            !(name + ' ' + g.id).toLowerCase().includes(query.value.trim().toLowerCase()) ||
            (state.value === 'star' && index < 0) || (state.value === 'on' && hidden) || (state.value === 'off' && !hidden)) continue;
        const row = el('div', '', 'row');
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
        info.append(label);
        const star = button(index < 0 ? '☆' : '★', () => change(() => {
            data.spotlight!.manual = true;
            if (index < 0) featured.unshift(g.id);
            else featured.splice(index, 1);
        }), index < 0 ? 'star' : 'star selected');
        star.setAttribute('aria-label', 'Препоръчана · ' + name);
        star.setAttribute('aria-pressed', String(index >= 0));
        row.append(info, star);
        if (tab === 2) row.append(...arrows(featured, index, name));
        else row.append(toggle(g, name), button('Редакция', () => editGame(c, g), 'edit'));
        list.append(row);
    }
    if (list.childElementCount === (tab === 2 ? 1 : 0))
        list.append(el('p', tab === 2 ? 'Добави игра със звездата в „Игри“.' : 'Няма намерени игри.', 'row'));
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
    form(byId.get(g.id)!, [el('p', g.id), field('Категория', target), field('Позиция в категорията', position),
        field('Размер на банера', shape), field('Етикет', badge)], () => change(() => {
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

get('preview').onclick = () => {
    const id = crypto.randomUUID();
    const key = 'lobby.preview.' + id;
    try { sessionStorage.setItem(key, JSON.stringify(data)); }
    catch { alert('Прегледът изисква достъп до хранилището на браузъра.'); return; }
    const frame = el('iframe');
    frame.title = 'Преглед на лобито';
    frame.src = '../?preview=' + id + '#all';
    const bar = el('div', '', 'bar');
    bar.append('Преглед на черновата', button('Затвори', () => modal.close()));
    modal.className = 'view';
    modal.replaceChildren(bar, frame);
    modal.addEventListener('close', () => {
        modal.className = '';
        modal.replaceChildren();
        sessionStorage.removeItem(key);
    }, { once: true });
    modal.showModal();
};

/** A file the publish writes: its path, new text, the version it was edited from, and what to do once it is written. */
interface Write { path: string; text: string; base: string; message: string; saved(): void }

async function save(token: string) {
    const lobbyText = JSON.stringify(data);
    const flagsData = parseFlags(flags);
    const flagsText = JSON.stringify(flags);
    const writes: Write[] = [];
    if (lobbyDirty()) writes.push({ path: file, text: JSON.stringify(data, null, 4) + '\n', base, message: 'Update lobby from backoffice',
        saved: () => { base = clean = lobbyText; } });
    if (flagsDirty()) writes.push({ path: flagsFile, text: JSON.stringify(flagsData, null, 4) + '\n', base: flagsBase, message: 'Update feature flags from backoffice',
        saved: () => { flagsBase = JSON.stringify(flagsData); cleanFlags = flagsText; } });
    const busy = el('p', 'Запис в GitHub…');
    modal.replaceChildren(busy);
    modal.oncancel = e => e.preventDefault();
    modal.showModal();
    try {
        // Every file is checked before the first is written: a conflict leaves both untouched.
        const remotes = await Promise.all(writes.map(w => readFile(token, w.path)));
        writes.forEach((w, i) => {
            const remote = remotes[i];
            if (!remote || JSON.stringify(JSON.parse(remote.text)) !== w.base) throw new ConflictError();
        });
        for (const [i, w] of writes.entries()) {
            await writeFile(token, w.text, remotes[i]!.sha, w.message, w.path);
            w.saved();
        }
        history.length = 0;
        notice = 'Записано в GitHub. Промените важат след успешното публикуване в Pages.';
    } catch (error) {
        notice = error instanceof ConflictError ? 'Има друга версия в GitHub. Няма презапис. Сравни с новата версия в отделен раздел.' :
            'Неуспешен запис. ' + (error instanceof Error ? error.message : String(error));
    } finally {
        modal.oncancel = null;
        modal.close();
        render();
        get('status').scrollIntoView({ block: 'center' });
    }
}

publish.onclick = () => {
    const token = el('input');
    token.type = 'password';
    token.autocomplete = 'off';
    token.required = true;
    const count = buildLobby(GAMES, data).flatMap(c => c.games).length;
    const summary = [];
    if (lobbyDirty()) summary.push(el('p', count ? 'В лобито ще се виждат ' + count + ' игри.' : 'Внимание! Лобито ще остане без игри.'));
    if (flagsDirty()) summary.push(...flagLines(flags).map(line => el('p', line)));
    form('Публикуване', [
        ...summary,
        el('p', 'Запис в Card-games, клон main. Използвай GitHub токен за това хранилище с Contents → Read and write. Токенът не се запазва.'),
        field('GitHub токен', token),
    ], () => {
        const value = token.value.trim();
        token.value = '';
        queueMicrotask(() => save(value));
    }, 'Публикувай');
    modal.addEventListener('close', () => { token.value = ''; }, { once: true });
};

undo.onclick = () => { restore(history.pop()!); notice = ''; render(); };
reset.onclick = () => {
    if (confirm('Да се отменят ли всички непубликувани промени?')) change(() => { data = JSON.parse(clean); flags = JSON.parse(cleanFlags); });
};
query.oninput = category.onchange = state.onchange = rows;
render();
