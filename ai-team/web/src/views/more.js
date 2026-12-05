/** Views: team chat, files, settings (roles, labels, workflow, projects, language), first-run setup. */
import { h, toast, confirmSheet, busy, section, select, errorText } from '../ui.js';
import { t, getLang } from '../i18n.js';
import { LABEL, ROLES, allLabels, CLAUDE_MODELS, CLAUDE_EFFORTS, GPT_EFFORTS, agentModel } from '../model.js';
import { message, uploadFiles, WORKFLOW } from './tasks.js';
import { encodeBase64 } from '../github.js';

// ---------------------------------------------------------------- chat

/** The chat lives in a draft pull request (labelled ai-chat): @codex answers in pull requests, not in issues. */
const CHAT_BRANCH = 'ai-team/chat';

async function findChat(app) {
    const items = await app.gh.issues(LABEL.chat, 'open');
    return items.find((i) => i.pull_request) ?? null;
}

/** A never-merged draft PR on its own branch, with one small file, as the team's chat thread. */
async function createChat(app) {
    const { gh } = app;
    const base = app.config?.defaultBranch ?? 'main';
    const head = await gh.branchRef(base);
    await gh.createBranch(CHAT_BRANCH, head.object.sha).catch((e) => { if (e.status !== 422) throw e; }); // 422: already there
    const note = '# AI Team · чат\n\nТози файл държи отворен PR-а на общия чат. PR-ът не се слива.\n';
    const existing = await gh.maybe(gh.contents('ai-team/data/chat.md', CHAT_BRANCH));
    if (!existing) await gh.putFile('ai-team/data/chat.md', encodeBase64(note), 'AI Team: chat thread', undefined, CHAT_BRANCH);
    const pr = await gh.createPull({ title: app.config?.chatIssueTitle ?? 'AI Team · чат', head: CHAT_BRANCH, base, draft: true, body: 'Общ чат на AI Team Manager. Всеки коментар тук е съобщение; `@claude` и `@codex` викат агентите.\n\n**Не се слива** – PR-ът е само място за разговор.' });
    await gh.addLabels(pr.number, [LABEL.chat]);
}

export async function chatView(app) {
    const { gh } = app;
    const chat = await findChat(app);
    if (!chat) {
        return h('div.view', section(t('chat.title'),
            h('p.muted', t('chat.empty')),
            h('button.btn.primary', {
                onclick: (e) => busy(e.currentTarget, async () => {
                    await createChat(app);
                    app.refresh();
                }),
            }, t('chat.create'))));
    }
    const [comments, pulls] = await Promise.all([gh.comments(chat.number), gh.pulls().catch(() => [])]);
    const reviewable = pulls.filter((p) => p.number !== chat.number && !(p.labels ?? []).some((l) => l.name === LABEL.chat));
    const input = h('textarea', { rows: 2, placeholder: t('chat.placeholder') });
    let mention = 'none';
    const attach = h('input', { type: 'file', multiple: true, accept: 'image/*,*/*' });
    const send = h('button.btn.primary', {
        onclick: (e) => busy(e.currentTarget, async () => {
            let text = input.value.trim();
            const files = [...attach.files];
            if (!text && !files.length && !mention.startsWith('review:')) return;
            if (mention !== 'none' && !(await confirmSheet(t('chat.mentionNote')))) return;
            if (files.length) {
                const paths = await uploadFiles(app, files, 'shared');
                const links = paths.map((p) => {
                    const url = `https://github.com/${gh.repo}/blob/${app.config?.defaultBranch ?? 'main'}/${p}?raw=true`;
                    return /\.(png|jpe?g|gif|webp|svg)$/i.test(p) ? `![${p.split('/').pop()}](${url})` : `[${p.split('/').pop()}](${url})`;
                });
                text = [text, ...links].filter(Boolean).join('\n');
            }
            if (mention.startsWith('review:')) {
                // Codex answers only „@codex review“ in pull requests: ask on that PR, leave a note here
                const pr = Number(mention.slice(7));
                await gh.comment(pr, `@codex review ${text}`.trim());
                await gh.comment(chat.number, `${t('chat.reviewAsked')} #${pr}${text ? `: ${text}` : ''}`);
            } else {
                await gh.comment(chat.number, mention === 'none' ? text : `@claude ${text}`);
            }
            input.value = '';
            attach.value = '';
            app.refresh();
        }),
    }, t('common.send'));

    const reset = h('button.btn.ghost.small', {
        onclick: async (e) => {
            if (!(await confirmSheet(`${t('chat.resetConfirm')} #${chat.number}.`, t('chat.reset')))) return;
            await busy(e.currentTarget, async () => {
                await gh.closePull(chat.number);
                await createChat(app);
                app.refresh();
            });
        },
    }, `🧹 ${t('chat.reset')}`);
    const view = h('div.view.chat-view',
        h('div.row.between', h('small.muted', `${t('chat.title')} · PR #${chat.number}`), reset),
        h('div.timeline.chat', comments.length ? comments.map((c) => message(app, c)) : h('p.muted', t('chat.empty'))),
        h('div.composer',
            input,
            h('div.row',
                select([['none', t('task.mentionNone')], ['claude', '@claude'], ...reviewable.map((p) => [`review:${p.number}`, `${t('chat.codexReview')} #${p.number}`])], mention, (v) => { mention = v; }),
                h('label.btn.ghost.small.file', '📎', attach),
                send),
            h('small.muted', t('chat.mentionNote'), ' · ', h('a', { href: chat.html_url, target: '_blank', rel: 'noopener' }, t('common.github')))));
    requestAnimationFrame(() => window.scrollTo(0, document.body.scrollHeight));
    return view;
}

// ---------------------------------------------------------------- files

const IMAGE = /\.(png|jpe?g|gif|webp|svg)$/i;
/** The two roots of the Files tab: the tasks' assets (uploads, GPT's pictures) and the games' asset packs. */
const GAME_PACKS = 'app/public/asset-packs';

/** A picture straight from GitHub (public repository: no API request per thumbnail). */
const rawUrl = (app, path) => `https://raw.githubusercontent.com/${app.gh.repo}/${app.config?.defaultBranch ?? 'main'}/${path.split('/').map(encodeURIComponent).join('/')}`;

export async function filesView(app, params) {
    const { gh } = app;
    const base = app.config?.paths?.assets ?? 'ai-team/data/assets';
    const path = params.get('path');
    const go = (p) => app.go(p ? `#/files?path=${encodeURIComponent(p)}` : '#/files');

    const folderInput = h('input', { value: path?.startsWith(`${base}/`) ? path.slice(base.length + 1) : 'shared', placeholder: t('files.folder') });
    const upload = h('input', {
        type: 'file', multiple: true,
        onchange: (e) => busy(null, async () => {
            const folder = folderInput.value.trim().replace(/^\/+|\/+$/g, '') || 'shared';
            await uploadFiles(app, [...e.target.files], folder);
            toast(t('files.uploaded'));
            go(`${base}/${folder}`);
        }),
    });
    const uploadSection = section(t('files.upload'), h('label', t('files.folder')), folderInput, h('label.btn.primary.file', t('files.upload'), upload));

    if (!path) {
        return h('div.view',
            section(t('files.title'),
                h('ul.list',
                    h('li', { onclick: () => go(base) }, h('b', `📁 ${t('files.taskAssets')}`), h('small', base)),
                    h('li', { onclick: () => go(GAME_PACKS) }, h('b', `🎮 ${t('files.gameAssets')}`), h('small', GAME_PACKS)))),
            uploadSection);
    }

    const entry = await gh.maybe(gh.contents(path));
    if (entry && !Array.isArray(entry)) return fileView(app, entry);
    const items = (entry ?? []).filter((x) => x.name !== '.gitkeep').sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'dir' ? -1 : 1));
    const dirs = items.filter((x) => x.type === 'dir');
    const images = items.filter((x) => x.type === 'file' && IMAGE.test(x.name));
    const others = items.filter((x) => x.type === 'file' && !IMAGE.test(x.name));
    const up = path === base || path === GAME_PACKS ? null : path.split('/').slice(0, -1).join('/');

    return h('div.view',
        section(t('files.title'),
            h('small.muted', path),
            h('ul.list',
                h('li', { onclick: () => go(up) }, up ? '⬆ ..' : `⬆ ${t('files.title')}`),
                dirs.map((x) => h('li', { onclick: () => go(x.path) }, `📁 ${x.name}`)),
                others.map((x) => h('li', { onclick: () => go(x.path) }, `📄 ${x.name}`, h('small', `${Math.ceil(x.size / 1024)} KB`))),
                items.length ? null : h('li.muted', t('files.empty'))),
            images.length ? h('div.thumbs', images.map((x) => h('button.thumb', { onclick: () => go(x.path) },
                h('img', { src: rawUrl(app, x.path), alt: x.name, loading: 'lazy' }),
                h('small', x.name)))) : null),
        path.startsWith(base) ? uploadSection : null);
}

async function fileView(app, file) {
    const isImage = /\.(png|jpe?g|gif|webp|svg)$/i.test(file.name);
    const isText = /\.(md|txt|json|js|ts|css|html|ya?ml|py|sh|csv)$/i.test(file.name);
    let preview = null;
    if (isImage || isText) {
        const blob = await app.gh.rawFile(file.path).catch(() => null);
        if (blob && isImage) preview = h('img.preview', { src: URL.createObjectURL(blob), alt: file.name });
        if (blob && isText) preview = h('pre.diff', await blob.text());
    }
    const dir = file.path.split('/').slice(0, -1).join('/');
    return h('div.view', section(file.name,
        h('small.muted', `${file.path} · ${Math.ceil(file.size / 1024)} KB`),
        preview,
        h('div.row',
            h('button.btn.ghost.small', { onclick: () => app.go(`#/files?path=${encodeURIComponent(dir)}`) }, t('common.back')),
            h('a.btn.small', { href: file.html_url, target: '_blank', rel: 'noopener' }, t('common.github')))));
}

// ---------------------------------------------------------------- settings

/**
 * Model and effort per agent. Claude: the workflow reads them from config.json on every run (--model,
 * CLAUDE_CODE_EFFORT_LEVEL). GPT/Codex: Codex chooses its model in its own UI, so the choice is shown
 * next to its prompts and written into them.
 */
function modelsSection(app, config, sha) {
    const pick = { claude: agentModel(config, 'claude'), gpt: agentModel(config, 'gpt') };
    const effortLabel = (e) => (e ? t(`effort.${e}`) : t('models.default'));
    return section(t('models.title'),
        h('div.model-agent',
            h('b', t('agent.claude')),
            h('label', t('models.model')),
            select(CLAUDE_MODELS, pick.claude.model, (v) => { pick.claude.model = v; }),
            h('label', t('models.effort')),
            select(CLAUDE_EFFORTS.map((e) => [e, effortLabel(e)]), pick.claude.effort, (v) => { pick.claude.effort = v; }),
            h('small.muted', t('models.claudeNote'))),
        h('div.model-agent',
            h('b', t('agent.gpt')),
            h('label', t('models.model')),
            h('input', { value: pick.gpt.model, placeholder: t('models.default'), oninput: (e) => { pick.gpt.model = e.target.value.trim(); } }),
            h('label', t('models.effort')),
            select(GPT_EFFORTS.map((e) => [e, effortLabel(e)]), pick.gpt.effort, (v) => { pick.gpt.effort = v; }),
            h('small.muted', t('models.gptNote'))),
        h('button.btn.primary', {
            onclick: (e) => busy(e.currentTarget, async () => {
                for (const agent of ['claude', 'gpt']) Object.assign(config.agents[agent], pick[agent]);
                await app.gh.saveConfig(config, sha, `AI Team: models – Claude ${pick.claude.model} / ${pick.claude.effort}, GPT ${pick.gpt.model || 'default'} / ${pick.gpt.effort || 'default'}`);
                toast(t('common.done'));
                await app.loadConfig();
                app.refresh();
            }),
        }, t('settings.saveConfig')));
}

export async function settingsView(app) {
    const { gh } = app;
    const [wf, repos, cfg] = await Promise.all([gh.maybe(gh.workflow(WORKFLOW), true), gh.myRepos().catch(() => []), gh.config().catch(() => null)]);
    const config = cfg?.config ? structuredClone(cfg.config) : null;

    const lang = section(t('settings.language'), select([['bg', 'Български'], ['en', 'English']], getLang(), (v) => app.setLang(v)));

    const repoSel = section(t('settings.projects'),
        h('ul.list', repos.slice(0, 30).map((r) => h(`li${r.full_name === gh.repo ? '.on' : ''}`, { onclick: () => app.setRepo(r.full_name) },
            h('b', r.full_name), h('small', `${r.open_issues_count} open · ${r.private ? 'private' : 'public'} · ${new Date(r.pushed_at).toLocaleDateString()}`)))));

    const roles = config ? section(t('settings.roles'),
        ['gpt', 'claude'].map((agent) => h('div.roles',
            h('b', t(`agent.${agent}`)),
            h('div.chips', ROLES.map((r) => {
                const on = config.agents[agent].roles.includes(r);
                return h(`button.chip${on ? '.on' : ''}`, {
                    type: 'button',
                    onclick: (e) => {
                        const list = config.agents[agent].roles;
                        const i = list.indexOf(r);
                        if (i >= 0) list.splice(i, 1); else list.push(r);
                        e.currentTarget.classList.toggle('on');
                    },
                }, t(`role.${r}`));
            })))),
        h('label', t('settings.maxRevisions')),
        h('input', { type: 'number', min: 0, max: 10, value: String(config.maxRevisions ?? 3), oninput: (e) => { config.maxRevisions = Math.max(0, Math.min(10, Number(e.target.value) || 0)); } }),
        h('button.btn.primary', {
            onclick: (e) => busy(e.currentTarget, async () => {
                await gh.saveConfig(config, cfg.sha, 'AI Team: roles / settings from the panel');
                toast(t('common.done'));
                await app.loadConfig();
                app.refresh();
            }),
        }, t('settings.saveConfig'))) : section(t('settings.roles'), h('p.warn', t('settings.noConfig')));

    const models = config ? modelsSection(app, config, cfg.sha) : null;

    const workflow = section(t('settings.workflow'),
        h('p', wf ? `${wf.path} · ${wf.state}` : t('err.notFound')),
        wf ? h('button.btn', {
            onclick: (e) => busy(e.currentTarget, async () => {
                if (wf.state === 'active') await gh.disableWorkflow(WORKFLOW); else await gh.enableWorkflow(WORKFLOW);
                app.refresh();
            }),
        }, wf.state === 'active' ? t('settings.disable') : t('settings.enable')) : null);

    const labels = section(t('settings.labelsDone'),
        h('button.btn', {
            onclick: (e) => busy(e.currentTarget, async () => {
                const have = new Set((await gh.labels()).map((l) => l.name));
                const missing = allLabels().filter((l) => !have.has(l.name));
                for (const l of missing) await gh.createLabel(l);
                toast(`${t('settings.labelsDone')}: +${missing.length}`);
            }),
        }, t('settings.labels')));

    const account = section('GitHub',
        h('p', `@${app.user?.login ?? '?'} · ${gh.repo}`),
        h('a.btn.ghost.small', { href: `https://github.com/${gh.repo}/blob/main/ai-team/README.md`, target: '_blank', rel: 'noopener' }, t('settings.guide')),
        h('button.btn.danger.small', {
            onclick: async () => { if (await confirmSheet(t('settings.logout'), t('settings.logout'), true)) app.logout(); },
        }, t('settings.logout')));

    return h('div.view.settings-view', lang, models, roles, workflow, labels, repoSel, account);
}

// ---------------------------------------------------------------- first run

export function setupView(app, error = null) {
    const token = h('input', { type: 'password', placeholder: 'github_pat_…', autocomplete: 'off' });
    const repo = h('input', { value: app.repo || 'martinBrankov/Card-games' });
    return h('div.view.setup',
        h('div.card.form',
            h('h1', t('app')),
            h('h2', t('setup.title')),
            h('p', t('setup.text')),
            error ? h('p.warn', errorText(error)) : null,
            h('label', t('setup.token')), token,
            h('label', t('setup.repo')), repo,
            h('small.muted', t('setup.perms')),
            h('a.small', { href: 'https://github.com/settings/personal-access-tokens/new', target: '_blank', rel: 'noopener' }, `${t('setup.how')} ↗`),
            h('button.btn.primary.wide', {
                onclick: () => {
                    if (!token.value.trim() || !/^[\w.-]+\/[\w.-]+$/.test(repo.value.trim())) return;
                    app.login(token.value.trim(), repo.value.trim());
                },
            }, t('setup.connect')),
            select([['bg', 'Български'], ['en', 'English']], getLang(), (v) => app.setLang(v))));
}
