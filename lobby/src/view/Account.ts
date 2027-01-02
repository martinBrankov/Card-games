import { PLAYER_PAGES, SESSION_CHANNEL } from '../../../shared/playerSession';
import { credentials, MAX_NAME, MAX_PASSWORD, type Session } from '../model/account';
import { gameInfo } from '@app/core/game/catalog';
import { watchInvites } from '../../../shared/social';
import { playsOnline } from '../../../shared/siteApi';
import { authMode, account, AccountError, ExistingProfile, localProfiles, passwordMinimum, savedNames } from '../model/auth';
import { Coins } from '../../../shared/coins';
import { h, initial } from './dom';

type Mode = 'login' | 'register';

function button(label: string, style: string, click: () => void) {
    const element = h('button', { type: 'button', class: style }, label);
    element.onclick = click;
    return element;
}

/** Consume only a same-site player address left by a direct visit to a game. */
function resumeGame(): string | null {
    const url = new URL(location.href);
    if (url.searchParams.get('login') !== '1') return null;
    url.searchParams.delete('login');
    history.replaceState(null, '', url);
    try {
        const saved = sessionStorage.getItem('lobby.resume');
        sessionStorage.removeItem('lobby.resume');
        if (!saved) return null;
        const target = new URL(saved);
        if (target.origin !== url.origin || target.username || target.password) return null;
        const pages = [...PLAYER_PAGES.map(page => '../' + page), 'profile.html'];
        return pages.some(page => new URL(page, url).pathname === target.pathname) ? target.href : null;
    } catch {
        return null;
    }
}

/** The account buttons and their dialog. Nobody has to sign in: a guest opens every game. */
export function mountAccount(header: HTMLElement, coins: { on: (name: string) => boolean; icon: string | null }): void {
    const bar = h('div', { class: 'account-bar' });
    const dialog = h('dialog', { class: 'account-dialog', 'aria-labelledby': 'account-title' });
    const title = h('h2', { id: 'account-title' });
    const close = button('×', 'account-close', () => dialog.close());
    close.setAttribute('aria-label', 'Затвори');
    const info = h('p', { class: 'account-info' });
    const description = localProfiles
        ? 'Профилът се пази само в този браузър. Използвай отделна парола.'
        : 'С този профил можеш да влизаш и от други устройства.';
    const literal = { autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false' };
    const username = h('input', { ...literal, name: 'username', autocomplete: 'username', maxlength: MAX_NAME, required: true });
    const password = h('input', { ...literal, type: 'password', name: 'password', maxlength: MAX_PASSWORD, required: true });
    const confirm = h('input', { ...literal, type: 'password', name: 'confirm', maxlength: MAX_PASSWORD, autocomplete: 'new-password' });
    const error = h('p', { class: 'account-error', role: 'alert' });
    const submit = h('button', { class: 'account-primary', type: 'submit' });
    const form = h('form', { method: 'post', novalidate: true });
    const fields = h('div', { class: 'account-fields' });
    const switchMode = button('', 'account-switch', () => show(mode === 'register' ? 'login' : 'register'));
    form.append(fields, error, submit, switchMode);
    dialog.append(close, title, info, form);
    header.append(bar);
    document.body.append(dialog);

    let mode: Mode = 'login';
    let session: Session = null;
    let revision = 0;
    let restoring = true;
    let busy = false;
    let pending = resumeGame();
    const channel = 'BroadcastChannel' in window ? new BroadcastChannel(SESSION_CHANNEL) : null;

    const social = authMode === 'supabase' && playsOnline();
    let stop: (() => void) | undefined;
    function display(next: Session) {
        stop?.();
        stop = undefined;
        session = next;
        restoring = false;
        if (next) {
            const name = h('span', { class: 'account-name' }, next.name);
            const version = new URLSearchParams(location.search).get('v');
            const profile = h('a', { class: 'account-profile', href: 'profile.html' + (version ? '?v=' + encodeURIComponent(version) : '') },
                initial(next.name), h('span', { class: 'account-label' }, h('small', {}, 'Профил'), ' ', name));
            bar.replaceChildren(profile);
            if (social && coins.on(next.name)) void showCoins(next.name, profile.href);
            if (social) stop = watchInvites(false,id => gameInfo(id)?.name ?? id,n => {
                name.textContent = next.name + (n ? ' · ' + n : '');
            });
        } else {
            bar.replaceChildren(button('Вход', 'account-login', () => show('login')),
                button('Регистрация', 'account-primary', () => show('register')));
        }
    }

    /** The balance beside the name leads to the shop; without an answer it is not there. */
    async function showCoins(name: string, profile: string) {
        const state = await new Coins(name).load().catch(() => null);
        if (!state || session?.name !== name) return;
        bar.querySelector('.account-coins')?.remove();
        bar.prepend(h('a', { class: 'account-coins', href: profile.split('#')[0] + '#coins', 'aria-label': 'Gamuko Coins: ' + state.balance },
            coins.icon ? h('img', { class: 'coin', src: coins.icon, alt: '', draggable: 'false' }) : null, String(state.balance)));
    }

    /** Re-check on return from a game or another tab, discarding stale responses. */
    async function refresh() {
        if (busy) return;
        const id = ++revision;
        try {
            const next = await account('session');
            if (id !== revision) return;
            if (dialog.open && next?.stamp !== session?.stamp) dialog.close();
            display(next);
        } catch {
            if (id !== revision || !restoring) return;
            display(null);
        }
        if (session) pending = null;
        else if (pending && !dialog.open) show('login');
    }

    /** Selecting a saved spelling avoids visually identical Latin and Cyrillic letters on mobile. */
    async function offerNames(container: HTMLElement) {
        const names = await savedNames().catch(() => []);
        if (!container.isConnected || !names.length) return;
        const choices = names.map(name => button(name, 'account-choice', () => {
            if (username.value !== name) password.value = '';
            username.value = name;
            error.textContent = '';
            password.focus();
        }));
        container.append(h('small', {}, 'Запазени профили в този браузър'), h('div', { class: 'account-choices' }, ...choices));
        container.hidden = false;
    }

    function show(action: Mode, existing = false) {
        mode = action;
        info.textContent = pending && action === 'login' ? 'Влез в профила си или се регистрирай, за да продължиш.' : description;
        error.textContent = '';
        confirm.value = '';
        if (!existing) password.value = '';
        password.type = 'password';
        const register = action === 'register';
        const minimum = passwordMinimum('', action);
        title.textContent = register ? 'Регистрация' : 'Вход';
        submit.textContent = register ? 'Създай профил' : 'Влез';
        switchMode.textContent = register ? 'Имаш профил? Влез' : 'Нямаш профил? Регистрирай се';
        fields.replaceChildren();
        if (localProfiles && action === 'login' && !existing) {
            const profiles = h('div', { hidden: true });
            fields.append(profiles);
            void offerNames(profiles);
        }
        password.autocomplete = register ? 'new-password' : 'current-password';
        const toggle = button('Покажи', 'account-toggle', () => {
            const visible = password.type === 'text';
            password.type = visible ? 'password' : 'text';
            toggle.textContent = visible ? 'Покажи' : 'Скрий';
        });
        password.id = 'account-password';
        const hint = h('small', {}, 'Поне ' + minimum + ' знака');
        password.oninput = () => {
            hint.textContent = password.value !== password.value.trim()
                ? 'Има интервал в началото или в края. Той ще е част от паролата.'
                : 'Поне ' + minimum + ' знака';
        };
        fields.append(h('label', {}, 'Потребителско име', username, register ? h('small', {}, '3–24 букви, цифри, _ или -') : null));
        fields.append(
            h('div', {}, h('label', { for: password.id }, 'Парола'), h('div', { class: 'account-pass' }, password, toggle),
                register ? hint : null),
        );
        if (register) fields.append(h('label', {}, 'Повтори паролата', confirm));
        if (!dialog.open) dialog.showModal();
        if (existing) {
            info.textContent = 'Този профил вече съществува. Натисни „Влез“ с паролата от първата регистрация.';
            submit.focus();
        } else username.focus();
    }

    form.onsubmit = async (event) => {
        event.preventDefault();
        if (busy) return;
        const name = username.value;
        const minimum = passwordMinimum(name, mode);
        const user = credentials(name, password.value, minimum);
        if (!user) {
            error.textContent = !password.value.trim() || [...password.value].length < minimum
                ? 'Въведи паролата си от поне ' + minimum + ' знака.'
                : 'Името трябва да съдържа от 3 до 24 букви, цифри, долни черти или тирета.';
            return;
        }
        if (mode === 'register' && password.value !== confirm.value) {
            error.textContent = 'Паролите не съвпадат.';
            confirm.focus();
            return;
        }
        busy = true;
        revision++;
        error.textContent = '';
        form.inert = true;
        close.disabled = true;
        const label = submit.textContent;
        const submittedMode = mode;
        submit.textContent = 'Моля, изчакай…';
        let existing = false;
        try {
            display(await account(mode, user.name, user.password));
            channel?.postMessage('changed');
            const target = session && pending;
            pending = null;
            dialog.close();
            if (target) location.assign(target);
            bar.querySelector<HTMLElement>('a, button')?.focus({ preventScroll: true });
        } catch (reason) {
            if (reason instanceof ExistingProfile) existing = true;
            else error.textContent = reason instanceof AccountError ? reason.message : localProfiles
                ? 'Провери дали браузърът позволява запазване на данни за сайта.'
                : 'Няма връзка със сървъра. Опитай пак.';
        } finally {
            form.inert = false;
            if (mode === submittedMode) submit.textContent = label;
            close.disabled = busy = false;
        }
        if (existing) show('login', true);
    };
    dialog.oncancel = (event) => { if (busy) event.preventDefault(); };
    dialog.onclose = () => {
        pending = null;
        username.value = password.value = confirm.value = '';
    };
    if (channel) channel.onmessage = refresh;
    document.addEventListener('visibilitychange', () => { if (!document.hidden) void refresh(); });
    window.addEventListener('pageshow', (event) => { if (event.persisted) void refresh(); });
    void refresh();
}
