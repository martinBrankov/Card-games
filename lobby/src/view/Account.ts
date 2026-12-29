import { PLAYER_PAGES, SESSION_CHANNEL } from '../../../shared/playerSession';
import { credentials, MAX_NAME, MAX_PASSWORD, type Session } from '../model/account';
import { gameInfo } from '@app/core/game/catalog';
import { friendsMenu, watchInvites } from '../../../shared/social';
import { playsOnline } from '../../../shared/siteApi';
import { authMode, account, AccountError, changePassword, ExistingProfile, localProfiles, passwordChange, passwordMinimum, savedNames } from '../model/auth';
import { h } from './dom';

type Mode = 'login' | 'register' | 'logout' | 'change';

function button(label: string, style: string, click: () => void) {
    const element = h('button', { type: 'button', class: style }, label);
    element.onclick = click;
    return element;
}

/** A round gold badge with the first letter of the player's name. */
function initial(name: string) {
    return h('span', { class: 'account-avatar', 'aria-hidden': 'true' }, ([...name][0] ?? '').toUpperCase());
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
        return PLAYER_PAGES.some(page => new URL('../' + page, url).pathname === target.pathname) ? target.href : null;
    } catch {
        return null;
    }
}

/** The native dialog keeps the pager inert and supports Escape. */
export function mountAccount(header: HTMLElement, pager: HTMLElement): void {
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
            const profile = button('', 'account-profile', () => show('logout'));
            profile.append(initial(next.name), h('span', { class: 'account-label' }, h('small', {}, 'Профил'), ' ', name));
            bar.replaceChildren(profile);
            if (social) stop = watchInvites(false,id => gameInfo(id)?.name ?? id,n => {
                name.textContent = next.name + (n ? ' · ' + n : '');
            });
        } else {
            bar.replaceChildren(button('Вход', 'account-login', () => show('login')),
                button('Регистрация', 'account-primary', () => show('register')));
        }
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
        info.textContent = action === 'logout' ? 'Оставаш в профила си в този браузър, докато не избереш „Изход“.'
            : pending && action === 'login' ? 'Влез в профила си или се регистрирай, за да играеш.' : description;
        error.textContent = '';
        confirm.value = '';
        if (!existing) password.value = '';
        password.type = 'password';
        const register = action === 'register';
        const change = action === 'change';
        const minimum = passwordMinimum(session?.name ?? '', register ? 'register' : change ? 'change' : 'login');
        title.textContent = change ? 'Нова парола' : action === 'logout' ? 'Моят профил' : register ? 'Регистрация' : 'Вход';
        submit.textContent = change ? 'Запази паролата' : action === 'logout' ? 'Изход' : register ? 'Създай профил' : 'Влез';
        submit.className = action === 'logout' ? 'account-exit' : 'account-primary';
        switchMode.hidden = action === 'logout' || change;
        switchMode.textContent = register ? 'Имаш профил? Влез' : 'Нямаш профил? Регистрирай се';
        fields.replaceChildren();
        if (action === 'logout') {
            const name = session?.name ?? '';
            fields.append(h('div', { class: 'account-card' }, initial(name), h('strong', {}, name)));
            if (social) fields.append(button('Приятели', 'account-choice', friendsMenu));
            if (passwordChange) fields.append(button('Смени паролата', 'account-choice', () => show('change')));
        } else {
            if (change) info.textContent = localProfiles ? 'Промяната важи за „' + session?.name + '“ само в този браузър.'
                : 'Новата парола важи навсякъде. На другите устройства ще трябва да влезеш отново.';
            if (localProfiles && action === 'login' && !existing) {
                const profiles = h('div', { hidden: true });
                fields.append(profiles);
                void offerNames(profiles);
            }
            password.autocomplete = register || change ? 'new-password' : 'current-password';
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
            if (!change) fields.append(h('label', {}, 'Потребителско име', username, register ? h('small', {}, '3–24 букви, цифри, _ или -') : null));
            fields.append(
                h('div', {}, h('label', { for: password.id }, change ? 'Нова парола' : 'Парола'), h('div', { class: 'account-pass' }, password, toggle),
                    register || change ? hint : null),
            );
            if (register || change) fields.append(h('label', {}, 'Повтори паролата', confirm));
        }
        if (!dialog.open) dialog.showModal();
        if (existing) {
            info.textContent = 'Този профил вече съществува. Натисни „Влез“ с паролата от първата регистрация.';
            submit.focus();
        } else if (change) password.focus();
        else if (action !== 'logout') username.focus();
    }

    form.onsubmit = async (event) => {
        event.preventDefault();
        if (busy) return;
        const name = mode === 'change' ? session?.name ?? '' : username.value;
        const minimum = passwordMinimum(name, mode === 'register' ? 'register' : mode === 'change' ? 'change' : 'login');
        const user = credentials(name, password.value, minimum);
        if (mode !== 'logout' && !user) {
            error.textContent = !password.value.trim() || [...password.value].length < minimum
                ? 'Въведи паролата си от поне ' + minimum + ' знака.'
                : 'Името трябва да съдържа от 3 до 24 букви, цифри, долни черти или тирета.';
            return;
        }
        if ((mode === 'register' || mode === 'change') && password.value !== confirm.value) {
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
            display(mode === 'change' ? await changePassword(session, password.value)
                : await account(mode, user?.name, user?.password));
            channel?.postMessage('changed');
            if (mode === 'change') {
                show('logout');
                info.textContent = 'Паролата е сменена. Оставаш в профила си.';
                return;
            }
            const target = session && pending;
            pending = null;
            dialog.close();
            if (target) location.assign(target);
            bar.querySelector('button')?.focus({ preventScroll: true });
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
    // The spotlight consumes swipe clicks first. Prevent the parent's launch effect for guests.
    pager.addEventListener('click', event => {
        const link = (event.target as Element).closest<HTMLAnchorElement>('a[data-leave]');
        // An early tap can use the player page's own session check while restoration is in progress.
        if (!link || event.defaultPrevented || restoring || session) return;
        event.preventDefault();
        pending = link.href;
        show('login');
    });
    if (channel) channel.onmessage = refresh;
    document.addEventListener('visibilitychange', () => { if (!document.hidden) void refresh(); });
    window.addEventListener('pageshow', (event) => { if (event.persisted) void refresh(); });
    void refresh();
}
