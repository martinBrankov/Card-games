import { credentials, MAX_NAME, MAX_PASSWORD, MIN_PASSWORD, type Session } from '../model/account';
import { account, AccountError, localProfiles } from '../model/auth';
import { h } from './dom';

type Mode = 'login' | 'register' | 'logout';

function button(label: string, style: string, click: () => void) {
    const element = h('button', { type: 'button', class: style }, label);
    element.onclick = click;
    return element;
}

/** Optional lobby profiles. The native dialog keeps the pager inert and supports Escape. */
export function mountAccount(header: HTMLElement): void {
    const bar = h('div', { class: 'account-bar' });
    const dialog = h('dialog', { class: 'account-dialog', 'aria-labelledby': 'account-title' });
    const title = h('h2', { id: 'account-title' });
    const close = button('×', 'account-close', () => dialog.close());
    close.setAttribute('aria-label', 'Затвори');
    const info = h('p', { class: 'account-info' }, localProfiles
        ? 'Профилът се пази само в този браузър. Използвай отделна парола.'
        : 'С този профил можеш да влизаш и от други устройства.');
    const username = h('input', { name: 'username', autocomplete: 'username', autocapitalize: 'none',
        spellcheck: 'false', maxlength: MAX_NAME, required: true });
    const password = h('input', { type: 'password', name: 'password', maxlength: MAX_PASSWORD, required: true });
    const confirm = h('input', { type: 'password', name: 'confirm', maxlength: MAX_PASSWORD, autocomplete: 'new-password' });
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
    let timer = 0;
    let busy = false;

    function display(next: Session) {
        session = next;
        clearTimeout(timer);
        if (next) {
            bar.replaceChildren(button(next.name, 'account-name', () => show('logout')));
            timer = window.setTimeout(() => void refresh(), Math.max(1000, next.expires - Date.now() + 100));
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
            if (dialog.open && next?.name !== session?.name) dialog.close();
            display(next);
        } catch {
            if (id === revision && session && session.expires <= Date.now()) display(null);
        }
    }

    function show(action: Mode) {
        mode = action;
        error.textContent = '';
        password.value = confirm.value = '';
        password.type = 'password';
        const register = action === 'register';
        title.textContent = action === 'logout' ? session?.name ?? '' : register ? 'Регистрация' : 'Вход';
        submit.textContent = action === 'logout' ? 'Изход' : register ? 'Създай профил' : 'Влез';
        switchMode.hidden = action === 'logout';
        switchMode.textContent = register ? 'Имаш профил? Влез' : 'Нямаш профил? Регистрирай се';
        fields.replaceChildren();
        if (action !== 'logout') {
            password.autocomplete = register ? 'new-password' : 'current-password';
            const toggle = button('Покажи', 'account-toggle', () => {
                const visible = password.type === 'text';
                password.type = visible ? 'password' : 'text';
                toggle.textContent = visible ? 'Покажи' : 'Скрий';
            });
            password.id = 'account-password';
            fields.append(
                h('label', {}, 'Потребителско име', username, register ? h('small', {}, '3–24 букви, цифри, _ или -') : null),
                h('div', {}, h('label', { for: password.id }, 'Парола'), h('div', { class: 'account-pass' }, password, toggle),
                    register ? h('small', {}, 'Поне ' + MIN_PASSWORD + ' знака') : null),
            );
            if (register) fields.append(h('label', {}, 'Повтори паролата', confirm));
        }
        if (!dialog.open) dialog.showModal();
        if (action !== 'logout') username.focus();
    }

    form.onsubmit = async (event) => {
        event.preventDefault();
        if (busy) return;
        const user = credentials(username.value, password.value);
        if (mode !== 'logout' && !user) {
            error.textContent = mode === 'login' ? 'Провери потребителското име и паролата.'
                : 'Въведи валидно име и парола от 12 до 128 знака.';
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
        submit.textContent = 'Моля, изчакай…';
        try {
            display(await account(mode, user?.name, user?.password));
            dialog.close();
            bar.querySelector('button')?.focus({ preventScroll: true });
        } catch (reason) {
            error.textContent = reason instanceof AccountError ? reason.message : localProfiles
                ? 'Провери дали браузърът позволява запазване на данни за сайта.'
                : 'Няма връзка със сървъра. Опитай пак.';
        } finally {
            form.inert = false;
            submit.textContent = label;
            close.disabled = busy = false;
        }
    };
    dialog.oncancel = (event) => { if (busy) event.preventDefault(); };
    dialog.onclose = () => { username.value = password.value = confirm.value = ''; };
    document.addEventListener('visibilitychange', () => { if (!document.hidden) void refresh(); });
    window.addEventListener('pageshow', (event) => { if (event.persisted) void refresh(); });
    display(null);
    void refresh();
}
