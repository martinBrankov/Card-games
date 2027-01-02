/**
 * Section „Флагове“ of the backoffice: every feature flag of `shared/flags.ts` with its value for all games and
 * everyone, and explicit values per lobby category, per game and per group of players; the groups themselves
 * (lobby usernames). In the global settings also per operator (the outer limit of every operator's flags); in an
 * operator's settings what the global flags switch off for it is shown and cannot be switched on. Edits the draft
 * through `change`, like the lobby sections; „Публикувай“ saves it through our server.
 */
import {
    FEATURE_IDS, FEATURES, ID_PATTERN, MAX_GROUP_NAME, MAX_MEMBERS, memberKey, memberName, validMember,
    type FeatureId, type FlagRule, type FlagsConfig,
} from '../shared/flags';
import { GAMES } from '@app/core/game/catalog';
import { button, el, field, form, modal } from './ui';

/** Something a flag can have its own value for: a lobby category or a game. */
export interface Named {
    id: string;
    name: string;
}

/** What the section needs from the page: the draft, the way to change it (undo, draft, render), the categories and games. */
export interface FlagsTab {
    flags: FlagsConfig;
    change(edit: () => void): void;
    categories: Named[];
    games: Named[];
    /** The global settings: the operators, for exceptions per operator. */
    operators?: Named[];
    /** An operator's settings: the global flags as they apply to it (shared/flags.ts `forOperator`). */
    limit?: FlagsConfig;
}

/** Names for `describe`: categories and games by id. */
export interface Names {
    categories: Named[];
    games: Named[];
    operators?: Named[];
}

const LATIN: Record<string, string> = {
    а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o',
    п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sht', ъ: 'a', ь: 'y', ю: 'yu', я: 'ya',
};

/**
 * Adds the flags of FEATURES that the file does not have yet, so each can be edited: with their defaults, and in the
 * global settings on, because a limit nobody set limits nothing (shared/flags.ts `isOn`).
 */
export function withEveryFlag(flags: FlagsConfig, global = false): FlagsConfig {
    for (const id of FEATURE_IDS) if (!Object.hasOwn(flags.flags, id)) flags.flags[id] = { all: global || FEATURES[id].default, groups: {}, categories: {}, games: {} };
    return flags;
}

/** A readable, unique id from a group's name (Latin letters, digits, dashes). */
function groupId(name: string, taken: string[]): string {
    const slug = [...name.toLowerCase()].map(c => LATIN[c] ?? c).join('')
        .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) || 'group';
    let id = slug;
    for (let i = 2; taken.includes(id); i++) id = slug + '-' + i;
    return ID_PATTERN.test(id) ? id : 'group-' + Date.now().toString(36);
}

/** Names typed in the members box: one per line (commas and spaces also separate). */
function splitMembers(text: string): string[] {
    return text.split(/[\s,;]+/).map(memberName).filter(Boolean);
}

const state = (on: boolean) => (on ? 'включен' : 'спрян');
const nameOf = (list: Named[], id: string) => list.find(x => x.id === id)?.name ?? id;

/** One line about a flag: its value for all, then every explicit value („Спрян за: категория Деца, Шах, група VIP“). */
export function describe(flags: FlagsConfig, rule: FlagRule, names: Names): string {
    const parts = ['За всички: ' + state(rule.all)];
    for (const on of [false, true]) {
        const pick = (values: Record<string, boolean>) => Object.keys(values).filter(k => values[k] === on);
        const targets = [
            ...pick(rule.categories).map(c => 'категория ' + nameOf(names.categories, c)),
            ...pick(rule.games).map(g => nameOf(names.games, g)),
            ...pick(rule.groups).map(g => 'група ' + (flags.groups[g]?.name ?? g)),
            ...pick(rule.operators ?? {}).map(o => 'оператор ' + nameOf(names.operators ?? [], o)),
        ];
        if (targets.length) parts.push((on ? 'Включен за: ' : 'Спрян за: ') + targets.join(', '));
    }
    return parts.join(' · ');
}

/** A line per known flag for the publish dialog: „Google реклами · За всички: включен · Спрян за: категория Деца.“ */
export function flagLines(flags: FlagsConfig, names: Names): string[] {
    return FEATURE_IDS.map(id => FEATURES[id].name + ' · ' + describe(flags, flags.flags[id], names) + '.');
}

/** A select „<inherit>“ / Включен / Спрян for an explicit value (undefined = none). */
export function choice(name: string, value: boolean | undefined, inherit = 'Както за всички') {
    const select = el('select');
    select.name = name;
    select.add(new Option(inherit, ''));
    select.add(new Option('Включен', 'on'));
    select.add(new Option('Спрян', 'off'));
    select.value = value === undefined ? '' : value ? 'on' : 'off';
    return select;
}

/** Writes a select of `choice` into `values` (empty = no explicit value). */
export function store(values: Record<string, boolean>, key: string, select: HTMLSelectElement) {
    if (select.value) values[key] = select.value === 'on';
    else delete values[key];
}

/** The rows of the tab, into `list`. */
export function renderFlags(list: HTMLElement, tab: FlagsTab) {
    const { flags } = tab;
    for (const id of FEATURE_IDS) {
        const rule = flags.flags[id];
        const info = FEATURES[id];
        const row = el('div', '', 'item');
        const text = button('', () => editFlag(tab, id), 'info');
        const label = el('span', info.name);
        label.append(el('small', info.description), el('em', describe(flags, rule, tab)));
        // In an operator's settings: what the global flags decide for it comes first and cannot be undone here.
        const limit = tab.limit?.flags[id];
        const off = limit ? !limit.all && !Object.values({ ...limit.groups, ...limit.categories, ...limit.games }).some(Boolean) : false;
        if (limit && !off && Object.keys({ ...limit.groups, ...limit.categories, ...limit.games }).length) {
            label.append(el('em', 'Глобално: ' + describe(tab.limit!, limit, tab)));
        }
        text.append(label);
        row.dataset.flag = id;
        if (off) {
            label.append(el('em', 'Спрян глобално за този оператор'));
            row.append(text, el('span', 'Спрян глобално', 'tag warn'));
            list.append(row);
            continue;
        }
        const all = button(rule.all ? 'Включен' : 'Спрян', () => tab.change(() => { rule.all = !rule.all; }), rule.all ? 'switch on' : 'switch');
        all.setAttribute('role', 'switch');
        all.setAttribute('aria-checked', String(rule.all));
        all.setAttribute('aria-label', info.name + ' за всички');
        row.append(text, all, button('Настройки', () => editFlag(tab, id), 'edit'));
        list.append(row);
    }
    const head = el('div', '', 'item head');
    head.append(el('h2', 'Групи потребители'), button('+ Нова група', () => editGroup(tab, null)));
    list.append(head);
    const ids = Object.keys(flags.groups);
    if (!ids.length) list.append(el('p', 'Още няма групи. Групата е списък с потребителски имена от лобито; флаговете могат да имат различна стойност за нея.', 'item'));
    for (const id of ids) {
        const group = flags.groups[id];
        const row = el('div', '', 'item');
        row.dataset.group = id;
        const text = button('', () => editGroup(tab, id), 'info');
        const label = el('span', group.name);
        const shown = group.members.slice(0, 6).join(', ') + (group.members.length > 6 ? '…' : '');
        label.append(el('small', group.members.length + ' ' + (group.members.length === 1 ? 'играч' : 'играчи') + (shown ? ': ' + shown : '')));
        text.append(label);
        row.append(text, button('Редакция', () => editGroup(tab, id), 'edit'));
        list.append(row);
    }
}

/** A part of the flag dialog that folds: open when it has explicit values. */
function part(title: string, count: number, body: HTMLElement[]) {
    const details = el('details', '', 'part');
    details.open = count > 0;
    details.append(el('summary', title + (count ? ' · ' + count : '')), ...body);
    return details;
}

/** The explicit games of the dialog: a row per game (value, ✕) and „Добави игра…“. */
function gamePicker(tab: FlagsTab, values: Record<string, boolean>) {
    const rows = el('div', '', 'overrides');
    const add = el('select');
    add.setAttribute('aria-label', 'Добави игра');
    const row = (game: string, on: boolean) => {
        const line = el('div', '', 'override');
        line.dataset.game = game;
        const select = choice(game, on, 'Както за категорията');
        select.setAttribute('aria-label', nameOf(tab.games, game));
        line.append(el('span', nameOf(tab.games, game)), select, button('✕', () => { line.remove(); fill(); }, 'remove'));
        rows.append(line);
    };
    const fill = () => {
        const used = new Set([...rows.querySelectorAll<HTMLElement>('[data-game]')].map(r => r.dataset.game));
        add.replaceChildren(new Option('Добави игра…', ''), ...tab.games.filter(g => !used.has(g.id)).map(g => new Option(g.name, g.id)));
    };
    for (const [game, on] of Object.entries(values)) row(game, on);
    fill();
    // A game added here is usually to be switched off (no ads in it); the select can turn it on.
    add.onchange = () => { if (add.value) { row(add.value, false); fill(); } };
    return { rows, add, read: () => Object.fromEntries([...rows.querySelectorAll<HTMLElement>('[data-game]')].flatMap(line => {
        const value = line.querySelector('select')!.value;
        return value ? [[line.dataset.game!, value === 'on']] : [];
    })) as Record<string, boolean> };
}

/** The dialog of one flag: its value for all, then explicit values per category, game and group of players. */
function editFlag(tab: FlagsTab, id: FeatureId) {
    const { flags } = tab;
    const rule = flags.flags[id];
    const all = el('select');
    all.add(new Option('Включен', 'on'));
    all.add(new Option('Спрян', 'off'));
    all.value = rule.all ? 'on' : 'off';
    const categories = tab.categories.map(c => field(c.name, choice(c.id, Object.hasOwn(rule.categories, c.id) ? rule.categories[c.id] : undefined)));
    const games = gamePicker(id === 'multiplayer'
        ? { ...tab, games: tab.games.filter(game => GAMES.some(g => g.id === game.id && g.online)) }
        : tab, rule.games);
    const groups = Object.entries(flags.groups).map(([group, { name, members }]) =>
        field(name + ' (' + members.length + ')', choice(group, Object.hasOwn(rule.groups, group) ? rule.groups[group] : undefined)));
    const operators = (tab.operators ?? []).map(o => field(o.name, choice(o.id, rule.operators && Object.hasOwn(rule.operators, o.id) ? rule.operators[o.id] : undefined)));
    form(FEATURES[id].name, [
        el('p', FEATURES[id].description),
        field('За всички игри и играчи', all),
        part('По категории', Object.keys(rule.categories).length, categories),
        part('По игри', Object.keys(rule.games).length, [el('p', 'Стойността на играта заменя тази на категорията ѝ.'), games.rows, games.add]),
        part('По групи играчи', Object.keys(rule.groups).length,
            groups.length ? groups : [el('p', 'Още няма групи. Създай група в „Групи потребители“.')]),
        ...(tab.operators ? [part('По оператори', Object.keys(rule.operators ?? {}).length, [
            el('p', 'Стойността за оператора заменя „За всички“ за всичко негово. Каквото тук е спряно за оператор, той не може да включи в своите флагове.'),
            ...operators])] : []),
        el('p', 'Изричната стойност за категория, игра или група има предимство пред „За всички“. Ако за играч в дадена игра има различни изрични стойности, флагът е спрян.'),
    ], () => tab.change(() => {
        rule.all = all.value === 'on';
        rule.categories = {};
        for (const label of categories) store(rule.categories, label.querySelector('select')!.name, label.querySelector('select')!);
        rule.games = games.read();
        rule.groups = {};
        for (const label of groups) store(rule.groups, label.querySelector('select')!.name, label.querySelector('select')!);
        if (tab.operators) {
            const values: Record<string, boolean> = {};
            for (const label of operators) store(values, label.querySelector('select')!.name, label.querySelector('select')!);
            if (Object.keys(values).length) rule.operators = values;
            else delete rule.operators;
        }
    }));
}

/** The dialog of a group (null = a new one): name and members; „Изтрий“ removes it from every flag too. */
function editGroup(tab: FlagsTab, id: string | null) {
    const { flags } = tab;
    const group = id ? flags.groups[id] : { name: '', members: [] };
    const name = el('input');
    name.value = group.name;
    name.required = true;
    name.maxLength = MAX_GROUP_NAME;
    name.pattern = '.*\\S.*';
    const members = el('textarea');
    members.rows = 7;
    members.value = group.members.join('\n');
    members.placeholder = 'по едно потребителско име на ред';
    members.spellcheck = false;
    members.autocapitalize = 'off';
    const check = () => {
        const taken = Object.entries(flags.groups).some(([g, other]) => g !== id && other.name.trim().toLowerCase() === name.value.trim().toLowerCase());
        name.setCustomValidity(taken ? 'Има група с това име.' : '');
        const names = splitMembers(members.value);
        const wrong = names.filter(n => !validMember(n));
        members.setCustomValidity(wrong.length ? 'Невалидни имена: ' + wrong.join(', ') + ' (3–24 букви, цифри, _ или -).' :
            names.length > MAX_MEMBERS ? 'До ' + MAX_MEMBERS + ' имена в група.' : '');
    };
    name.oninput = members.oninput = check;
    check();
    const extra = id ? [button('Изтрий', () => {
        if (!confirm('Да се изтрие ли групата „' + group.name + '“? Флаговете ѝ ще важат за играчите ѝ както за всички.')) return;
        tab.change(() => {
            delete flags.groups[id];
            for (const rule of Object.values(flags.flags)) delete rule.groups[id];
        });
        modal.close();
    }, 'danger')] : [];
    form(id ? group.name : 'Нова група', [
        field('Име на групата', name),
        field('Играчи', members),
        el('p', 'Потребителски имена от лобито. Главни и малки букви са без значение. Файлът с флаговете е публичен: пиши само имена, не имейли.'),
    ], () => tab.change(() => {
        const seen = new Set<string>();
        const list = splitMembers(members.value).filter(n => !seen.has(memberKey(n)) && seen.add(memberKey(n)));
        const key = id ?? groupId(name.value, Object.keys(flags.groups));
        flags.groups[key] = { name: name.value.trim(), members: list };
    }), id ? 'Запази' : 'Създай', extra);
}
