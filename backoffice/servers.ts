/**
 * Section „Сървъри“ (main admins): the machines with the instances of the game servers on them (server/dispatcher/fleet.mjs),
 * how full they are, and another machine at a chosen place with one order (Hetzner Cloud; the token is entered here once
 * and stays on our server). It is asked again every few seconds while it is open.
 */
import { ApiError, apiRequest } from './api';
import { button, el, field, form, notify } from './ui';

interface Instance { id: string; version: string; started: number; people: number; load: number; memory: number; state: 'active' | 'drain' | 'starting'; busy: boolean }
interface Machine { id: string; name: string; main: boolean; type: string; price: string; capacity: number; stopping: boolean; created: number; instances: Instance[] }
interface Place { id: string; name: string; types: { id: string; cores: number; memory: number; price: string }[] }
interface Fleet { machines: Machine[]; connected: boolean; domain: string; zone: { servers: string[]; ready: boolean } | null; locations: Place[] | null }

const REFRESH_MS = 5000;
const STATES = { active: ['Приема играчи', 'good'], drain: ['Довършва игрите', 'warn'], starting: ['Тръгва', ''] } as const;
const MESSAGES: Record<number, string> = {
    403: 'Hetzner отказа достъп. Провери токена.', 409: 'Не става сега: поне един сървър трябва да приема играчи, а цената да е същата. Обнови и опитай пак.',
    412: 'Първо свържи Hetzner и домейна.', 502: 'Hetzner не прие заявката. Опитай друга машина или по-късно.',
};
const tag = (text: string, css = '') => el('span', text, 'tag ' + css);
const percent = (part: number) => Math.round(part * 100) + '%';

async function ask(path: string, body: unknown, done: string): Promise<boolean> {
    try {
        await apiRequest('POST', path, body);
        notify(done);
        return true;
    } catch (error) {
        notify((error instanceof ApiError && MESSAGES[error.status]) || 'Услугата не отговаря. Опитай отново.');
        return false;
    }
}

function instanceLine({ version, started, people, load, memory, state, busy }: Instance) {
    const line = el('div', '', 'line');
    const name = el('div');
    name.append(el('b', 'Версия ' + version), el('small', 'от ' + new Date(started).toLocaleString('bg-BG', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })));
    const now = el('div', '', 'row');
    const [text, css] = STATES[state];
    now.append(tag(text, css), ...(busy && state === 'active' ? [tag('Натоварен', 'warn')] : []));
    line.append(name, now, el('small', `${people} играчи · процесор ${percent(load)} · памет ${percent(memory)}`));
    return line;
}

function machineCard(machine: Machine, last: boolean, refresh: () => void) {
    const { id, name, main, type, price, capacity, stopping, instances } = machine;
    const card = el('div', '', 'card stack');
    card.dataset.machine = id;
    const head = el('div', '', 'between');
    const title = el('div');
    title.append(el('h2', name), el('small', main ? 'Тук са и входът, настройките и ботовете' : `${type} · ${price} € на месец · ${id}`));
    const limit = button(`До ${capacity} играчи`, () => {
        const input = el('input');
        Object.assign(input, { type: 'number', min: '1', max: '100000', required: true, value: String(capacity) });
        form('Колко играчи побира', [field('Над 90% от тях новите отиват на друг сървър', input)], () => void ask('servers/capacity', { id, capacity: Number(input.value) }, 'Записано.').then(refresh));
    });
    const actions = el('div', '', 'row');
    actions.append(limit);
    if (stopping) actions.append(button('Върни в употреба', () => void ask('servers/stop', { id, stopping: false }, 'Сървърът пак приема играчи.').then(refresh)));
    else if (!main) {
        const stop = button('Спри', () => {
            if (confirm(`Да се спре ли ${name}? Играещите ще довършат, после машината се изтрива и не се плаща повече.`)) void ask('servers/stop', { id, stopping: true }, 'Сървърът се освобождава.').then(refresh);
        });
        stop.disabled = last;
        actions.append(stop);
    }
    head.append(title, actions);
    card.append(head);
    if (stopping) card.append(el('p', 'Спира се: изчаква последния играч, после се изтрива.'));
    if (instances.length) card.append(...instances.map(instanceLine));
    else card.append(el('p', main ? 'Няма инстанция в момента.' : Date.now() - machine.created < 1_800_000 ? 'Машината се подготвя. Отнема около 5–10 минути.' : 'Не отговаря.'));
    return card;
}

function connectCard(refresh: () => void) {
    const card = el('form', '', 'card stack');
    const token = el('input');
    Object.assign(token, { type: 'password', autocomplete: 'off', required: true, pattern: '\\s*\\w{40,128}\\s*' });
    const send = el('button', 'Свържи', 'primary');
    card.append(el('h2', 'Нови сървъри от Hetzner'), el('p', 'В console.hetzner.cloud отвори проекта → Security → API tokens → Generate (Read & Write) и постави токена тук. Пази се само на нашия сървър.'), field('API токен', token), send);
    card.onsubmit = (event) => {
        event.preventDefault();
        void ask('servers/token', { token: token.value.trim() }, 'Hetzner е свързан.').then(refresh);
    };
    return card;
}

function domainCard({ domain, zone }: Fleet) {
    const card = el('div', '', 'card stack');
    card.append(el('h2', 'Домейн за новите сървъри'), el('p', `Веднъж, в DNS на gamuko.com (GoDaddy), добави NS записи с име „${domain.split('.')[0]}“ към:`));
    const list = el('div', '', 'stack');
    for (const server of zone!.servers) list.append(el('b', server));
    card.append(list, el('small', 'Докато не са готови, нов сървър не може да се поръча. Проверката на Hetzner може да отнеме до няколко часа.'));
    return card;
}

function orderCard(locations: Place[], refresh: () => void) {
    const card = el('form', '', 'card stack');
    const place = el('select');
    const type = el('select');
    for (const { id, name } of locations) place.add(new Option(name, id));
    const offers = () => locations.find((l) => l.id === place.value)!.types;
    const fill = () => type.replaceChildren(...offers().map((t) => new Option(`${t.cores} ядра · ${t.memory} GB · ${t.price} € на месец`, t.id)));
    place.onchange = fill;
    fill();
    const send = el('button', 'Добави сървър', 'primary');
    card.append(el('h2', 'Нов сървър'), field('Място', place), field('Машина', type), send);
    card.onsubmit = (event) => {
        event.preventDefault();
        const chosen = offers().find((t) => t.id === type.value)!;
        if (!confirm(`Hetzner ще започне да таксува ${chosen.price} € на месец за ${place.selectedOptions[0].text}. Да се поръча ли?`)) return;
        send.disabled = true;
        void ask('servers', { location: place.value, type: type.value, price: chosen.price }, 'Поръчан е. Ще приеме играчи след около 5–10 минути.').then(refresh);
    };
    return card;
}

/** Fills `main` after its heading; `open()` is false once another section is shown. */
export async function serversView(main: HTMLElement, open: () => boolean) {
    const machines = el('div', '', 'stack');
    const more = el('div', '', 'stack');
    main.append(el('p', 'Новата версия тръгва до старата. Играещите довършват на старата, следващата им игра е на новата, а празната се спира сама.'), machines, more);
    let shown = '';
    const load = async () => {
        const fleet = await apiRequest<Fleet>('GET', 'servers');
        if (!open()) return;
        const working = fleet.machines.filter((m) => !m.stopping && m.instances.some((i) => i.state === 'active'));
        machines.replaceChildren(...fleet.machines.map((m) => machineCard(m, working.length === 1 && working[0].id === m.id, refresh)));
        // the forms stay as they are while somebody fills them in
        const kind = JSON.stringify([fleet.connected, fleet.zone, fleet.locations]);
        if (kind === shown) return;
        shown = kind;
        more.replaceChildren(!fleet.connected ? connectCard(refresh) : !fleet.zone || !fleet.locations ? el('p', 'Hetzner не отговаря в момента.')
            : !fleet.zone.ready ? domainCard(fleet) : orderCard(fleet.locations, refresh));
    };
    const refresh = () => {
        shown = '';
        void load().catch(() => notify('Услугата не отговаря. Опитай отново.'));
    };
    await load();
    const timer = setInterval(() => (open() ? document.hidden || void load().catch(() => undefined) : clearInterval(timer)), REFRESH_MS);
}
