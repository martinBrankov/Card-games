/** The sections of the profile page, in their order. To add one: write its `ProfileSection` and list it in `SECTIONS`. */
import { saveSoundMuted, soundMuted } from '../../../../shared/playerSettings';
import { api, friendsPanel, saveInvitesInGame, workButton } from '../../../../shared/social';
import { credentials, MAX_PASSWORD } from '../../model/account';
import { account, AccountError, changePassword, localProfiles, passwordChange, passwordMinimum } from '../../model/auth';
import { h } from '../dom';
import { coins } from './coins';
import type { ProfileContext, ProfileSection } from './ProfilePage';

const status = () => h('p', { class: 'profile-status', role: 'status' });

/** One setting: its name, what it does and a switch. */
function toggleRow(title: string, text: string) {
    const input = h('input', { type: 'checkbox', role: 'switch' });
    return { input, row: h('label', { class: 'profile-row' }, h('span', {}, h('strong', {}, title), h('small', {}, text)), input) };
}

const settings: ProfileSection = {
    id: 'settings',
    title: 'Настройки',
    build({ online }) {
        const sound = toggleRow('Звук в игрите', 'Важи за всички игри в този браузър.');
        const show = () => { sound.input.checked = !soundMuted(); };
        show();
        sound.input.onchange = () => saveSoundMuted(!sound.input.checked);
        window.addEventListener('storage', show);
        window.addEventListener('pageshow', show);
        const element = h('div', {}, sound.row);
        if (online) element.append(...inviteSetting());
        // Google's script is not on this page: the lobby's foot opens its message, this explains the choice
        element.append(h('div', { class: 'profile-row' },
            h('span', {}, h('strong', {}, 'Реклами'), h('small', {}, 'Какви реклами виждаш и как да промениш избора си.')),
            h('a', { class: 'profile-button', href: 'privacy.html#ads' }, 'Отвори')));
        return element;
    },
};

/** Kept on the server with the friends: it stays off until the server says what it is. */
function inviteSetting(): HTMLElement[] {
    const { input, row } = toggleRow('Покани по време на игра', 'Приятелите могат да те канят и докато играеш. Иначе поканата те чака в лобито.');
    const note = status();
    input.disabled = true;
    input.onchange = async () => {
        input.disabled = true;
        note.textContent = '';
        try {
            await saveInvitesInGame(input.checked);
        } catch (e) {
            input.checked = !input.checked;
            note.textContent = (e as Error).message;
        } finally {
            input.disabled = false;
        }
    };
    const load = async () => {
        note.replaceChildren();
        try {
            input.checked = (await api('sync')).inGame;
            input.disabled = false;
        } catch (e) {
            const retry = h('button', { type: 'button', class: 'profile-button' }, 'Опитай пак');
            retry.onclick = load;
            note.replaceChildren((e as Error).message, ' ', retry);
        }
    };
    void load();
    return [row, note];
}

const friends: ProfileSection = {
    id: 'friends',
    title: 'Приятели',
    available: ({ online }) => online,
    build() {
        const note = status();
        return h('div', { class: 'profile-friends' }, friendsPanel(workButton(note), note).element, note);
    },
};

const security: ProfileSection = {
    id: 'security',
    title: 'Вход и сигурност',
    build(context) {
        const note = status();
        const out = workButton(note)('Изход', async () => {
            await account('logout');
            context.signedOut();
        });
        out.className = 'profile-button profile-exit';
        return h('div', {}, passwordChange ? passwordForm(context) : null,
            h('div', { class: 'profile-row' },
                h('span', {}, h('strong', {}, 'Изход от профила'), h('small', {}, 'Оставаш в профила си в този браузър, докато не излезеш.')), out), note);
    },
};

function passwordForm(context: ProfileContext): HTMLElement {
    const { name } = context.session;
    const minimum = passwordMinimum(name, 'change');
    const literal = {
        type: 'password', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false',
        autocomplete: 'new-password', maxlength: MAX_PASSWORD, required: true,
    };
    const password = h('input', { ...literal, name: 'password' });
    const confirm = h('input', { ...literal, name: 'confirm' });
    const reveal = h('input', { type: 'checkbox' });
    reveal.onchange = () => { password.type = confirm.type = reveal.checked ? 'text' : 'password'; };
    const hint = h('small', {});
    const showHint = () => {
        hint.textContent = password.value !== password.value.trim()
            ? 'Има интервал в началото или в края. Той ще е част от паролата.' : `Поне ${minimum} знака`;
    };
    password.oninput = showHint;
    showHint();
    const error = h('p', { class: 'account-error', role: 'alert' });
    const done = status();
    const submit = h('button', { type: 'submit', class: 'profile-button is-gold' }, 'Запази паролата');
    const form = h('form', { class: 'account-fields', method: 'post', novalidate: true },
        h('small', {}, localProfiles ? `Промяната важи за „${name}“ само в този браузър.`
            : 'Новата парола важи навсякъде. На другите устройства ще трябва да влезеш отново.'),
        // for the browser's password manager
        h('input', { type: 'text', name: 'username', autocomplete: 'username', value: name, readonly: true, hidden: true }),
        h('label', {}, 'Нова парола', password, hint),
        h('label', {}, 'Повтори паролата', confirm),
        h('label', { class: 'profile-reveal' }, reveal, 'Покажи паролата'),
        error, submit);
    const details = h('details', { class: 'profile-password' }, h('summary', {}, 'Смени паролата'), form);
    details.ontoggle = () => { if (details.open) done.textContent = ''; };
    form.onsubmit = async event => {
        event.preventDefault();
        if (form.inert) return;
        error.textContent = '';
        if (!credentials(name, password.value, minimum)) {
            error.textContent = `Въведи нова парола от поне ${minimum} знака.`;
            return;
        }
        if (password.value !== confirm.value) {
            error.textContent = 'Паролите не съвпадат.';
            confirm.focus();
            return;
        }
        form.inert = true;
        submit.textContent = 'Моля, изчакай…';
        try {
            const next = await changePassword(context.session, password.value);
            if (next) context.session = next;
            context.changed();
            form.reset();
            password.type = confirm.type = 'password';
            showHint();
            details.open = false;
            done.textContent = 'Паролата е сменена. Оставаш в профила си.';
        } catch (reason) {
            error.textContent = reason instanceof AccountError ? reason.message : 'Паролата не е сменена. Опитай пак.';
        } finally {
            form.inert = false;
            submit.textContent = 'Запази паролата';
        }
    };
    return h('div', {}, details, done);
}

export const SECTIONS: readonly ProfileSection[] = [coins, settings, friends, security];
