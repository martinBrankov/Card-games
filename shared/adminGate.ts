import {
    SupabaseError, supabaseAccount, supabaseConfigured, supabaseLogin, supabaseLogout, supabaseProjectRef, supabaseRegister,
    type SupabaseAccount,
} from './supabaseAuth';

/**
 * The lock of the admin pages: the docs site (`index.html`) and the backoffice (`lobby/backoffice/`). They open only
 * for a Supabase account that the project's owner has made an admin (`app_metadata.admin = true`, which an account
 * cannot set for itself: only SQL or the service key can). Until then a full-screen gate covers the page:
 *
 * - sign in, or create a profile (`?admin=new` opens that form at once; the same accounts as the lobby's players);
 * - signed in but no admin: the one SQL line that makes this account an admin, a link that opens it in the project's
 *   SQL Editor, and a check every few seconds that opens the page as soon as the owner has run it.
 *
 * It is a lock of the pages, not of the files: the site is static and its code is public. On this computer
 * (localhost, 127.0.0.1) the pages stay open for the checks and screenshots; `?admin-gate` turns the lock on there.
 * The styles are set through CSSOM, so the platform's Content-Security-Policy (`style-src 'self'`) allows them.
 */

/** Hosts of this computer, where the pages stay open. */
const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];
/** `?admin-gate`: the lock on this computer too (tests). */
const FORCE = 'admin-gate';
/** `?admin=new`: the form that creates a profile. */
const CREATE = 'admin';
const POLL_MS = 8000;
const NAME = /^[\p{L}\p{N}_-]{3,24}$/u;
/** New passwords as in the lobby; sign-in takes Supabase's own floor, like the lobby. */
const MIN_NEW_PASSWORD = 12;
const MIN_PASSWORD = 6;
const MAX_PASSWORD = 128;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ERRORS: Record<string, string> = {
    invalid_credentials: 'Грешно потребителско име или парола.',
    invalid_grant: 'Грешно потребителско име или парола.',
    weak_password: 'Паролата е твърде слаба. Избери по-дълга.',
    signup_disabled: 'Регистрацията е спряна в Supabase.',
    over_request_rate_limit: 'Твърде много опити. Опитай пак след минута.',
};

// ---- the pure part ---------------------------------------------------------------------------------------------

/** True where the admin pages are locked: every host but this computer's, and anywhere with `?admin-gate`. */
export function adminGateNeeded(where: { hostname: string; protocol: string; search: string } = location): boolean {
    if (new URLSearchParams(where.search).has(FORCE)) return true;
    return where.protocol !== 'file:' && !LOCAL_HOSTS.includes(where.hostname);
}

/** The SQL that makes the account an admin; null if Supabase gave no account id. */
export function grantSql(account: Pick<SupabaseAccount, 'id' | 'name'>): string | null {
    if (!UUID.test(account.id)) return null;
    const name = NAME.test(account.name) ? account.name : '?';
    return `-- Профилът „${name}“ става администратор на документацията и бекофиса\n`
        + `update auth.users\nset raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"admin": true}'::jsonb\n`
        + `where id = '${account.id.toLowerCase()}';\n`;
}

/** The project's SQL Editor with `sql` in a new query. */
export function sqlEditorLink(ref: string, sql: string): string {
    return `https://supabase.com/dashboard/project/${encodeURIComponent(ref)}/sql/new?content=${encodeURIComponent(sql)}`;
}

/** What a refusal of Supabase means for the person at the form. */
export function gateError(reason: unknown): string {
    if (!(reason instanceof SupabaseError)) return 'Няма връзка със Supabase. Провери интернета и опитай пак.';
    if (reason.status === 429) return ERRORS.over_request_rate_limit;
    return ERRORS[reason.code] ?? `Supabase отказа (${reason.code || reason.status}). Опитай пак.`;
}

/** The problem with the typed name and password, or ''. `repeat` only when a profile is created. */
export function formProblem(name: string, password: string, repeat: string | null): string {
    if (!NAME.test(name)) return 'Името е от 3 до 24 знака: букви, цифри, _ или -.';
    const length = [...password].length;
    if (password.length > MAX_PASSWORD) return `Паролата е до ${MAX_PASSWORD} знака.`;
    if (repeat === null) return length < MIN_PASSWORD ? 'Грешно потребителско име или парола.' : '';
    if (length < MIN_NEW_PASSWORD || !password.trim()) return `Паролата е поне ${MIN_NEW_PASSWORD} знака.`;
    return password === repeat ? '' : 'Паролите не съвпадат.';
}

// ---- the gate --------------------------------------------------------------------------------------------------

/**
 * Waits until an admin is signed in, covering the page with the gate meanwhile. Null where the pages are not locked
 * (this computer). `page` names what is locked, as the subject of a sentence: „Документацията“, „Бекофисът“.
 */
export async function requireAdmin(page: string, admits?: Admits): Promise<SupabaseAccount | null> {
    if (!adminGateNeeded()) return null;
    const account = supabaseConfigured() ? await supabaseAccount().catch(() => null) : null;
    if (account?.admin || (account && admits && await admits(account).catch(() => false))) return account;
    return new Promise(resolve => new Gate(page, resolve, admits).show(account));
}

/**
 * A second way in, asked by the page (the backoffice asks our server): true for an account that is no admin of the
 * project but may use the page all the same, e.g. an operator's own admin.
 */
export type Admits = (account: SupabaseAccount) => Promise<boolean>;

/** Signs the admin out (also of the lobby: the same sign-in) and locks the page again. */
export async function adminSignOut(): Promise<void> {
    await supabaseLogout();
    location.reload();
}

const STYLE = {
    root: 'position:fixed;inset:0;z-index:2147483000;overflow:auto;background:#0f1720;color:#e6edf3;'
        + "font:15px/1.5 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;display:flex;justify-content:center;"
        + 'align-items:flex-start;padding:max(24px,env(safe-area-inset-top)) 16px 32px;box-sizing:border-box;color-scheme:dark',
    card: 'width:100%;max-width:440px;margin-top:4vh;background:#17212c;border:1px solid #263445;border-radius:14px;'
        + 'padding:22px 20px;box-sizing:border-box;display:grid;gap:14px',
    brand: 'font-size:12px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#f0b429',
    title: 'margin:0;font-size:22px;line-height:1.25;font-weight:700',
    text: 'margin:0;color:#b6c2ce',
    form: 'display:grid;gap:12px;margin:0',
    label: 'display:grid;gap:4px;font-size:13px;color:#8b9bab',
    input: 'font:inherit;font-size:16px;padding:10px 12px;border-radius:8px;border:1px solid #33455a;background:#0f1720;'
        + 'color:#e6edf3;width:100%;box-sizing:border-box',
    check: 'display:flex;gap:8px;align-items:center;font-size:14px;color:#b6c2ce',
    primary: 'font:inherit;font-weight:700;padding:11px 14px;border-radius:8px;border:0;background:#f0b429;color:#1b1406;'
        + 'cursor:pointer;text-align:center;text-decoration:none',
    secondary: 'font:inherit;padding:10px 14px;border-radius:8px;border:1px solid #33455a;background:transparent;'
        + 'color:#e6edf3;cursor:pointer',
    link: 'font:inherit;padding:2px 0;border:0;background:none;color:#79b8ff;cursor:pointer;justify-self:start;text-align:left',
    error: 'margin:0;min-height:1.5em;color:#ff8a80;font-size:14px',
    note: 'margin:0;min-height:1.5em;color:#8b9bab;font-size:14px',
    steps: 'margin:0;padding-left:20px;color:#b6c2ce;display:grid;gap:4px',
    code: 'font:12px/1.45 ui-monospace,Menlo,Consolas,monospace;padding:10px;border-radius:8px;border:1px solid #33455a;'
        + 'background:#0f1720;color:#e6edf3;width:100%;box-sizing:border-box;resize:none',
    row: 'display:flex;flex-wrap:wrap;gap:8px',
};

function node<K extends keyof HTMLElementTagNameMap>(tag: K, style: string, text = ''): HTMLElementTagNameMap[K] {
    const element = document.createElement(tag);
    element.style.cssText = style;
    if (text) element.textContent = text;
    return element;
}

function button(text: string, style: string, onClick?: () => void): HTMLButtonElement {
    const element = node('button', style, text);
    element.type = onClick ? 'button' : 'submit';
    if (onClick) element.onclick = onClick;
    return element;
}

/** The gate on the page: the sign-in or new-profile form, or the way to make the signed-in account an admin. */
class Gate {
    private readonly root = node('div', STYLE.root);
    private readonly card = node('div', STYLE.card);
    private timer = 0;
    private checking = false;

    constructor(private readonly page: string, private readonly done: (account: SupabaseAccount) => void,
        private readonly admits?: Admits) {
        this.root.id = 'admin-gate';
        this.root.setAttribute('role', 'dialog');
        this.root.setAttribute('aria-modal', 'true');
        this.root.setAttribute('aria-label', 'Вход за администратори');
        this.root.append(this.card);
        document.body.append(this.root);
        document.addEventListener('visibilitychange', this.onVisible);
    }

    /** The view for this account: none → the form, an admin → the page, else the way to become one. */
    show(account: SupabaseAccount | null): void {
        this.stop();
        if (!supabaseConfigured()) this.unavailable();
        else if (!account) this.form(new URLSearchParams(location.search).get(CREATE) === 'new');
        else if (account.admin) this.finish(account);
        else if (this.admits) void this.admits(account).catch(() => false).then(ok => (ok ? this.finish(account) : this.pending(account)));
        else this.pending(account);
    }

    private fill(title: string, ...parts: HTMLElement[]): void {
        this.card.replaceChildren(node('div', STYLE.brand, 'Gamuko · администрация'), node('h1', STYLE.title, title), ...parts);
    }

    private unavailable(): void {
        this.fill('Входът не е настроен', node('p', STYLE.text,
            `${this.page} е само за администратори, а тази версия на сайта няма проект в Supabase (shared/supabase.json).`));
    }

    /** Sign-in, or a new profile (`create`), with the name and message carried over a switch. */
    private form(create: boolean, message = '', typed = ''): void {
        const form = node('form', STYLE.form);
        form.noValidate = true;
        const field = (label: string, name: string, type: string, complete: string) => {
            const input = node('input', STYLE.input);
            Object.assign(input, { name, type, autocomplete: complete, required: true, spellcheck: false });
            input.autocapitalize = 'none';
            const wrap = node('label', STYLE.label, label);
            wrap.append(input);
            form.append(wrap);
            return input;
        };
        const name = field('Потребителско име', 'username', 'text', 'username');
        name.value = typed;
        const password = field(create ? `Парола (поне ${MIN_NEW_PASSWORD} знака)` : 'Парола', 'password', 'password',
            create ? 'new-password' : 'current-password');
        const repeat = create ? field('Повтори паролата', 'confirm', 'password', 'new-password') : null;
        const show = node('label', STYLE.check);
        const toggle = node('input', '');
        toggle.type = 'checkbox';
        toggle.onchange = () => {
            for (const input of [password, repeat]) if (input) input.type = toggle.checked ? 'text' : 'password';
        };
        show.append(toggle, 'Покажи паролата');
        const error = node('p', STYLE.error, message);
        error.setAttribute('role', 'alert');
        const submit = button(create ? 'Създай профила' : 'Вход', STYLE.primary);
        form.append(show, error, submit);
        form.onsubmit = event => {
            event.preventDefault();
            void this.submit(create, name.value.trim().normalize('NFC'), password.value, repeat?.value ?? null, error, submit);
        };
        const lead = create
            ? 'Създай профил с име и парола. После го направи администратор от Supabase: следващата стъпка показва как.'
            : `${this.page} е само за администратори. Влез с админ профила си.`;
        const other = button(create ? 'Имам профил: вход' : 'Създай админ профил', STYLE.link,
            () => this.form(!create, '', name.value.trim()));
        this.fill(create ? 'Нов админ профил' : 'Вход за администратори', node('p', STYLE.text, lead), form, other);
        (typed ? password : name).focus();
    }

    private async submit(create: boolean, name: string, password: string, repeat: string | null,
        error: HTMLElement, submit: HTMLButtonElement): Promise<void> {
        const problem = formProblem(name, password, repeat);
        error.textContent = problem;
        if (problem) return;
        submit.disabled = true;
        submit.textContent = create ? 'Създавам…' : 'Влизам…';
        try {
            if (create) await supabaseRegister(name, password);
            else await supabaseLogin(name, password);
            this.show(await supabaseAccount());
        } catch (reason) {
            if (create && reason instanceof SupabaseError && reason.code === 'user_already_exists') {
                this.form(false, 'Това име вече е заето. Ако профилът е твой, влез с паролата му.', name);
                return;
            }
            error.textContent = gateError(reason);
            submit.disabled = false;
            submit.textContent = create ? 'Създай профила' : 'Вход';
        }
    }

    /** Signed in, not an admin yet: the SQL for the project's owner, then checks until it has run. */
    private pending(account: SupabaseAccount): void {
        const sql = grantSql(account);
        const ref = supabaseProjectRef();
        const note = node('p', STYLE.note);
        note.setAttribute('role', 'status');
        const parts: HTMLElement[] = [node('p', STYLE.text,
            `Влязъл си като „${account.name}“. Профилът още няма права на администратор. Дава ги собственикът на проекта в Supabase с един ред SQL.`)];
        if (this.admits) parts.push(node('p', STYLE.text, 'Админ на един оператор? Главният админ те добавя в бекофиса: Оператори → Админи.'));
        if (sql && ref) {
            const steps = node('ol', STYLE.steps);
            for (const step of ['Натисни „Отвори Supabase“: SQL Editor се отваря с готовия ред.',
                'Натисни Run (Ctrl + Enter).', 'Върни се тук: страницата се отключва сама.']) steps.append(node('li', '', step));
            const code = node('textarea', STYLE.code);
            Object.assign(code, { readOnly: true, rows: 8, value: sql, spellcheck: false });
            code.setAttribute('aria-label', 'SQL за Supabase');
            const open = node('a', STYLE.primary, 'Отвори Supabase ↗');
            Object.assign(open, { href: sqlEditorLink(ref, sql), target: '_blank', rel: 'noopener noreferrer' });
            const copy = button('Копирай', STYLE.secondary, () => void this.copy(code, note));
            const row = node('div', STYLE.row);
            row.append(copy, button('Провери', STYLE.secondary, () => void this.check(note, true)));
            parts.push(steps, open, code, row);
        } else {
            parts.push(node('p', STYLE.error, 'Supabase не върна номера на профила. Излез и влез отново.'));
        }
        parts.push(note, button('Друг профил', STYLE.link, () => void supabaseLogout().then(() => this.show(null))));
        this.fill('Още не си администратор', ...parts);
        this.timer = window.setInterval(() => {
            if (document.visibilityState === 'visible') void this.check(note, false);
        }, POLL_MS);
    }

    private async copy(code: HTMLTextAreaElement, note: HTMLElement): Promise<void> {
        try {
            await navigator.clipboard.writeText(code.value);
        } catch {
            code.select();
            document.execCommand('copy');
        }
        note.textContent = 'Копирано. Пусни го в SQL Editor на проекта.';
    }

    /** A new token: once the owner has run the SQL, it carries the admin mark. `asked`: say the result. */
    private async check(note: HTMLElement, asked: boolean): Promise<void> {
        if (this.checking) return;
        this.checking = true;
        if (asked) note.textContent = 'Проверявам…';
        try {
            const account = await supabaseAccount(true);
            if (!account || account.admin || (this.admits && await this.admits(account).catch(() => false))) this.show(account);
            else if (asked) note.textContent = 'Още не е администратор. Пусни реда в Supabase и опитай пак.';
        } catch (reason) {
            if (asked) note.textContent = gateError(reason);
        } finally {
            this.checking = false;
        }
    }

    private readonly onVisible = () => {
        if (document.visibilityState !== 'visible' || !this.timer) return;
        const note = this.card.querySelector<HTMLElement>('[role=status]');
        if (note) void this.check(note, false);
    };

    private stop(): void {
        window.clearInterval(this.timer);
        this.timer = 0;
    }

    private finish(account: SupabaseAccount): void {
        document.removeEventListener('visibilitychange', this.onVisible);
        this.root.remove();
        this.done(account);
    }
}
