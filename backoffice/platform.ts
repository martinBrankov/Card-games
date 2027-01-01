/**
 * The platform sections of the backoffice: global (Обзор of every operator, Оператори with their admins) and per
 * operator (Игри и групи, Ботове, Играчи, Уолет, Транзакции, Интеграции, Тестова сесия). They talk to the platform's
 * policy service (`server/platform/policy.mjs`, `/v1/…`), which also says what the signed-in account may see
 * (`GET /v1/me`: the main admins everything, an operator's admin only its operator). Rendered into the shared `main`
 * of the shell; the shell owns the settings sections (site.ts).
 */
import { serversView } from './servers';
import { notify } from './ui';
import { supabaseAccessToken, supabaseAccount } from '../shared/supabaseAuth';
import { ApiError, apiRequest, signInWithKey, signInWithToken, signOutOfApi, useApi } from './api';

export const TITLES = {
    home: 'Обзор',
    operators: 'Оператори',
    games: 'Игри и групи',
    bots: 'Ботове',
    players: 'Играчи',
    wallet: 'Уолет',
    history: 'Транзакции',
    providers: 'Интеграции',
    test: 'Тестова сесия',
    roster: 'Играчи и ботове',
    servers: 'Сървъри',
} as const;
export type PlatformView = keyof typeof TITLES;

const PATHS: Record<PlatformView, string> = {
    operators: 'M3 21h18 M5 21V4h10v17 M15 9h5v12 M8 8h4 M8 12h4 M8 16h4',
    bots: 'M12 3v4 M9 3h6 M4 7h16v13H4z M1 12v4 M23 12v4 M8 12v1 M16 12v1 M9 17h6',
    home: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
    games: 'M9 6h6 Q20 4 21 12L22 18Q21 22 16 16H8Q3 22 2 18L3 12Q4 4 9 6 M6 11h5 M8.5 8.5v5 M15 12h.2 M18 10h.2',
    players: 'M5 8a4 4 0 1 0 8 0a4 4 0 1 0 -8 0 M2 21q0 -7 7 -7t7 7 M16 5q6 3 0 6 M18 14q4 1 4 6',
    wallet: 'M21 8H5Q1 8 4 4L18 2V8 M3 6V20H21V8 M21 12H15V16H21',
    history: 'M2 10a10 10 0 1 1 1 7 M2 4v6h6 M12 7v6l4 2',
    providers: 'M10 14l4 -4 M8 10l-4 4a4 4 0 0 0 6 6l4 -4 M10 8l4 -4a4 4 0 0 1 6 6l-4 4',
    test: 'M6 3l14 9L6 21z',
    servers: 'M4 4h16v7H4z M4 13h16v7H4z M7.5 7.5h.1 M7.5 16.5h.1 M11 7.5h6 M11 16.5h6',
    roster: 'M7 7a3 3 0 1 0 6 0a3 3 0 1 0 -6 0 M3 20q0 -6 7 -6t7 6 M17 4h5v5h-5z M18.5 6h.1 M20.5 6h.1',
};

/** An icon of the menu (also used by the site sections). */
export function icon(path: string): string {
    return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' + path + '"/></svg>';
}
const viewIcon = (k: PlatformView) => icon(PATHS[k]);

/** The answers of the policy service: untyped JSON. */
type Json = any;

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T;
const names: Record<string, string> = {
    belot: 'Белот', chess: 'Шах', flight: 'Полет', associations: 'Съзвучия', roulette: 'Рулетка', slots: 'Слотове', tabla: 'Табла',
    santase: 'Сантасе',
};
const vendor: Record<string, string> = { roulette: 'Alpha', slots: 'Beta' };
const esc = (v: unknown) => String(v).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const tag = (text: string, cls = '') => `<span class="tag ${cls}">${esc(text)}</span>`;
const number = (n: unknown) => Number(n).toLocaleString('bg-BG');

let main: HTMLElement;
let select: HTMLSelectElement;
let data: Json;
let op = '';
let view: PlatformView = 'home';
let reportData: Json = null;
let page = 0;
let dirty = false;
let filter = '';
let serial = 0;
let playId = 0;

async function request(method: string, body?: unknown, path = 'networks'): Promise<Json> {
    try {
        return await apiRequest(method, path, body);
    } catch (error) {
        if (!(error instanceof ApiError)) throw Error('Услугата не отговаря. Опитай отново.');
        const messages: Record<number, string> = {
            401: 'Невалиден ключ.',
            403: 'Достъпът е отказан.',
            409: path === 'operators' ? 'Името или кодът вече се използва или е запазен.' : 'Настройките са променени. Обнови страницата и опитай отново.',
            400: 'Провери въведените данни.',
        };
        throw Error(messages[error.status] || 'Услугата не отговаря. Опитай отново.');
    }
}
const api = (name: string, body: unknown) => request('POST', body, name);
const games = (): Json[] => data.games.filter((g: Json) => g.online);
const display = (id: string) => (Object.hasOwn(data.operatorNames || {}, id) ? data.operatorNames[id] : 'Оператор ' + id);
const catalog = (): Json[] => [...data.games].sort((a: Json, b: Json) => Number(b.online) - Number(a.online));
const supported = (g: Json) => !!g.bots;

function element<K extends keyof HTMLElementTagNameMap>(type: K, text: string) {
    const el = document.createElement(type);
    el.textContent = text;
    return el;
}

function filters() {
    const categories = new Map<string, string>(data.games.map((g: Json) => [g.category, g.label]));
    const controls = element('div', '');
    controls.className = 'card between';
    controls.innerHTML = `<div class="row"><input type="search" placeholder="Име или ключ на игра" aria-label="Търси игра"><select aria-label="Категория"><option value="">Всички категории</option>${Array.from(categories, ([id, label]) => `<option value="${esc(id)}">${esc(label)}</option>`).join('')}</select>
      <select aria-label="Статус"><option value="">Всички игри</option><option value="online">Със сървър</option><option value="active">Разрешени</option><option value="bots">С ботове</option><option value="offline">Без сървър</option></select></div><b aria-live="polite"></b>`;
    main.querySelector('h1')!.parentElement!.after(controls);
    const [search, category, status] = controls.querySelectorAll<HTMLInputElement>('input,select');
    const items = Array.from(main.querySelectorAll<HTMLElement>('[data-entry]'), (el) => [el, data.games.find((g: Json) => g.id === el.dataset.entry)] as const);
    function apply(e?: Event) {
        e?.stopPropagation();
        const q = search.value.toLowerCase().trim();
        let count = 0;
        for (const [el, g] of items) {
            const states: Record<string, boolean> = { online: g.online, active: g.online && !reason(g), bots: supported(g), offline: !g.online };
            const match = (!category.value || category.value === g.category) && (names[g.id] + ' ' + g.id).toLowerCase().includes(q) && (!status.value || states[status.value]);
            el.hidden = !match;
            if (match) count++;
        }
        controls.querySelector('b')!.textContent = count ? count + ' от ' + items.length + ' игри' : 'Няма намерени игри';
        for (const el of main.querySelectorAll<HTMLElement>('[data-extra]')) el.hidden = !el.querySelector('[data-entry]:not([hidden])');
    }
    controls.oninput = apply;
    apply();
}

function otherGames(list: Json[]) {
    if (!list.length) return;
    main.insertAdjacentHTML(
        'beforeend',
        `<div class="card" data-extra>${list.map((g) => `<div class="line" data-entry="${esc(g.id)}">${gameTitle(g)}<div>${tag(g.hidden ? 'Спряна глобално' : g.online ? 'Със сървър' : 'Без сървър тук')}</div><small>${supported(g) ? 'Поддържа ботове' : 'Без поддръжка на ботове'}</small></div>`).join('')}</div>`,
    );
}

/** An operator in the list of „Оператори“; those of the registry can get another key and be stopped. */
function operatorLine(id: string): string {
    const stopped = data.stopped?.includes(id);
    const own = Object.hasOwn(data.operatorNames, id);
    return `<div class="line" data-operator="${esc(id)}"><div><b>${esc(display(id))}</b><small>Код · ${esc(id)}</small></div><div>${tag(stopped ? 'Спрян' : 'Работи', stopped ? 'warn' : 'good')}</div>
<div class="row"><button data-open="${esc(id)}">Управлявай →</button>${own ? `<button data-renew="${esc(id)}">Нов ключ</button><button data-stop="${esc(id)}">${stopped ? 'Пусни оператора' : 'Спри оператора'}</button>` : ''}</div></div>`;
}

/** The API key of an operator, shown once: the server keeps only its hash. */
function showKey(title: string, key: string) {
    const box = element('div', '');
    box.className = 'card stack';
    box.innerHTML = `<h2>${esc(title)}</h2><p>Запази API ключа на сигурно място. Показва се само веднъж. Използвай го само от сървъра на оператора.</p><input aria-label="API ключ" readonly><div class="row"><button id="copyKey">Копирай ключа</button><button id="dismiss">Запазих ключа</button></div>`;
    main.prepend(box);
    window.scrollTo(0, 0);
    const field = box.querySelector('input')!;
    field.value = key;
    $('#copyKey').onclick = async () => {
        try {
            await navigator.clipboard.writeText(field.value);
            notify('Ключът е копиран.');
        } catch {
            field.select();
            notify('Използвай Ctrl+C.');
        }
    };
    $('#dismiss').onclick = () => box.remove();
}

/** „Нов ключ“ and „Спри оператора“ of the list. */
function operatorActions() {
    /** Asks, does it with the page locked, and shows the list again. */
    const act = async (question: string, work: () => Promise<Json>, done: (answer: Json) => void) => {
        if (!confirm(question)) return;
        $('#shell').inert = true;
        try {
            const answer = await work();
            await navigate('operators');
            done(answer);
        } catch (error) {
            notify((error as Error).message);
        } finally {
            $('#shell').inert = false;
        }
    };
    for (const b of main.querySelectorAll<HTMLElement>('[data-renew]')) {
        const id = b.dataset.renew!;
        b.onclick = () => act(`Нов API ключ за ${display(id)}? Старият спира веднага и сървърът на оператора няма да пуска играчи, докато не получи новия.`,
            () => api('operators/key', { operator: id }), (answer) => showKey('Нов ключ за ' + display(id), answer.key));
    }
    for (const b of main.querySelectorAll<HTMLElement>('[data-stop]')) {
        const id = b.dataset.stop!;
        const stopped = !data.stopped?.includes(id);
        b.onclick = () => act(stopped ? `Да спра ли ${display(id)}? Започнатите онлайн игри на играчите му прекъсват и нови не започват.` : `Да пусна ли отново ${display(id)}?`,
            () => api('operators/stop', { operator: id, stopped }), () => notify(display(id) + (stopped ? ' е спрян.' : ' работи.')));
    }
}

function operatorsView() {
    main.insertAdjacentHTML(
        'beforeend',
        `<form id="newOp" class="card stack">
      <h2>Нов оператор</h2><p>Новият оператор започва без разрешени игри, ботове или залози.</p>
      <div class="row"><label>Име<input name="name" required maxlength="64" placeholder="Име на платформата"></label>
      <label>Код<input name="code" placeholder="Автоматичен" maxlength="48" pattern="[a-zA-Z0-9][a-zA-Z0-9_\\-]*"></label>
      <button class="primary">Създай оператор</button></div><small>За код използвай латиница, цифри, тире или долна черта.</small></form>
      <div class="card stack"><h2>Оператори · ${data.operators.length}</h2>${data.operators.map(operatorLine).join('')}</div>
      <div class="card stack" id="admins"><h2>Админи на оператори</h2><p>Админът на оператор влиза в бекофиса с профила си от лобито и вижда само своя оператор. Главните админи виждат всички.</p><div id="adminList"><p>Зареждане…</p></div>
      <form id="newAdmin" class="row"><label>Оператор<select name="operator">${data.operators.map((id: string) => `<option value="${esc(id)}">${esc(display(id))}</option>`).join('')}</select></label>
      <label>Потребителско име<input name="name" required maxlength="24" minlength="3" placeholder="от лобито"></label><button class="primary">Добави админ</button></form></div>`,
    );
    for (const b of main.querySelectorAll<HTMLElement>('[data-open]')) b.onclick = () => openOperator(b.dataset.open!);
    operatorActions();
    void adminsList();
    const adminForm = $<HTMLFormElement>('#newAdmin');
    adminForm.onsubmit = async (e) => {
        e.preventDefault();
        const values = new FormData(adminForm);
        try {
            await request('POST', { operator: values.get('operator'), name: String(values.get('name')).trim() }, 'admins');
            adminForm.reset();
            notify('Админът е добавен.');
            await adminsList();
        } catch (error) {
            notify((error as Error).message);
        }
    };
    const form = $<HTMLFormElement>('#newOp');
    form.onsubmit = async (e) => {
        e.preventDefault();
        $('#shell').inert = true;
        try {
            const values = new FormData(form);
            const created = await api('operators', { name: String(values.get('name')).trim(), id: String(values.get('code')).trim() });
            await navigate('operators', created.id);
            showKey('Операторът е създаден', created.key);
        } catch (e) {
            notify((e as Error).message);
        } finally {
            $('#shell').inert = false;
        }
    };
}

const row = (g: Json, id = op) => data.rows.find((r: Json) => r.game === g.id && r.operator === id);
/** Switched off for the operator in the global settings (shared/siteRules.ts, `banned` of GET /v1/networks). */
const banned = (g: Json, id = op) => !!data.banned?.[id]?.includes(g.id);
const reason = (g: Json, id = op) => (banned(g, id) ? 'Спряна глобално' : !row(g, id) ? 'Изключена' : '');
const GAME_ICONS: Record<string, string> = { chess: '♞', belot: '♠', flight: '✈', associations: '◎', roulette: '◉', slots: '⁂' };
const gameTitle = (g: Json) =>
    `<div class="row"><span class="icon">${GAME_ICONS[g.id] || '◆'}</span><div><b>${esc(names[g.id] || g.id)}</b><small>${esc(g.label)} · ${esc(g.id)}</small></div></div>`;
const route = () => reportData?.routes.find((x: Json) => x.operator === op);
const walletName = (w: Json) => (w.provider === 'internal' ? 'Вътрешен' : 'Външен симулатор');
const stat = (k: PlatformView, label: string, value: string, hint: string) =>
    `<div class="card stat"><div class="between"><small>${label}</small>${viewIcon(k)}</div><b>${esc(value)}</b><small>${esc(hint)}</small></div>`;

/** The global overview: every operator with its online games, what the global settings switch off for it, its admins. */
async function home(id: number) {
    let admins: Json[] = [];
    try {
        admins = (await request('GET', undefined, 'admins')).admins;
    } catch {
        // the database is not connected yet: no operators' admins
    }
    if (id !== serial) return;
    const online = games();
    const stats = `<div class="stats">${stat('operators', 'Оператори', String(data.operators.length), 'на платформата')}${stat('games', 'Онлайн игри', String(online.length), data.games.length + ' игри в каталога')}${stat('players', 'Админи на оператори', String(admins.length), 'плюс главните админи')}</div>`;
    const rows = data.operators.map((op: string) => {
        const open = online.filter((g) => !reason(g, op)).length;
        const off = data.banned?.[op]?.length ?? 0;
        const who = admins.filter((a) => a.operator === op).map((a) => a.name).join(', ');
        return `<div class="line" data-operator="${esc(op)}"><div><b>${esc(display(op))}</b><small>Код · ${esc(op)}</small></div><div>${tag(open + ' / ' + online.length + ' онлайн игри', open ? 'good' : '')}${off ? ' ' + tag(off + ' спрени глобално', 'warn') : ''}${data.stopped?.includes(op) ? ' ' + tag('Спрян', 'warn') : ''}</div><small>${esc(who ? 'Админи: ' + who : 'Без свои админи')}</small><button data-open="${esc(op)}">Отвори →</button></div>`;
    }).join('');
    main.insertAdjacentHTML('beforeend', stats + `<div class="card stack"><h2>Оператори</h2>${rows || '<p>Още няма оператори.</p>'}</div>`);
    for (const b of main.querySelectorAll<HTMLElement>('[data-open]')) b.onclick = () => openOperator(b.dataset.open!);
}

/** The operators' own admins (GET /v1/admins), with „Махни“. */
async function adminsList() {
    const box = main.querySelector<HTMLElement>('#adminList');
    if (!box) return;
    try {
        const { admins } = await request('GET', undefined, 'admins');
        box.innerHTML = admins.length ? admins.map((a: Json) => `<div class="line" data-admin="${esc(a.name)}"><b>${esc(a.name)}</b><small>${esc(display(a.operator))}</small><button data-remove="${esc(a.operator)}" data-email="${esc(a.email)}">Махни</button></div>`).join('')
            : '<p>Още няма админи на оператори.</p>';
        for (const b of box.querySelectorAll<HTMLElement>('[data-remove]')) {
            b.onclick = async () => {
                if (!confirm('Да се махне ли админът?')) return;
                await request('DELETE', { operator: b.dataset.remove, email: b.dataset.email }, 'admins').catch((error) => notify((error as Error).message));
                await adminsList();
            };
        }
    } catch {
        box.innerHTML = '<p>Админите на оператори се пазят в базата. Свържи я от „Публикувай“ в някой раздел с настройки.</p>';
    }
}

const saveBar = () => `<footer class="card save"><small id="pending">Няма промени</small><button class="primary" id="save" disabled>Запази промените</button></footer>`;

function settings() {
    const list = games();
    {
        main.insertAdjacentHTML(
            'beforeend',
            `<p>Отметни игрите за ${esc(op)}. За обща маса въведи същата група при всеки участващ оператор за същата игра. Празното поле означава отделни маси.</p>
<div class="card">${list
                .map(
                    (g) => `<div class="line" data-entry="${esc(g.id)}" data-game="${esc(g.id)}">${gameTitle(g)}<div><label><input type="checkbox" ${row(g) ? 'checked' : ''} ${banned(g) ? 'disabled' : ''}>Разреши</label><small>${esc(reason(g) === 'Изключена' ? '' : reason(g))}</small></div>
${vendor[g.id]
                        ? esc(vendor[g.id])
                        : `<div><small>Група за общи маси</small><input type="text" list="pools-${esc(g.id)}" aria-label="Група ${esc(g.id)}" value="${esc(row(g)?.pool || '')}" placeholder="Само ${esc(op)}" maxlength="48"><small></small><datalist id="pools-${esc(g.id)}">${data.rows
                            .filter((r: Json) => r.game === g.id && r.operator !== op && r.pool && !reason(g, r.operator))
                            .map((r: Json) => `<option value="${esc(r.pool)}">Оператор ${esc(r.operator)}</option>`)
                            .join('')}</datalist></div>`}</div>`,
                )
                .join('')}</div>${saveBar()}`,
        );
        otherGames(catalog().filter((g) => !g.online));
        main.append($('#save').parentElement!);
        filters();
        for (const line of main.querySelectorAll<HTMLElement>('[data-game]')) {
            const g = list.find((x) => x.id === line.dataset.game);
            const box = line.querySelector<HTMLInputElement>('input')!;
            const input = line.querySelector<HTMLInputElement>('[type=text]');
            if (!input) continue;
            const pool = input;
            function update() {
                pool.disabled = !box.checked;
                pool.parentElement!.hidden = !box.checked;
                const peers = data.operators.filter((id: string) => id !== op && !reason(g, id) && pool.value && row(g, id)?.pool === pool.value);
                pool.nextElementSibling!.textContent = !box.checked
                    ? 'Без достъп'
                    : !pool.value ? 'Само играчи на ' + op : peers.length ? 'С оператори ' + peers.join(', ') : 'Няма други оператори в групата';
            }
            line.oninput = update;
            update();
        }
    }
    watch();
    $('#save').onclick = () =>
        save(async () => {
            const rows = data.rows.filter((r: Json) => r.operator !== op || !list.some((g) => g.id === r.game));
            for (const line of main.querySelectorAll<HTMLElement>('[data-game]')) {
                if (!line.querySelector<HTMLInputElement>('input')!.checked) continue;
                const pool = line.querySelector<HTMLInputElement>('[type=text]')?.value.trim() || '';
                if (!/^[a-zA-Z0-9_-]{0,48}$/.test(pool)) throw Error('За групите използвай латиница, цифри, тире или долна черта.');
                rows.push({ operator: op, game: line.dataset.game, pool });
            }
            await request('PUT', { version: data.version, rows });
        });
}

function watch() {
    main.oninput = () => {
        dirty = true;
        $('#pending').textContent = 'Незапазени промени за ' + op;
        $<HTMLButtonElement>('#save').disabled = false;
    };
}

async function save(fn: () => Promise<unknown>) {
    $('#shell').inert = true;
    try {
        await fn();
        dirty = false;
        await navigate(view);
        notify('Запазено за оператор ' + op + '.');
    } catch (e) {
        notify((e as Error).message);
    } finally {
        $('#shell').inert = false;
    }
}

function wallet() {
    const w = route();
    if (!w) return;
    main.insertAdjacentHTML(
        'beforeend',
        `<div class="card stack"><h2>Плащания за ${esc(op)}</h2><label>Доставчик<select id="provider"><option value="internal">Вътрешен уолет</option><option value="external">Външен симулатор</option></select></label>
<label><input type="checkbox" id="enabled" ${w.enabled ? 'checked' : ''}>Приемай нови залози</label>
<p>Смяната на доставчика не прехвърля балансите. Започнатите рундове се приключват при първоначалния доставчик дори при спрени залози.</p></div>${saveBar()}`,
    );
    $<HTMLSelectElement>('#provider').value = w.provider;
    watch();
    $('#save').onclick = () =>
        save(() => api('configure', { operator: op, version: w.version, provider: $<HTMLSelectElement>('#provider').value, enabled: $<HTMLInputElement>('#enabled').checked }));
}

function providers() {
    const w = route();
    main.insertAdjacentHTML(
        'beforeend',
        `<div class="card stack"><h2>Платформа на оператор ${esc(op)}</h2><p>Вход за играчи през POST /v1/launch с ключа на ${esc(op)}. Ключът се пази на сървъра на оператора.</p>
${data.finance ? `<div class="between"><b>Разплащания · ${w ? walletName(w) : 'Няма данни'}</b><button data-go="wallet">Настройки на уолета</button></div>` : ''}</div>
<div class="card"><div class="between"><h2>Доставчици на игри</h2><button data-go="games">Промени достъпа</button></div>
${games().map((g) => `<div class="line">${gameTitle(g)}<div>${vendor[g.id] ? vendor[g.id] + ' · тестов адаптер' : 'Собствен сървър'}</div><div>${tag(reason(g) || 'Разрешена', reason(g) ? '' : 'good')}</div></div>`).join('')}</div>`,
    );
}

const BOT_HINTS: Record<string, string> = {
    chess: 'Един съперник, ако няма втори играч.',
    belot: 'До трима ботове за маса с четирима участници.',
    associations: 'Допълва създадената стая до минималния брой участници. Водещият стартира играта.',
};
async function botSettings(id: number) {
    if (!data.bots) {
        main.insertAdjacentHTML('beforeend', '<p>Услугата за ботове не е включена. Стартирай обновеното локално демо.</p>');
        return;
    }
    // `personas`: the games whose bots can pass for players (server/platform/games.mjs).
    const { settings: rules, personas: personaGames = [] } = await api('bots', { operator: op });
    if (id !== serial) return;
    main.insertAdjacentHTML(
        'beforeend',
        `<div class="card stack"><h2>Попълване на свободни места</h2>
      <p>Първо търсим хора. След няколко секунди сядат свободни ботове-играчи: с име и рейтинг като човек и само на една маса наведнъж. В покер, холдем, омаха и свара няма ботове-играчи. Ако няма свободен, след изчакването предлагаме бот с обозначение „Бот“. При спиране ботовете довършват започнатите партии.</p>
      <small>В общи маси за шах и белот всички чакащи оператори трябва да разрешават ботове. Използва се най-дългото изчакване. В „Съзвучия“ важи настройката на създателя на стаята.</small>
      </div>`,
    );
    for (const rule of rules) {
        const g = games().find((item) => item.id === rule.game);
        if (!g) continue;
        const card = element('div', '');
        card.className = 'card stack';
        card.dataset.bot = g.id;
        card.dataset.entry = g.id;
        card.innerHTML = `<div class="between">${gameTitle(g)}${tag(reason(g) || (rule.enabled ? 'Включени' : 'Изключени'), reason(g) ? 'warn' : rule.enabled ? 'good' : '')}</div>
        <p>${BOT_HINTS[g.id] ?? 'Заемат празните места, ако играчът се съгласи да не чака хора.'}</p>
        ${personaGames.includes(g.id) ? `<label class="row"><input class="bot-persona" type="checkbox" ${rule.persona ? 'checked' : ''}> Ботове-играчи: име и рейтинг като човек, без „Бот“</label>` : ''}
        <div class="between"><label>Изчакване в секунди <input class="bot-wait" type="number" min="1" max="60" required value="${rule.delay}"></label>
        <div class="row"><button class="delay" disabled>Запази</button><button class="toggle ${rule.enabled ? '' : 'primary'}" ${reason(g) && !rule.enabled ? 'disabled' : ''}>${rule.enabled ? 'Спри' : 'Пусни'} ботовете</button></div></div>
        ${reason(g) ? '<small>Играта е недостъпна. Провери „Игри и групи“ и „Ограничения“.</small>' : ''}`;
        main.append(card);
        const input = card.querySelector<HTMLInputElement>('.bot-wait')!;
        const persona = card.querySelector<HTMLInputElement>('.bot-persona');
        const delay = card.querySelector<HTMLButtonElement>('.delay')!;
        card.oninput = () => {
            dirty = true;
            delay.disabled = false;
            for (const other of main.querySelectorAll<HTMLElement>('[data-bot]')) if (other !== card) other.inert = true;
        };
        const apply = (enabled: boolean) => {
            if (!input.reportValidity()) return;
            const personas = persona ? { persona: persona.checked } : {};
            save(() => api('bots', { operator: op, game: g.id, version: rule.version, enabled, delay: input.valueAsNumber, ...personas }));
        };
        delay.onclick = () => apply(!!rule.enabled);
        card.querySelector<HTMLButtonElement>('.toggle')!.onclick = () => apply(!rule.enabled);
    }
    otherGames(catalog().filter((g) => !g.online || !supported(g)));
    filters();
}

/** The list of „Играчи и ботове“: which players (all, people, bots, online) and a part of the name. */
let rosterFilter = 'online';
let rosterQuery = '';
const ROSTER_FILTERS: Record<string, string> = { online: 'Онлайн сега', all: 'Всички', people: 'Хора', bots: 'Ботове' };
const clockTime = (ms: number) => new Date(ms).toLocaleTimeString('bg-BG', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Sofia' });

/** A player's ratings: „Шах 1487 (329)“ per game. */
function ratingsText(ratings: Json): string {
    return Object.entries(ratings || {}).map(([game, r]: [string, Json]) => `<span class="rating">${esc(names[game] || game)} <b>${esc(r.rating)}</b> (${esc(r.games)})</span>`).join(' ') || '<small>Без рейтинг</small>';
}

/** Where a player is now: offline, or online in a game – with a person, in a game among bots, looking for one. */
function presence(p: Json): string {
    if (!p.online) return tag('Офлайн');
    const where = p.game ? names[p.game] || p.game : '';
    const doing = p.bot ? (p.busy === 'person' ? 'играе с човек' : p.busy === 'crowd' ? 'в игра' : 'търси игра') : 'играе';
    return tag('Онлайн' + (where ? ' · ' + where : '') + ' · ' + doing, 'good');
}

/**
 * Every player of the online games for the main admins: people and bot-players (the mark „Бот“ is seen only here),
 * their unique ids, ratings, who is online now and the bots' sittings today.
 */
async function roster(id: number) {
    if (!data.bots) {
        main.insertAdjacentHTML('beforeend', '<p>Услугата за ботове не е включена.</p>');
        return;
    }
    const answer = await api('roster', { filter: rosterFilter, query: rosterQuery, page });
    if (id !== serial) return;
    const s = answer.stats;
    const byGame = Object.entries(s.games || {}).map(([game, g]: [string, Json]) =>
        `<div class="line"><b>${esc(names[game] || game)}</b><span>${g.online} бота онлайн · ${g.person} с хора · ${g.crowd} в игра помежду си</span><span>${g.people} ${g.people === 1 ? 'човек' : 'души'}</span></div>`).join('');
    main.insertAdjacentHTML(
        'beforeend',
        `<div class="stats">${stat('roster', 'Ботове онлайн', String(s.botsOnline), `от ${s.bots} (цел ${s.wanted}) · днес ${s.low}–${s.high}, минимум ${s.floor}`)}${stat('players', 'С хора сега', String(s.withPeople), 'ботове на маса с човек')}${stat('players', 'Хора онлайн', String(s.people), `${s.humans} профила на хора`)}${stat('home', 'База', s.store === 'postgres' ? 'Supabase' : 'SQLite', 'играчи и рейтинги')}</div>
<div class="card stack"><h2>По игри</h2>${byGame || '<p>Никой не е онлайн.</p>'}<small>Ботовете-играчи се показват на хората с име и рейтинг, без обозначение. Обозначението „Бот“ се вижда само тук.</small></div>
<form class="card between" id="rosterForm"><div class="row"><input type="search" name="q" placeholder="Име" aria-label="Търси играч" value="${esc(rosterQuery)}">
<select name="filter" aria-label="Кои">${Object.entries(ROSTER_FILTERS).map(([k, label]) => `<option value="${k}" ${k === rosterFilter ? 'selected' : ''}>${label}</option>`).join('')}</select><button>Търси</button></div><b>${number(answer.total)} ${answer.total === 1 ? 'играч' : 'играчи'}</b></form>
<div class="card stack" id="rosterList">${answer.rows.map((p: Json) => `<div class="line" data-player-id="${esc(p.id)}"><div><b>${esc(p.name ?? '—')}</b> ${p.bot ? tag('Бот', 'warn') : ''}<small>ID ${esc(p.id)}</small></div>
<div>${presence(p)}</div><div>${ratingsText(p.ratings)}</div>
${p.bot ? `<small>Игри: ${p.games.map((g: Json) => `${esc(names[g.id] || g.id)} ${g.weight}% · умение ${Math.round(g.skill * 100)}`).join(', ')}<br>Днес: ${p.sittings.map(([a, b]: number[]) => clockTime(a) + '–' + clockTime(b)).join(', ') || '—'}</small>` : `<small>${p.lastSeen ? 'Последно: ' + new Date(p.lastSeen).toLocaleString('bg-BG') : ''}</small>`}</div>`).join('') || '<p>Няма играчи.</p>'}</div>`,
    );
    const form = $<HTMLFormElement>('#rosterForm');
    form.onsubmit = (e) => {
        e.preventDefault();
        rosterQuery = String(new FormData(form).get('q') ?? '').trim().slice(0, 40);
        rosterFilter = String(new FormData(form).get('filter') ?? 'online');
        void navigate('roster', op, 0);
    };
    form.querySelector('select')!.onchange = () => form.requestSubmit();
    pager((page + 1) * answer.size < answer.total);
}

function preview() {
    const available = games().filter((g) => !reason(g) && !vendor[g.id]);
    if (!data.preview || !available.length) {
        main.insertAdjacentHTML('beforeend', '<p>Няма разрешени собствени игри за тест или тестовата услуга е изключена.</p><button data-go="games">Виж игрите</button>');
        return;
    }
    main.insertAdjacentHTML(
        'beforeend',
        `<div class="card stack"><label>Игра<select id="game">${available.map((g) => `<option value="${esc(g.id)}">${esc(names[g.id])}</option>`).join('')}</select></label><label>Играч<input id="player" value="player1"></label><p>Връзката е еднократна и важи 30 секунди. За втори играч я отвори в друг профил на браузъра.</p><div class="row"><button id="issue" class="primary">Създай връзка</button><a id="enter" hidden target="_blank" rel="noopener noreferrer">Отвори играта ↗</a></div></div>`,
    );
    const link = $<HTMLAnchorElement>('#enter');
    const id = serial;
    let attempt = 0;
    main.oninput = () => {
        attempt++;
        link.hidden = true;
    };
    $('#issue').onclick = async () => {
        const current = ++attempt;
        link.hidden = true;
        try {
            const result = await api('preview', { operator: op, game: $<HTMLSelectElement>('#game').value, player: $<HTMLInputElement>('#player').value.trim() });
            if (id !== serial || current !== attempt) return;
            link.href = result.url;
            link.hidden = false;
            link.onclick = () => (link.hidden = true);
            setTimeout(() => {
                if (current === attempt) link.hidden = true;
            }, 30000);
        } catch (e) {
            notify((e as Error).message);
        }
    };
}

function pager(more: boolean) {
    main.insertAdjacentHTML(
        'beforeend',
        `<footer><button id="prev" ${page ? '' : 'disabled'}>Назад</button><small>Страница ${page + 1}</small><button id="next" ${more ? '' : 'disabled'}>Напред</button></footer>`,
    );
    $('#prev').onclick = () => navigate(view, op, page - 1, filter);
    $('#next').onclick = () => navigate(view, op, page + 1, filter);
}

async function players(id: number) {
    const [s, d] = await Promise.allSettled([
        data.sessions ? api('sessions', { operator: op }) : null,
        data.finance && data.sessions ? api('report', { operator: op, directory: true, limit: 21, offset: page * 20 }) : null,
    ]);
    if (id !== serial) return;
    const sessions: Json[] | undefined = s.status === 'fulfilled' ? s.value?.sessions : undefined;
    const list: Json[] | undefined = d.status === 'fulfilled' ? d.value?.players : undefined;
    main.insertAdjacentHTML(
        'beforeend',
        `<div class="card stack"><div class="between"><h2>Валидни сесии</h2><button data-go="test">Тестова сесия</button></div><p>Играчът може да е затворил играта преди изтичането на сесията.</p>
${sessions ? sessions.map((x) => `<div class="line"><b>${esc(x.player)}</b><span>${esc(names[x.game])}</span><small>До ${new Date(x.expires).toLocaleTimeString('bg')}</small></div>`).join('') || 'Няма валидни сесии.' : data.sessions ? 'Няма връзка със сесиите.' : 'За списъка с играчи рестартирай локалното демо.'}</div>
${data.finance ? `<div class="card stack"><h2>Играчи със залози</h2><p>Показан е балансът само на вътрешната сметка в тестови чипове.</p>
${list
            ? list.slice(0, 20).map((x) => `<div class="line"><div><b>${esc(x.player)}</b><small>${x.attempts} заявки за залог</small></div><span>Баланс · ${x.balance == null ? '—' : number(x.balance)}</span><button data-player="${esc(x.player)}">Виж транзакциите</button></div>`).join('') || 'Няма играчи със залози.'
            : 'Списъкът е недостъпен.'}</div>` : ''}`,
    );
    if (list) pager(list.length > 20);
}

const EVENT_LABELS: Record<string, string> = { requested: 'Заявен залог', open: 'Приет залог', rejected: 'Отказан залог', result: 'Резултат', closed: 'Приключен', cancelled: 'Отказан от играта' };

async function replay(id: string) {
    const token = ++playId;
    const screen = serial;
    const { round, events, net, verified } = await api('replay', { id });
    if (token !== playId || screen !== serial || round.operator !== op) return;
    $('#playback').hidden = false;
    const steps = $('#timeline');
    let index = 0;
    function draw() {
        steps.replaceChildren();
        for (const [i, e] of events.slice(0, index + 1).entries()) {
            const item = element('li', new Date(e.at).toLocaleTimeString('bg') + ' · ' + EVENT_LABELS[e.kind]);
            if (i === index) item.className = 'now';
            const d = e.details;
            const parts: string[] = [];
            if (d.stake != null) parts.push(d.stake + ' чипа');
            if (d.provider) parts.push(d.provider === 'internal' ? 'Вътрешен уолет' : 'Външен уолет');
            if (d.metadata?.auto) parts.push('Автоматично при ×' + d.metadata.auto);
            if (d.metadata?.room) parts.push('Стая ' + d.metadata.room + ' · рунд ' + d.metadata.round);
            if (d.metadata?.provider) parts.push('Доставчик ' + d.metadata.provider + ' · ' + d.metadata.reference);
            if (d.detail?.multiplier != null) parts.push(d.detail.multiplier ? 'Взети при ×' + d.detail.multiplier : 'Без изплащане');
            if (d.detail?.crash) parts.push('Край при ×' + d.detail.crash);
            if (d.detail?.reason) parts.push(d.detail.reason);
            if (d.paid != null) parts.push((d.action === 'refund' ? 'Върнати ' : 'Изплатени ') + d.paid + ' чипа');
            if (parts.length) item.append(element('small', parts.join(' · ')));
            steps.append(item);
        }
        const done = index === events.length - 1;
        $('#summary').textContent =
            round.operator + ' / ' + round.game + ' · ' + round.player + ' · ' + round.stake + ' чипа' +
            (done && net !== null ? ' · Нетно ' + net : '') +
            (done && verified !== null ? (verified ? ' · Сумата съвпада' : ' · Разлика в сумата') : '');
        $<HTMLButtonElement>('#step').disabled = done;
    }
    $('#step').onclick = () => {
        index++;
        draw();
    };
    $('#again').onclick = () => {
        index = 0;
        draw();
    };
    draw();
    $('#playback').scrollIntoView({ block: 'nearest' });
}

const WAGER_LABELS: Record<string, string> = { open: 'Приет', pending: 'Изчаква', loss: 'Загубен', win: 'Изплатен', refund: 'Възстановен', rejected: 'Отказан' };

function historyView() {
    const wagers: Json[] = reportData.wagers;
    main.insertAdjacentHTML(
        'beforeend',
        `<p>Залози, изплащания и счетоводни записи за ${esc(op)} · виртуални чипове</p>
${filter ? `<div class="between"><b>Играч · ${esc(filter)}</b><button data-go="history">Всички играчи</button></div>` : ''}
<div id="playback" class="card stack" hidden><h2>Повторение на рунда</h2><p id="summary"></p><ol id="timeline"></ol><div class="row"><button id="step" class="primary">Следващо</button><button id="again">Отначало</button></div></div>
<div class="stack" id="history">${wagers.length ? '' : 'Няма операции за този избор.'}</div>`,
    );
    for (const w of wagers.slice(0, 10)) {
        const item = element('article', w.player + ' · ' + (names[w.game] || w.game) + ' · ' + (w.unknown ? 'НЕПОТВЪРДЕНА' : WAGER_LABELS[w.status] || w.status));
        item.append(element('small', new Date(w.created).toLocaleString('bg') + ' · ' + walletName(w) + ' · ' + w.id));
        item.append(element('small', 'Залог ' + w.stake + ' · Изплатено ' + (w.paid ?? '—')));
        const details = element('details', '');
        details.append(element('summary', 'Счетоводни записи · ' + w.entries.length));
        for (const j of w.entries) {
            details.append(element('small', '№ ' + j.reference));
            details.append(element('small', new Date(j.created).toLocaleString('bg') + ' · ' + j.amount + ' · ' + j.source + ' → ' + j.destination + (j.balance_after === null ? '' : ' · Баланс ' + j.balance_after)));
        }
        item.append(details);
        const replayButton = element('button', 'Виж рунда');
        replayButton.onclick = () => replay(w.id).catch((e: Error) => notify(e.message));
        item.append(replayButton);
        $('#history').append(item);
    }
    pager(wagers.length > 10);
}

/** Whether an operator section may be left: asks about unsaved changes; true also forgets them. */
export function release(): boolean {
    if (dirty && !confirm('Да отхвърля ли незапазените промени за ' + op + '?')) {
        select.value = op;
        return false;
    }
    dirty = false;
    serial++;
    main.oninput = null;
    return true;
}

/** Opens an operator section (`operator`: another operator, `target`: page, `player`: transactions of one player). */
export async function navigate(next: PlatformView, operator = op, target = 0, player = '') {
    if (!release()) return;
    const id = serial;
    view = next;
    op = operator;
    page = target;
    filter = player;
    reportData = null;
    main.innerHTML = '<p>Зареждане…</p>';
    $('output').textContent = '';
    $('#crumb').textContent = 'Оператор ' + (op || '') + ' / ' + TITLES[view];
    for (const btn of document.querySelectorAll<HTMLElement>('nav button')) btn.classList.toggle('sel', btn.dataset.go === view);
    $('#operator-box').hidden = false;
    $('#refresh').hidden = false;
    try {
        const cfg = await request('GET');
        if (id !== serial) return;
        data = cfg;
        for (const g of data.games) names[g.id] = g.name || names[g.id] || g.id;
        // The real server runs no wallet yet: its sections come with it.
        for (const btn of document.querySelectorAll<HTMLElement>('nav [data-go]')) btn.hidden = (!data.finance && MONEY_VIEWS.includes(btn.dataset.go as PlatformView)) || (!data.servers && btn.dataset.go === 'servers');
        if (!op) op = data.operators[0];
        if (!data.operators.includes(op)) throw Error('Операторът не е наличен.');
        select.replaceChildren(...data.operators.map((x: string) => new Option(display(x), x)));
        select.value = op;
        $('#login').hidden = true;
        $<HTMLInputElement>('#key').value = '';
        $('#shell').hidden = false;
        $('#crumb').textContent = (GLOBAL_VIEWS.includes(view) ? 'Глобални настройки' : display(op)) + ' / ' + TITLES[view];
        if (data.finance && ['wallet', 'history', 'providers'].includes(view)) {
            try {
                const result = await api('report', { operator: op, limit: 11, offset: page * 10, player: filter || undefined });
                if (id !== serial) return;
                reportData = result;
            } catch (e) {
                if (id !== serial) return;
                notify((e as Error).message);
            }
        }
        main.innerHTML = `<div class="between"><h1>${TITLES[view]}</h1>${GLOBAL_VIEWS.includes(view) ? tag('Всички оператори', 'good') : tag(display(op))}</div>`;
        if (!reportData && (MONEY_VIEWS.includes(view) || (data.finance && view === 'providers'))) main.insertAdjacentHTML('beforeend', '<p>Финансовите данни са недостъпни.</p>');
        window.scrollTo(0, 0);
        switch (view) {
            case 'home':
                await home(id);
                break;
            case 'operators':
                operatorsView();
                break;
            case 'games':
                settings();
                break;
            case 'players':
                await players(id);
                break;
            case 'wallet':
                wallet();
                break;
            case 'history':
                if (reportData) historyView();
                break;
            case 'providers':
                providers();
                break;
            case 'bots':
                await botSettings(id);
                break;
            case 'roster':
                await roster(id);
                break;
            case 'servers':
                await serversView(main, () => id === serial && main.isConnected && view === 'servers');
                break;
            case 'test':
                preview();
        }
    } catch (e) {
        if (id === serial) {
            main.textContent = (e as Error).message;
            notify((e as Error).message);
        }
    }
}

/** The platform sections of the global settings; the others belong to the selected operator. */
export const GLOBAL_VIEWS: PlatformView[] = ['home', 'operators', 'roster', 'servers'];
/** The sections that need the wallet (`finance` of GET /v1/networks). */
const MONEY_VIEWS: PlatformView[] = ['wallet', 'history'];
export const OPERATOR_VIEWS: PlatformView[] = ['games', 'bots', 'players', 'wallet', 'history', 'providers', 'test'];

/** Menu buttons of platform sections (`data-go`). */
export function navButtons(views: PlatformView[]): string {
    return views.map((k) => `<button type="button" data-go="${k}">${viewIcon(k)}${TITLES[k]}</button>`).join('');
}

/** The operator chosen in the menu. */
export function currentOperator(): string {
    return op;
}

/** What the signed-in account may see (GET /v1/me). */
export interface Access {
    global: boolean;
    operators: string[];
}

let opener: (operator: string) => void = (operator) => void navigate('games', operator);

/** Opens an operator from the global sections: the shell shows its settings. */
function openOperator(operator: string) {
    opener(operator);
}

/**
 * Wires the operator sections: login, the operator choice, refresh, links inside them. `api` = '/v1/'. A signed-in
 * Supabase admin (the site's own domain: admin.gamuko.com) goes straight in, the platform checks the account's token;
 * otherwise (the local demo) the form asks for the admin key.
 */
export function startPlatform(api: string, shell: {
    main: HTMLElement;
    onOpen(): void;
    /** Signed in: what the account may see (the shell hides the global sections from an operator's admin). */
    onAccess(access: Access): void;
    /** An operator chosen in a global section or in the menu; true if the shell shows it (a settings section is open). */
    onOperator(operator: string, chosen: boolean): boolean;
}) {
    useApi(api);
    main = shell.main;
    select = $<HTMLSelectElement>('#operator');
    opener = (operator) => {
        op = operator;
        select.value = operator;
        if (!shell.onOperator(operator, false)) void navigate('games', operator);
    };
    /** After the sign-in: the account's access, then the main admins' overview or the operator's own sections. */
    async function enter(): Promise<boolean> {
        try {
            const access: Access = await apiRequest('GET', 'me');
            shell.onAccess(access);
            shell.onOpen();
            await navigate(access.global ? 'home' : 'games', access.operators[0]);
        } catch {
            return false;
        }
        return !$('#shell').hidden;
    }
    void (async () => {
        const account = await supabaseAccount().catch(() => null);
        if (account) {
            signInWithToken(supabaseAccessToken);
            if (await enter()) return;
            signOutOfApi(); // the platform did not take the account: the key still works
        }
        $('#login').hidden = false;
    })();
    $<HTMLFormElement>('#login').onsubmit = (e) => {
        e.preventDefault();
        signInWithKey($<HTMLInputElement>('#key').value);
        void enter();
    };
    select.onchange = () => {
        const chosen = select.value;
        if (!release()) return;
        op = chosen;
        // From a global section: the operator's own settings; from one of its sections: the same section for it.
        if (shell.onOperator(chosen, !GLOBAL_VIEWS.includes(view))) return;
        void navigate(view, chosen);
    };
    $('#shell').addEventListener('click', (e) => {
        const btn = (e.target as HTMLElement).closest<HTMLElement>('button');
        if (btn?.dataset.go) {
            shell.onOpen();
            void navigate(btn.dataset.go as PlatformView);
        }
        if (btn?.dataset.player) void navigate('history', op, 0, btn.dataset.player);
    });
    $('#refresh').onclick = () => void navigate(view, op, page, filter);
    $('#exit').onclick = () => location.reload();
    window.addEventListener('beforeunload', (e) => {
        if (dirty) {
            e.preventDefault();
            e.returnValue = true;
        }
    });
}
