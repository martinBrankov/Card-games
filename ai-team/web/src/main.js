/** AI Team Manager – the app shell: login, routing, header (stop switch), bottom navigation, live refresh. */
import { h, toast, confirmSheet, busy, errorText } from './ui.js';
import { t, setLang, getLang } from './i18n.js';
import { GitHub } from './github.js';
import { homeView, boardView, newTaskView, taskView, prView, WORKFLOW } from './views/tasks.js';
import { chatView, filesView, settingsView, setupView } from './views/more.js';

const KEY = { token: 'aitm.token', repo: 'aitm.repo', lang: 'aitm.lang' };
const POLL_MS = 20000;
const store = {
    get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* private mode */ } },
};

/** [href, icon, text, only in the desktop sidebar] – on a phone the bar holds five and ⚙ sits in the header. */
const NAV = [
    ['#/home', '◉', 'nav.home'],
    ['#/board', '▦', 'nav.board'],
    ['#/new', '+', 'nav.new'],
    ['#/chat', '💬', 'nav.chat'],
    ['#/files', '🗂', 'nav.files'],
    ['#/settings', '⚙', 'settings.title', true],
];

const app = {
    gh: null,
    user: null,
    config: null,
    configSha: null,
    repo: store.get(KEY.repo) ?? 'martinBrankov/Card-games',
    renderId: 0,

    get stopped() { return Boolean(this.config?.stopped); },

    go(hash) { if (location.hash === hash) this.refresh(); else location.hash = hash; },
    refresh() { render(); },
    setLang(l) { store.set(KEY.lang, l); setLang(l); render(); },
    setRepo(repo) { store.set(KEY.repo, repo); this.repo = repo; start(); },
    login(token, repo) { store.set(KEY.token, token); store.set(KEY.repo, repo); this.repo = repo; start(); },
    logout() { store.set(KEY.token, null); this.gh = null; this.user = null; render(); },
    async loadConfig() {
        const cfg = await this.gh.config().catch(() => null);
        this.config = cfg?.config ?? null;
        this.configSha = cfg?.sha ?? null;
    },
};

const root = document.getElementById('app');

async function start() {
    const token = store.get(KEY.token);
    if (!token) { app.gh = null; render(); return; }
    app.gh = new GitHub(token, app.repo);
    try {
        app.user = await app.gh.user();
        await app.loadConfig();
    } catch (e) {
        if (e.status === 401) { store.set(KEY.token, null); app.gh = null; }
        render(e);
        return;
    }
    if (!location.hash) location.hash = '#/home';
    render();
}

function route() {
    const [path, query = ''] = location.hash.replace(/^#/, '').split('?');
    const parts = path.split('/').filter(Boolean);
    return { name: parts[0] ?? 'home', arg: parts[1], params: new URLSearchParams(query) };
}

async function viewFor({ name, arg, params }) {
    switch (name) {
        case 'board': return boardView(app, params);
        case 'new': return newTaskView(app);
        case 'task': return taskView(app, Number(arg));
        case 'pr': return prView(app, Number(arg));
        case 'chat': return chatView(app);
        case 'files': return filesView(app, params);
        case 'settings': return settingsView(app);
        default: return homeView(app);
    }
}

/** Renders the current route. `silent` (polling): swap only if data changed and the user isn't typing. */
async function render(error = null, silent = false) {
    const id = ++app.renderId;
    if (!app.gh) {
        root.replaceChildren(setupView(app, error));
        return;
    }
    const r = route();
    const before = app.gh.version;
    if (!silent) root.replaceChildren(shell(r, h('div.view', h('p.muted.loading', t('common.loading')))));
    let content;
    try {
        if (silent) await app.loadConfig();
        content = await viewFor(r);
    } catch (e) {
        if (silent) return;
        content = h('div.view', h('div.card', h('p.warn', errorText(e)), h('button.btn', { onclick: () => render() }, t('common.refresh'))));
    }
    if (id !== app.renderId) return; // a newer render started
    if (silent && (app.gh.version === before || isTyping())) return;
    const y = window.scrollY;
    root.replaceChildren(shell(r, content));
    if (silent) window.scrollTo(0, y);
}

function isTyping() {
    const el = document.activeElement;
    if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return true;
    return [...document.querySelectorAll('textarea, input:not([type=checkbox]):not([type=file])')].some((x) => x.value);
}

function shell(r, content) {
    const header = h('header.top',
        h('a.brand', { href: '#/home' }, h('span.logo', '◆'), h('span', t('app'))),
        h('div.top-actions',
            h('button.lang', { onclick: () => app.setLang(getLang() === 'bg' ? 'en' : 'bg') }, getLang() === 'bg' ? 'EN' : 'BG'),
            h('a.icon', { href: '#/settings', title: t('settings.title') }, '⚙'),
            app.stopped
                ? h('button.stop.resume', { onclick: (e) => resume(e.currentTarget) }, '▶')
                : h('button.stop', { onclick: (e) => stopAll(e.currentTarget) }, t('stop.button'))));
    const banner = app.stopped ? h('div.banner', `⛔ ${t('stop.banner')}`) : null;
    // the same bar is the bottom bar on a phone and the left sidebar on a desktop (styles.css)
    const current = r.name === 'task' || r.name === 'pr' ? 'board' : r.name; // a task belongs to „Задачи“
    const nav = h('nav.bottom', NAV.map(([href, icon, key, desk]) =>
        h(`a${current === href.slice(2) ? '.on' : ''}${key === 'nav.new' ? '.plus' : ''}${desk ? '.desk' : ''}`, { href }, h('span.i', icon), h('span.l', t(key)))));
    return h('div.shell', header, banner, h('main', content), nav);
}

/** Emergency stop: config.json stopped=true, workflow disabled, its running runs cancelled. Reports each step. */
async function stopAll(button) {
    if (!(await confirmSheet(t('stop.confirm'), t('stop.button'), true))) return;
    await busy(button, async () => {
        const { gh } = app;
        const report = [];
        try {
            if (app.config) { await gh.saveConfig({ ...app.config, stopped: true }, app.configSha, 'AI Team: emergency stop'); report.push(`${t('stop.config')} ✓`); }
        } catch (e) { report.push(`${t('stop.config')} ✗ ${e.status ?? ''}`); }
        try { await gh.disableWorkflow(WORKFLOW); report.push(`${t('stop.workflow')} ✓`); } catch (e) { report.push(`${t('stop.workflow')} ✗ ${e.status ?? ''}`); }
        let cancelled = 0;
        for (const status of ['in_progress', 'queued']) {
            const runs = await gh.runs(WORKFLOW, `&status=${status}`).catch(() => ({ workflow_runs: [] }));
            for (const run of runs.workflow_runs ?? []) { try { await gh.cancelRun(run.id); cancelled++; } catch { /* already finished */ } }
        }
        report.push(`${t('stop.runs')}: ${cancelled}`);
        await app.loadConfig();
        toast(`${t('stop.result')}: ${report.join(' · ')}`, report.some((x) => x.includes('✗')) ? 'error' : 'info');
        render();
    });
}

async function resume(button) {
    if (!(await confirmSheet(t('stop.resumeConfirm'), t('stop.resume')))) return;
    await busy(button, async () => {
        if (app.config) await app.gh.saveConfig({ ...app.config, stopped: false }, app.configSha, 'AI Team: resume');
        await app.gh.enableWorkflow(WORKFLOW).catch(() => null);
        await app.loadConfig();
        render();
    });
}

setLang(store.get(KEY.lang) ?? 'bg');
window.addEventListener('hashchange', () => render());
setInterval(() => { if (app.gh && document.visibilityState === 'visible') render(null, true); }, POLL_MS);
document.addEventListener('visibilitychange', () => { if (app.gh && document.visibilityState === 'visible') render(null, true); });
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
start();
