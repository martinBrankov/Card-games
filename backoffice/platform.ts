/**
 * The operator sections of the backoffice (Обзор, Оператори, Игри и групи, Ботове, Играчи, Уолет, Транзакции,
 * Интеграции, Ограничения, Тестова сесия). They talk to the platform's policy service (`server/platform/policy.mjs`,
 * `/v1/…` with the admin key), so they work only where the platform serves the backoffice (locally on 127.0.0.1:9120,
 * later on the own server). Rendered into the shared `main` of the shell; the shell owns the site sections.
 */
import { notify } from './ui';
import { supabaseAccessToken, supabaseAccount } from '../shared/supabaseAuth';

export const TITLES = {
    home: 'Обзор',
    operators: 'Оператори',
    games: 'Игри и групи',
    bots: 'Ботове',
    players: 'Играчи',
    wallet: 'Уолет',
    history: 'Транзакции',
    providers: 'Интеграции',
    blocks: 'Ограничения',
    test: 'Тестова сесия',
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
    blocks: 'M12 2l9 4v6q-1 6 -9 10Q4 18 3 12V6z M8 12h8',
    test: 'M6 3l14 9L6 21z',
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
    belot: 'Белот', chess: 'Шах', flight: 'Полет', associations: 'Съзвучия', roulette: 'Рулетка', slots: 'Слотове',
};
const vendor: Record<string, string> = { roulette: 'Alpha', slots: 'Beta' };
const esc = (v: unknown) => String(v).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const tag = (text: string, cls = '') => `<span class="tag ${cls}">${esc(text)}</span>`;
const number = (n: unknown) => Number(n).toLocaleString('bg-BG');

let base = '/v1/';
let main: HTMLElement;
let select: HTMLSelectElement;
let key = '';
/** On the site's own domain: the Supabase admin's access token for every request instead of the admin key. */
let token: (() => Promise<string | null>) | null = null;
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
    const bearer = token ? (await token()) ?? '' : key;
    const res = await fetch(base + path, {
        method,
        headers: { authorization: 'Bearer ' + bearer, 'content-type': 'application/json' },
        body: JSON.stringify(body),
    });
    if (!res.ok) {
        const messages: Record<number, string> = {
            401: 'Невалиден ключ.',
            403: 'Достъпът е отказан.',
            409: path === 'operators' ? 'Името или кодът вече се използва или е запазен.' : 'Настройките са променени. Обнови страницата и опитай отново.',
            400: 'Провери въведените данни.',
        };
        throw Error(messages[res.status] || 'Услугата не отговаря. Опитай отново.');
    }
    return res.json();
}
const api = (name: string, body: unknown) => request('POST', body, name);
const games = (): Json[] => data.games.filter((g: Json) => g.online);
const display = (id: string) => (Object.hasOwn(data.operatorNames || {}, id) ? data.operatorNames[id] : 'Оператор ' + id);
const catalog = (): Json[] => [...data.games].sort((a: Json, b: Json) => Number(b.online) - Number(a.online));
const supported = (g: Json) => ['chess', 'belot', 'associations'].includes(g.id);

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

function operatorsView() {
    main.insertAdjacentHTML(
        'beforeend',
        `<form id="newOp" class="card stack">
      <h2>Нов оператор</h2><p>Новият оператор започва без разрешени игри, ботове или залози.</p>
      <div class="row"><label>Име<input name="name" required maxlength="64" placeholder="Име на платформата"></label>
      <label>Код<input name="code" placeholder="Автоматичен" maxlength="48" pattern="[a-zA-Z0-9][a-zA-Z0-9_\\-]*"></label>
      <button class="primary">Създай оператор</button></div><small>За код използвай латиница, цифри, тире или долна черта.</small></form>
      <div class="card stack"><h2>Оператори · ${data.operators.length}</h2>${data.operators.map((id: string) => `<div class="line"><b>${esc(display(id))}</b><small>Код · ${esc(id)}</small><button data-open="${esc(id)}">Управлявай →</button></div>`).join('')}</div>`,
    );
    for (const b of main.querySelectorAll<HTMLElement>('[data-open]')) b.onclick = () => navigate('home', b.dataset.open);
    const form = $<HTMLFormElement>('#newOp');
    form.onsubmit = async (e) => {
        e.preventDefault();
        $('#shell').inert = true;
        try {
            const values = new FormData(form);
            const created = await api('operators', { name: String(values.get('name')).trim(), id: String(values.get('code')).trim() });
            await navigate('home', created.id);
            const box = element('div', '');
            box.className = 'card stack';
            box.innerHTML = '<h2>Операторът е създаден</h2><p>Запази API ключа на сигурно място. Показва се само веднъж. Използвай го само от сървъра на оператора.</p><input aria-label="API ключ" readonly><div class="row"><button id="copyKey">Копирай ключа</button><button id="dismiss">Запазих ключа</button></div>';
            main.prepend(box);
            const field = box.querySelector('input')!;
            field.value = created.key;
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
        } catch (e) {
            notify((e as Error).message);
        } finally {
            $('#shell').inert = false;
        }
    };
}

const row = (g: Json, id = op) => data.rows.find((r: Json) => r.game === g.id && r.operator === id);
const blocked = (category: string, id = op) => data.blocks.some((b: Json) => b.operator === id && b.category === category);
const reason = (g: Json, id = op) =>
    g.hidden ? 'Спряна глобално' : blocked('*', id) ? 'Спрян оператор' : blocked(g.category, id) ? 'Спряна категория' : !row(g, id) ? 'Изключена' : '';
const poolText = (g: Json) => {
    if (vendor[g.id]) return 'Чрез ' + vendor[g.id];
    const pool = row(g)?.pool;
    if (!pool) return 'Само ' + op;
    const peers = data.operators.filter((id: string) => id !== op && !reason(g, id) && row(g, id)?.pool === pool);
    return pool + (peers.length ? ' · заедно с ' + peers.join(', ') : ' · без други оператори');
};
const GAME_ICONS: Record<string, string> = { chess: '♞', belot: '♠', flight: '✈', associations: '◎', roulette: '◉', slots: '⁂' };
const gameTitle = (g: Json) =>
    `<div class="row"><span class="icon">${GAME_ICONS[g.id] || '◆'}</span><div><b>${esc(names[g.id] || g.id)}</b><small>${esc(g.label)} · ${esc(g.id)}</small></div></div>`;
const route = () => reportData?.routes.find((x: Json) => x.operator === op);
const walletName = (w: Json) => (w.provider === 'internal' ? 'Вътрешен' : 'Външен симулатор');
const stat = (k: PlatformView, label: string, value: string, hint: string) =>
    `<div class="card stat"><div class="between"><small>${label}</small>${viewIcon(k)}</div><b>${esc(value)}</b><small>${esc(hint)}</small></div>`;

function home() {
    const list = games();
    const enabled = list.filter((g) => !reason(g));
    const w = route();
    const r = reportData?.reconciliation;
    return `<div class="stats">${stat('games', 'Достъпни игри', enabled.length + ' / ' + list.length, data.games.length + ' игри в каталога')}${stat('wallet', 'Уолет', w ? walletName(w) : '—', w ? (w.enabled ? 'Приема залози' : 'Залозите са спрени') : 'Няма данни')}${stat('history', 'Заложени чипове', r ? number(r.staked) : '—', 'Приключени залози')}${stat('history', 'Изплатени чипове', r ? number(r.paid) : '—', 'Приключени залози')}</div>
<div class="card"><div class="between"><h2>Достъп до игри</h2><button data-go="games">Управлявай игрите →</button></div>
<p>Кои игри виждат играчите на ${esc(op)} и с кого могат да играят.</p><br>
${list.map((g) => `<div class="line" data-entry="${esc(g.id)}">${gameTitle(g)}<div>${tag(reason(g) || 'Разрешена', reason(g) ? '' : 'good')}</div><small>${esc(reason(g) ? '—' : poolText(g))}</small></div>`).join('')}</div>
${r ? `<div class="card between"><div><h2>Финансова проверка</h2><p>Разлики в баланси · ${r.balance_mismatches} &nbsp; В резерви · ${r.escrow_mismatches} &nbsp; Непотвърдени · ${r.unknown} &nbsp; Просрочени · ${r.overdue}</p></div><button data-go="history">Виж транзакциите</button></div>` : ''}`;
}

const saveBar = () => `<footer class="card save"><small id="pending">Няма промени</small><button class="primary" id="save" disabled>Запази промените</button></footer>`;

function settings() {
    const list = view === 'blocks' ? catalog() : games();
    if (view === 'blocks') {
        const categories = new Map<string, string>([['*', 'Всички игри'], ...list.map((g): [string, string] => [g.category, g.label])]);
        main.insertAdjacentHTML(
            'beforeend',
            `<p>Забраната има предимство пред разрешенията за отделни игри. След премахването ѝ предишните настройки се запазват.</p><div class="card">${Array.from(
                categories,
                ([id, label]) =>
                    `<div class="line"><b>${esc(label)}</b><small>${esc(list.filter((g) => id === '*' || g.category === id).map((g) => names[g.id]).join(', '))}</small><label><input type="checkbox" data-block="${esc(id)}" ${blocked(id) ? 'checked' : ''}>Забрани за ${esc(op)}</label></div>`,
            ).join('')}</div>${saveBar()}`,
        );
    } else {
        main.insertAdjacentHTML(
            'beforeend',
            `<p>Отметни игрите за ${esc(op)}. За обща маса въведи същата група при всеки участващ оператор за същата игра. Празното поле означава отделни маси.</p>
<div class="card">${list
                .map(
                    (g) => `<div class="line" data-entry="${esc(g.id)}" data-game="${esc(g.id)}">${gameTitle(g)}<div><label><input type="checkbox" ${row(g) ? 'checked' : ''}>Разреши</label><small>${esc(reason(g) === 'Изключена' ? '' : reason(g))}</small></div>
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
            let rows = data.rows;
            let blocks = data.blocks;
            if (view === 'blocks') {
                const controls = [...main.querySelectorAll<HTMLInputElement>('[data-block]')];
                blocks = blocks.filter((b: Json) => b.operator !== op || !controls.some((c) => c.dataset.block === b.category));
                for (const c of controls) if (c.checked) blocks.push({ operator: op, category: c.dataset.block });
            } else {
                rows = rows.filter((r: Json) => r.operator !== op || !list.some((g) => g.id === r.game));
                for (const line of main.querySelectorAll<HTMLElement>('[data-game]')) {
                    if (!line.querySelector<HTMLInputElement>('input')!.checked) continue;
                    const pool = line.querySelector<HTMLInputElement>('[type=text]')?.value.trim() || '';
                    if (!/^[a-zA-Z0-9_-]{0,48}$/.test(pool)) throw Error('За групите използвай латиница, цифри, тире или долна черта.');
                    rows.push({ operator: op, game: line.dataset.game, pool });
                }
            }
            await request('PUT', { version: data.version, rows, blocks });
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
<div class="between"><b>Разплащания · ${w ? walletName(w) : 'Няма данни'}</b><button data-go="wallet">Настройки на уолета</button></div></div>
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
    const { settings: rules } = await api('bots', { operator: op });
    if (id !== serial) return;
    main.insertAdjacentHTML(
        'beforeend',
        `<div class="card stack"><h2>Попълване на свободни места</h2>
      <p>Първо търсим хора. След изчакването добавяме участници с име и обозначение „Бот“. При спиране ботовете довършват започнатите партии.</p>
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
        <p>${BOT_HINTS[g.id]}</p>
        <div class="between"><label>Изчакване в секунди <input class="bot-wait" type="number" min="1" max="60" required value="${rule.delay}"></label>
        <div class="row"><button class="delay" disabled>Запази времето</button><button class="toggle ${rule.enabled ? '' : 'primary'}" ${reason(g) && !rule.enabled ? 'disabled' : ''}>${rule.enabled ? 'Спри' : 'Пусни'} ботовете</button></div></div>
        ${reason(g) ? '<small>Играта е недостъпна. Провери „Игри и групи“ и „Ограничения“.</small>' : ''}`;
        main.append(card);
        const input = card.querySelector('input')!;
        const delay = card.querySelector<HTMLButtonElement>('.delay')!;
        input.oninput = () => {
            dirty = true;
            delay.disabled = false;
            for (const other of main.querySelectorAll<HTMLElement>('[data-bot]')) if (other !== card) other.inert = true;
        };
        const apply = (enabled: boolean) => {
            if (!input.reportValidity()) return;
            save(() => api('bots', { operator: op, game: g.id, version: rule.version, enabled, delay: input.valueAsNumber }));
        };
        delay.onclick = () => apply(!!rule.enabled);
        card.querySelector<HTMLButtonElement>('.toggle')!.onclick = () => apply(!rule.enabled);
    }
    otherGames(catalog().filter((g) => !g.online || !supported(g)));
    filters();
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
<div class="card stack"><h2>Играчи със залози</h2><p>Показан е балансът само на вътрешната сметка в тестови чипове.</p>
${list
            ? list.slice(0, 20).map((x) => `<div class="line"><div><b>${esc(x.player)}</b><small>${x.attempts} заявки за залог</small></div><span>Баланс · ${x.balance == null ? '—' : number(x.balance)}</span><button data-player="${esc(x.player)}">Виж транзакциите</button></div>`).join('') || 'Няма играчи със залози.'
            : 'Списъкът е недостъпен.'}</div>`,
    );
    if (list) pager(list.length > 20);
}

const EVENT_LABELS: Record<string, string> = { requested: 'Заявен залог', open: 'Приет залог', rejected: 'Отказан залог', result: 'Резултат', closed: 'Приключен' };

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
        if (!op) op = data.operators[0];
        if (!data.operators.includes(op)) throw Error('Операторът не е наличен.');
        select.replaceChildren(...data.operators.map((x: string) => new Option(display(x), x)));
        select.value = op;
        $('#login').hidden = true;
        $<HTMLInputElement>('#key').value = '';
        $('#shell').hidden = false;
        $('#crumb').textContent = display(op) + ' / ' + TITLES[view];
        if (data.finance && ['home', 'wallet', 'history', 'providers'].includes(view)) {
            try {
                const result = await api('report', { operator: op, limit: 11, offset: page * 10, player: filter || undefined });
                if (id !== serial) return;
                reportData = result;
            } catch (e) {
                if (id !== serial) return;
                notify((e as Error).message);
            }
        }
        main.innerHTML = `<div class="between"><h1>${view === 'home' ? esc(display(op)) : TITLES[view]}</h1>${blocked('*') ? tag('Всички игри са спрени', 'warn') : view === 'home' ? tag('Операторът е включен', 'good') : ''}</div>`;
        if (!reportData && ['home', 'wallet', 'history', 'providers'].includes(view)) main.insertAdjacentHTML('beforeend', '<p>Финансовите данни са недостъпни.</p>');
        window.scrollTo(0, 0);
        switch (view) {
            case 'home':
                main.insertAdjacentHTML('beforeend', home());
                otherGames(catalog().filter((g) => !g.online));
                filters();
                break;
            case 'operators':
                operatorsView();
                break;
            case 'games':
            case 'blocks':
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

/** Menu buttons of the operator sections (`data-go`). */
export function navButtons(): string {
    return Object.entries(TITLES).map(([k, v]) => `<button type="button" data-go="${k}">${viewIcon(k as PlatformView)}${v}</button>`).join('');
}

/**
 * Wires the operator sections: login, the operator choice, refresh, links inside them. `api` = '/v1/'. A signed-in
 * Supabase admin (the site's own domain: admin.gamuko.com) goes straight in, the platform checks the account's token;
 * otherwise (the local demo) the form asks for the admin key.
 */
export function startPlatform(api: string, shell: { main: HTMLElement; onOpen(): void }) {
    base = api;
    main = shell.main;
    select = $<HTMLSelectElement>('#operator');
    void (async () => {
        const account = await supabaseAccount().catch(() => null);
        if (account?.admin) {
            token = supabaseAccessToken;
            shell.onOpen();
            await navigate('home');
            if (!$('#shell').hidden) return;
            token = null; // the platform did not take the account: the key still works
        }
        $('#login').hidden = false;
    })();
    $<HTMLFormElement>('#login').onsubmit = (e) => {
        e.preventDefault();
        token = null;
        key = $<HTMLInputElement>('#key').value;
        shell.onOpen();
        void navigate('home');
    };
    select.onchange = () => void navigate(view, select.value);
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
