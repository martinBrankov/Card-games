/**
 * Tab „Флагове“ of the backoffice: every feature flag of `shared/flags.ts` with its value for everyone and
 * for each group of players, and the groups themselves (lobby usernames). Edits the draft through `change`,
 * like the lobby tabs; „Публикувай“ writes `shared/flags.json`.
 */
import {
    FEATURE_IDS, FEATURES, ID_PATTERN, MAX_GROUP_NAME, MAX_MEMBERS, memberKey, memberName, validMember,
    type FeatureId, type FlagRule, type FlagsConfig,
} from '../shared/flags';
import { button, el, field, form, modal } from './ui';

/** What the tab needs from the page: the current draft and the way to change it (undo, draft, render). */
export interface FlagsTab {
    flags: FlagsConfig;
    change(edit: () => void): void;
}

const LATIN: Record<string, string> = {
    а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o',
    п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sht', ъ: 'a', ь: 'y', ю: 'yu', я: 'ya',
};

/** Adds the flags of FEATURES that the file does not have yet, with their defaults, so each can be edited. */
export function withEveryFlag(flags: FlagsConfig): FlagsConfig {
    for (const id of FEATURE_IDS) if (!Object.hasOwn(flags.flags, id)) flags.flags[id] = { all: FEATURES[id].default, groups: {} };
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

/** One line about a flag: its value for everyone and the groups that differ. */
export function describe(flags: FlagsConfig, rule: FlagRule): string {
    const named = (on: boolean) => Object.entries(rule.groups).filter(([, v]) => v === on).map(([g]) => flags.groups[g]?.name ?? g);
    const parts = ['За всички: ' + state(rule.all)];
    for (const on of [false, true]) {
        const groups = named(on);
        if (groups.length && on !== rule.all) parts.push((on ? 'Включен за: ' : 'Спрян за: ') + groups.join(', '));
    }
    return parts.join(' · ');
}

/** A line per known flag for the publish dialog: „Google реклами · За всички: включен · Спрян за: VIP.“ */
export function flagLines(flags: FlagsConfig): string[] {
    return FEATURE_IDS.map(id => FEATURES[id].name + ' · ' + describe(flags, flags.flags[id]) + '.');
}

/** The rows of the tab, into `list`. */
export function renderFlags(list: HTMLElement, tab: FlagsTab) {
    const { flags } = tab;
    for (const id of FEATURE_IDS) {
        const rule = flags.flags[id];
        const info = FEATURES[id];
        const row = el('div', '', 'row');
        const text = button('', () => editFlag(tab, id), 'info');
        const label = el('span', info.name);
        label.append(el('small', info.description), el('em', describe(flags, rule)));
        text.append(label);
        const all = button(rule.all ? 'Включен' : 'Спрян', () => tab.change(() => { rule.all = !rule.all; }), rule.all ? 'switch on' : 'switch');
        all.setAttribute('role', 'switch');
        all.setAttribute('aria-checked', String(rule.all));
        all.setAttribute('aria-label', info.name + ' за всички');
        row.dataset.flag = id;
        row.append(text, all, button('Групи', () => editFlag(tab, id), 'edit'));
        list.append(row);
    }
    const head = el('div', '', 'row head');
    head.append(el('h2', 'Групи потребители'), button('+ Нова група', () => editGroup(tab, null)));
    list.append(head);
    const ids = Object.keys(flags.groups);
    if (!ids.length) list.append(el('p', 'Още няма групи. Групата е списък с потребителски имена от лобито; флаговете могат да имат различна стойност за нея.', 'row'));
    for (const id of ids) {
        const group = flags.groups[id];
        const row = el('div', '', 'row');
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

/** The dialog of one flag: its value for everyone and, per group, „както за всички“ / включен / спрян. */
function editFlag(tab: FlagsTab, id: FeatureId) {
    const { flags } = tab;
    const rule = flags.flags[id];
    const all = el('select');
    all.add(new Option('Включен', 'on'));
    all.add(new Option('Спрян', 'off'));
    all.value = rule.all ? 'on' : 'off';
    const selects = Object.entries(flags.groups).map(([group, { name, members }]) => {
        const select = el('select');
        select.name = group;
        select.add(new Option('Както за всички', ''));
        select.add(new Option('Включен', 'on'));
        select.add(new Option('Спрян', 'off'));
        select.value = Object.hasOwn(rule.groups, group) ? (rule.groups[group] ? 'on' : 'off') : '';
        return field(name + ' (' + members.length + ')', select);
    });
    const fields = [el('p', FEATURES[id].description), field('За всички', all)];
    if (selects.length) fields.push(el('p', 'Групата има предимство пред „За всички“. Ако играч е в няколко групи с различна стойност, флагът е спрян за него.'), ...selects);
    else fields.push(el('p', 'Още няма групи. Създай група в „Групи потребители“.'));
    form(FEATURES[id].name, fields, () => tab.change(() => {
        rule.all = all.value === 'on';
        rule.groups = {};
        for (const label of selects) {
            const select = label.querySelector('select')!;
            if (select.value) rule.groups[select.name] = select.value === 'on';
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
