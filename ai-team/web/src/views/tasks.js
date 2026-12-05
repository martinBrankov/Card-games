/** Views about work: home (agents, runs, PRs), Kanban board, new task, task detail, pull request. */
import { h, toast, confirmSheet, copy, busy, statusPill, pill, agentDot, activityMark, select, section, errorText, place, split } from '../ui.js';
import { t, getLang } from '../i18n.js';
import {
    STATUSES, EXECUTORS, PRIORITIES, LABEL, taskFromIssue, formatBody, labelsFor, withLabel, fileConflicts, linkedIssues,
    authorKind, commentKind, buildPrompt, mentionComment, integrationState, markdownLite, safeFileName, ago, lines, taskProgress, latestLinks,
    gamesFromJson, gameLinks, siteLinks,
    activityOf, agentModel, prConflicts, conflictsComment,
} from '../model.js';
import { fileToBase64 } from '../github.js';

const CODEX_URL = 'https://chatgpt.com/codex';
const CLAUDE_URL = 'https://claude.ai/code';
export const WORKFLOW = 'ai-team.yml';
const MAX_FILE = 20 * 1024 * 1024;

const CATALOG_TTL = 5 * 60 * 1000;
let catalogCache = null; // { repo, at, games } – the board polls every 20 s, the catalog rarely changes

const settle = (p) => p.then((value) => ({ ok: true, value }), (error) => ({ ok: false, error }));

/** All tasks (issues labelled ai-task). */
export async function loadTasks(gh, state = 'open') {
    const issues = await gh.issues(LABEL.task, state);
    return issues.filter((i) => !i.pull_request).map(taskFromIssue);
}

// ---------------------------------------------------------------- home

/** The games of the site the panel is deployed with (cached for a few minutes). */
async function loadGames(gh) {
    if (catalogCache?.repo === gh.repo && Date.now() - catalogCache.at < CATALOG_TTL) return catalogCache.games;
    // the site the panel is part of (/team/) lists its games: games.json, made by the app's build from the game folders
    const res = await fetch(new URL('../games.json', location.href), { cache: 'no-cache' });
    if (!res.ok) throw new Error(`games.json: ${res.status}`);
    const games = gamesFromJson(await res.text());
    catalogCache = { repo: gh.repo, at: Date.now(), games };
    return games;
}

/** Links to every game (play + its edit view), plus the edit view and the documentation of the whole site. */
function gamesCard(app, games) {
    const site = siteLinks(app.repo);
    const open = { target: '_blank', rel: 'noopener' };
    const list = games.ok && games.value.length
        ? h('ul.games', games.value.map((g) => {
            const l = gameLinks(app.repo, g.id);
            return h('li', h('span.game-name', g.name),
                h('a.btn.ghost.small', { href: l.play, ...open }, `🎮 ${t('games.play')}`),
                h('a.btn.ghost.small', { href: l.edit, ...open }, `✏️ ${t('games.edit')}`));
        }))
        : h('p.muted', games.ok ? t('games.none') : errorText(games.error));
    return section(t('home.games'),
        h('div.actions.site-links',
            h('a.btn', { href: site.edit, ...open }, `✏️ ${t('games.editView')}`),
            h('a.btn.ghost', { href: site.docs, ...open }, `📖 ${t('games.docs')}`)),
        list);
}

export async function homeView(app) {
    const { gh } = app;
    const [user, repo, tasks, prs, wf, runs, secret, comments, reviewComments, games] = await Promise.all([
        settle(gh.user()), settle(gh.repoInfo()), settle(loadTasks(gh)), settle(gh.pulls()),
        settle(gh.workflow(WORKFLOW)), settle(gh.runs(WORKFLOW)), settle(gh.secret('CLAUDE_CODE_OAUTH_TOKEN')),
        settle(gh.recentComments()), settle(gh.recentReviewComments()), settle(loadGames(gh)),
    ]);

    const secretOk = secret.ok ? true : secret.error?.status === 404 ? false : null;
    const wfOk = wf.ok ? wf.value.state === 'active' : wf.error?.status === 404 ? false : null;
    const lastRun = runs.ok ? runs.value.workflow_runs?.[0] : null;
    const recent = [...(comments.ok ? comments.value : []), ...(reviewComments.ok ? reviewComments.value : [])]
        .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));
    const codexWrites = recent.filter((c) => authorKind(c.user, app.config) === 'gpt');
    // Claude writing here proves the token works, even when the panel may not read secrets
    const claudeWrites = recent.filter((c) => authorKind(c.user, app.config) === 'claude');

    const cards = [
        agentCard('github', 'github', integrationState([
            { id: t('check.token'), ok: user.ok },
            { id: t('check.push'), ok: repo.ok ? Boolean(repo.value.permissions?.push) : null },
        ]), [gh.rate ? `${t('check.rate')}: ${gh.rate.remaining}/${gh.rate.limit}` : null, user.ok ? `@${user.value.login}` : null]),
        agentCard('claude', 'claude', integrationState([
            { id: t('check.workflow'), ok: wfOk },
            // the secret is checked only when the token may read secrets; otherwise Claude's own replies count
            ...(secretOk === null ? [] : [{ id: t('check.secret'), ok: secretOk }]),
            { id: t('check.claudeSeen'), ok: claudeWrites.length ? true : secretOk === false ? false : null },
        ]), [
            claudeWrites[0] ? `${ago(claudeWrites[0].updated_at, getLang())} · ${claudeWrites[0].user.login}` : null,
            lastRun ? `${t('check.lastRun')}: ${runLabel(lastRun)} · ${ago(lastRun.created_at, getLang())}` : null,
        ]),
        agentCard('gpt', 'gpt', integrationState([
            { id: t('check.codexSeen'), ok: codexWrites.length ? true : null },
        ]), [codexWrites[0] ? `${ago(codexWrites[0].updated_at, getLang())} · ${codexWrites[0].user.login}` : null, t('check.codexNote')], 'state.seen'),
    ];

    const counts = {};
    for (const task of tasks.ok ? tasks.value : []) counts[task.status] = (counts[task.status] ?? 0) + 1;

    const runList = runs.ok && runs.value.workflow_runs?.length
        ? h('ul.list', runs.value.workflow_runs.slice(0, 6).map((r) => h('li',
            h('a', { href: r.html_url, target: '_blank', rel: 'noopener' },
                h(`span.run.${r.status === 'completed' ? r.conclusion ?? 'completed' : r.status}`), ' ', r.display_title),
            h('small', `${runLabel(r)} · ${r.event} · ${ago(r.created_at, getLang())}`))))
        : h('p.muted', runs.ok || runs.error?.status === 404 ? t('home.noRuns') : errorText(runs.error));

    const openPrs = prs.ok ? prs.value.filter((p) => !(p.labels ?? []).some((l) => l.name === LABEL.chat)) : [];
    const prList = prs.ok && openPrs.length
        ? h('ul.list', openPrs.slice(0, 8).map((p) => h('li', { onclick: () => app.go(`#/pr/${p.number}`) },
            h('b', `#${p.number} `), p.title,
            h('small', `${p.head.ref}${p.draft ? ` · ${t('pr.draft')}` : ''} · ${ago(p.updated_at, getLang())}`))))
        : h('p.muted', prs.ok ? t('home.noPrs') : errorText(prs.error));

    // phone: one column in this order; desktop: agents on top, games | counts, runs, PRs
    return h('div.view.home-view',
        section(t('home.agents'), h('div.agents', cards)),
        split(
            place(1, gamesCard(app, games)),
            [
                place(2, section(t('home.counts'), h('div.counts', STATUSES.map((s) => h('button.count', { onclick: () => app.go('#/board') },
                    h('b', counts[s] ?? 0), statusPill(s)))))),
                place(3, section(t('home.runs'), runList)),
                place(4, section(t('home.prs'), prList)),
            ],
            '.even'));
}

function runLabel(r) {
    return r.status === 'completed' ? t(`run.${r.conclusion}`) : t(`run.${r.status}`);
}

/** okText: what "ok" means when the checks can only see activity, not the connection itself. */
function agentCard(id, cls, { state, checks }, notes, okText = 'state.ok') {
    return h(`div.agent.${cls}`,
        h('div.agent-head', agentDot(cls), h('b', t(`agent.${id}`)), h(`span.state.${state}`, t(state === 'ok' ? okText : `state.${state}`))),
        h('ul.checks', checks.map((c) => h('li', h(`span.ck.${c.ok === true ? 'yes' : c.ok === false ? 'no' : 'unk'}`), c.id, c.note ? h('small', ` – ${c.note}`) : null))),
        notes.filter(Boolean).map((n) => h('small.note', n)));
}

// ---------------------------------------------------------------- board

export async function boardView(app, params) {
    const showClosed = params.get('closed') === '1';
    const tasks = await loadTasks(app.gh, showClosed ? 'all' : 'open');
    const cols = STATUSES.filter((s) => showClosed || (s !== 'completed' && s !== 'failed') || tasks.some((x) => x.status === s));
    return h('div.view.board-view',
        h('div.row.board-bar',
            h('label.check', h('input', { type: 'checkbox', checked: showClosed, onchange: (e) => app.go(e.target.checked ? '#/board?closed=1' : '#/board') }), t('board.closed')),
            h('button.btn.primary.small', { onclick: () => app.go('#/new') }, `+ ${t('nav.new')}`)),
        h('div.board', cols.map((s) => {
            const items = tasks.filter((x) => x.status === s);
            return h(`div.col${items.length ? '' : '.empty'}`, h('div.col-head', h('span.row', activityMark(activityOf(s)), statusPill(s)), h('small', items.length)),
                items.length ? items.map((task) => taskCard(app, task)) : h('p.muted.small', t('board.empty')));
        })));
}

function taskCard(app, task) {
    const act = activityOf(task.status);
    return h(`div.task-card.prio-${task.priority}${act ? `.is-${act}` : ''}`, { onclick: () => app.go(`#/task/${task.number}`) },
        h('div.row.between', h('span.row', activityMark(act, true), h('small.key', task.key)), task.executor ? h('span.exec', agentDot(task.executor === 'both' ? 'both' : task.executor), t(`exec.${task.executor}`)) : null),
        h('div.title', task.title),
        h('small.muted', `${t(`prio.${task.priority}`)} · ${ago(task.updatedAt, getLang())}${task.comments ? ` · 💬 ${task.comments}` : ''}${task.stopped ? ' · ⛔' : ''}`));
}

// ---------------------------------------------------------------- new task

export async function newTaskView(app) {
    const open = await loadTasks(app.gh).catch(() => []);
    const f = {
        title: h('input', { placeholder: t('new.name'), required: true }),
        description: h('textarea', { rows: 5, placeholder: t('new.description') }),
        criteria: h('textarea', { rows: 3, placeholder: t('new.criteria') }),
        files: h('textarea', { rows: 2, placeholder: t('new.files'), oninput: () => showConflicts() }),
        attach: h('input', { type: 'file', multiple: true }),
        start: h('input', { type: 'checkbox' }),
    };
    let executor = 'both';
    let priority = 'normal';
    const conflictBox = h('div');
    const showConflicts = () => {
        const hits = fileConflicts(lines(f.files.value), open);
        conflictBox.replaceChildren(...(hits.length ? [h('p.warn', t('new.conflict'), h('br'), hits.map((x) => `${x.path} → ${x.task.key}`).join(', '))] : []));
    };

    const create = h('button.btn.primary.wide', { type: 'submit' }, t('new.create'));
    const form = h('form.card.form', {
        onsubmit: async (e) => {
            e.preventDefault();
            if (!f.title.value.trim()) return;
            const big = [...f.attach.files].find((x) => x.size > MAX_FILE);
            if (big) { toast(`${big.name}: ${t('files.tooBig')}`, 'error'); return; }
            const autoStart = f.start.checked && executor === 'claude';
            if (autoStart && !(await confirmStart('claude'))) return;
            await busy(create, async () => {
                const data = { description: f.description.value, criteria: lines(f.criteria.value), files: lines(f.files.value), attachments: [] };
                const issue = await app.gh.createIssue({ title: f.title.value.trim(), body: formatBody(data), labels: labelsFor({ executor, priority }) });
                if (f.attach.files.length) {
                    data.attachments = await uploadFiles(app, [...f.attach.files], `AT-${issue.number}`);
                    await app.gh.updateIssue(issue.number, { body: formatBody(data) });
                }
                const task = taskFromIssue({ ...issue, body: formatBody(data) });
                if (autoStart) await startAgent(app, task, 'claude');
                toast(`${t('new.created')}: ${task.key}`);
                app.go(`#/task/${issue.number}`);
            });
        },
    },
    h('h2', t('new.title')),
    f.title, f.description, f.criteria, f.files, conflictBox,
    h('label', t('new.executor')), chips(EXECUTORS.map((x) => [x, t(`exec.${x}`)]), executor, (v) => { executor = v; }),
    h('label', t('new.priority')), chips(PRIORITIES.map((x) => [x, t(`prio.${x}`)]), priority, (v) => { priority = v; }),
    h('label', t('new.attach')), f.attach,
    h('label.check', f.start, t('new.startNow')),
    create);
    return h('div.view.narrow', form);
}

function chips(options, value, onchange) {
    const box = h('div.chips');
    for (const [v, label] of options) {
        box.append(h(`button.chip${v === value ? '.on' : ''}`, {
            type: 'button',
            onclick: (e) => { box.querySelectorAll('.chip').forEach((c) => c.classList.remove('on')); e.currentTarget.classList.add('on'); onchange(v); },
        }, label));
    }
    return box;
}

/** Uploads files to ai-team/data/assets/<folder>/ on the default branch; returns their repo paths. */
export async function uploadFiles(app, files, folder) {
    const base = app.config?.paths?.assets ?? 'ai-team/data/assets';
    const paths = [];
    for (const file of files) {
        const path = `${base}/${folder}/${Date.now().toString(36)}-${safeFileName(file.name)}`;
        await app.gh.putFile(path, await fileToBase64(file), `AI Team: upload ${file.name} (${folder})`);
        paths.push(path);
    }
    return paths;
}

function confirmStart(executor) {
    return confirmSheet(executor === 'claude' ? t('task.startClaudeConfirm') : t('task.gptMentionConfirm'));
}

/**
 * Starts an agent on a task. Claude: an "@claude" comment (runs the AI Team workflow).
 * GPT: an "@codex" comment (Codex app, if connected) – the copy-and-open path is always offered too.
 */
export async function startAgent(app, task, agent, kind = agent === 'gpt' ? 'spec' : 'implement', extra = {}) {
    const prompt = buildPrompt(kind, { task, repo: app.gh.repo, config: app.config, agent, ...extra });
    await app.gh.comment(task.number, mentionComment(agent, prompt, kind === 'revise' ? 'revision' : 'start'));
    const next = kind === 'revise' ? 'revision-required' : 'assigned';
    if (task.status !== next) await app.gh.setLabels(task.number, withLabel(task.labels, 'status:', next));
}

// ---------------------------------------------------------------- task detail

export async function taskView(app, number) {
    const { gh } = app;
    const [issue, comments, open, pulls, branches, runs] = await Promise.all([
        gh.issue(number), gh.comments(number), loadTasks(gh).catch(() => []),
        gh.pulls('all').catch(() => []), gh.maybe(gh.branchesMatching(`claude/issue-${number}-`)).then((x) => x ?? []).catch(() => []),
        gh.runs(WORKFLOW, '', 50).then((x) => x.workflow_runs ?? []).catch(() => undefined),
    ]);
    const task = taskFromIssue(issue);
    const prs = pulls.filter((p) => linkedIssues({ body: p.body, branch: p.head.ref, title: p.title }).includes(number));
    const prBranches = new Set(prs.map((p) => p.head.ref));
    const loose = branches.map((b) => b.ref.replace('refs/heads/', '')).filter((b) => !prBranches.has(b));
    const conflicts = fileConflicts(task.files, open, number);
    const setLabel = (prefix) => (v) => busy(null, async () => { await gh.setLabels(number, withLabel(task.labels, prefix, v)); app.refresh(); });

    const prompts = {
        spec: () => buildPrompt('spec', { task, repo: gh.repo, config: app.config, agent: 'gpt' }),
        review: (pr) => buildPrompt('review', { task, repo: gh.repo, config: app.config, agent: 'gpt', pr }),
        implement: () => buildPrompt('implement', { task, repo: gh.repo, config: app.config, agent: 'claude' }),
    };
    const listedPr = prs.find((p) => p.state === 'open') ?? null;
    const latestPr = listedPr ?? prs[0];
    // the open PR in full: only GET /pulls/<n> says whether it has merge conflicts (`mergeable`)
    const [fullPr, prComments] = listedPr
        ? await Promise.all([gh.maybe(gh.pull(listedPr.number)).catch(() => null), gh.comments(listedPr.number).catch(() => [])])
        : [null, []];
    const openPr = fullPr?.state === 'open' ? fullPr : listedPr;
    const progress = taskProgress({ task, comments: [...comments, ...prComments], openPr, config: app.config, runs });
    const linkPrComments = latestPr && latestPr !== listedPr ? await gh.comments(latestPr.number).catch(() => []) : prComments;
    const links = linksCard(latestLinks([...comments, ...linkPrComments, ...prs], gh.repo));

    const specBox = h('textarea', { rows: 4, placeholder: t('task.pasteSpec') });
    const specToClaude = h('input', { type: 'checkbox', checked: true });
    const commentBox = h('textarea', { rows: 3, placeholder: t('task.comment') });
    let mention = 'none';

    const nowCard = progressCard(app, task, progress, prompts, { specBox, specToClaude, commentBox });

    const actions = h('details.card.more', h('summary', t('task.more')),
        h('div.actions',
            h('button.btn.claude', {
                disabled: task.stopped || app.stopped,
                onclick: async (e) => { if (await confirmSheet(t('task.startClaudeConfirm'))) await busy(e.currentTarget, async () => { await startAgent(app, task, 'claude'); app.refresh(); }); },
            }, t('task.startClaude')),
            h('button.btn.ghost.claude-line', { onclick: () => openWith(prompts.implement(), CLAUDE_URL) }, t('task.openClaude')),
            h('button.btn.gpt', { onclick: () => openWith(latestPr ? prompts.review(latestPr.number) : prompts.spec(), CODEX_URL) }, latestPr ? `${t('task.openCodex')} (PR #${latestPr.number})` : `${t('task.gptSpec')} – ${t('task.openCodex')}`),
        ),
        h('p.muted.small', t('task.semiNote')),
        progress.next.action === 'spec' ? null : [
        specBox,
        h('div.row',
            h('label.check', specToClaude, t('task.specToClaude')),
            h('button.btn.small', {
                onclick: (e) => busy(e.currentTarget, async () => {
                    const text = specBox.value.trim();
                    if (!text) return;
                    await gh.comment(number, `<!-- ai-team:spec -->\n## Техническо задание\n_(GPT, поставено от ${app.user?.login ?? 'човек'})_\n\n${text}`);
                    if (specToClaude.checked && !task.stopped && !app.stopped) await startAgent(app, task, 'claude');
                    app.refresh();
                }),
            }, t('task.postSpec'))),
        ],
        h('div.row',
            h('label.btn.ghost.small.file', t('task.attachMore'), h('input', {
                type: 'file', multiple: true,
                onchange: (e) => busy(null, async () => {
                    const paths = await uploadFiles(app, [...e.target.files], task.key);
                    await gh.updateIssue(number, { body: formatBody({ ...task, attachments: [...task.attachments, ...paths] }) });
                    toast(t('files.uploaded'));
                    app.refresh();
                }),
            })),
            h('button.btn.ghost.small', {
                onclick: () => busy(null, async () => {
                    await gh.setLabels(number, task.stopped ? task.labels.filter((l) => l !== LABEL.stop) : [...task.labels, LABEL.stop]);
                    app.refresh();
                }),
            }, task.stopped ? t('task.unstopTask') : t('task.stopTask'))));

    const prSection = section(t('task.prs'),
        prs.length || loose.length ? h('ul.list',
            prs.map((p) => h('li', { onclick: () => app.go(`#/pr/${p.number}`) }, h('b', `#${p.number} `), p.title,
                h('small', `${p.merged_at ? t('pr.merged') : p.state === 'closed' ? t('pr.closed') : p.head.ref}`))),
            loose.map((b) => h('li', h('code', b), h('button.btn.small', {
                onclick: (e) => busy(e.currentTarget, async () => {
                    const pr = await gh.createPull({ title: `${task.key}: ${task.title}`, head: b, base: app.config?.defaultBranch ?? 'main', body: `Closes #${number}\n\n<!-- ai-team:pr -->` });
                    app.go(`#/pr/${pr.number}`);
                }),
            }, t('task.createPr'))))) : h('p.muted', t('task.noPrs')));

    const history = section(t('task.history'),
        h('div.timeline', comments.map((c) => message(app, c))),
        commentBox,
        h('div.row',
            h('span.small', t('task.mention')),
            select([['none', t('task.mentionNone')], ['claude', '@claude'], ...(openPr ? [['review', `${t('chat.codexReview')} #${openPr.number}`]] : [])], mention, (v) => { mention = v; }),
            h('button.btn.primary.small', {
                onclick: (e) => busy(e.currentTarget, async () => {
                    const text = commentBox.value.trim();
                    if (!text && mention !== 'review') return;
                    if (mention !== 'none' && !(await confirmStart(mention === 'review' ? 'gpt' : 'claude'))) return;
                    if (mention === 'review' && openPr) await gh.comment(openPr.number, `@codex review ${text}`.trim());
                    else await gh.comment(number, mention === 'none' ? text : `@claude ${text}`);
                    commentBox.value = '';
                    app.refresh();
                }),
            }, t('common.send'))));

    const details = h('details.card.more',
        h('summary', t('task.details')),
        h('div.meta',
            h('label', t('task.status'), select(STATUSES.map((s) => [s, t(`status.${s}`)]), task.status, setLabel('status:'))),
            h('label', t('task.executor'), select(EXECUTORS.map((x) => [x, t(`exec.${x}`)]), task.executor ?? '', setLabel('agent:'))),
            h('label', t('task.priority'), select(PRIORITIES.map((x) => [x, t(`prio.${x}`)]), task.priority, setLabel('prio:'))),
            h('small.muted', `${t('task.author')}: @${task.author} · `, h('a', { href: task.url, target: '_blank', rel: 'noopener' }, t('common.github')))),
        task.description ? [h('h2', t('task.description')), h('div.md', { html: markdownLite(task.description) })] : null,
        task.criteria.length ? [h('h2', t('task.criteria')), h('ul.plain', task.criteria.map((c) => h('li', `☐ ${c}`)))] : null,
        task.files.length ? [h('h2', t('task.files')), h('ul.plain', task.files.map((f) => h('li', h('code', f))))] : null,
        task.attachments.length ? [h('h2', t('task.attachments')), h('ul.plain', task.attachments.map((p) => h('li', h('a', { href: `#/files?path=${encodeURIComponent(p)}` }, p.split('/').pop()))))] : null);

    const title = h('div.card.task-title',
        h('div.row.between', h('small.key', task.key), statusPill(task.status)),
        h('h1', task.title),
        h('small.muted', `${task.executor ? t(`exec.${task.executor}`) : t('exec.none')} · ${t(`prio.${task.priority}`)}`));
    const fixingConflicts = progress.next.action === 'working' && progress.last?.kind === 'conflicts';
    const prCard = fullPr?.state === 'open' ? await openPrCard(app, fullPr, fixingConflicts) : null;
    const conflictNote = conflicts.length ? h('p.warn', `${t('task.conflicts')}: `, conflicts.map((x) => `${x.path} → ${x.task.key}`).join(', ')) : null;

    // phone: title, links, PR, next step, details…, history; desktop: the work on the left, decisions and data on the right
    return h('div.view.task-view', split(
        [place(1, title), place(4, nowCard), place(5, conflictNote), place(9, history)],
        [place(2, links), place(3, prCard), place(6, details), place(7, actions), place(8, prSection)]));
}

/**
 * The task's open pull request inside the task: title, branch, size, checks, and the decision buttons
 * (approve = squash-merge into main, see the changes, reject) – Martin decides without leaving the task.
 * With merge conflicts approve is off and „Оправи конфликтите“ comes first (or a note while Claude fixes them).
 * `pr` = the full PR (GET /pulls/<n>), `fixing` = a conflicts fix is going now.
 */
async function openPrCard(app, pr, fixing) {
    const { gh } = app;
    const checks = await gh.checkRuns(pr.head.sha).catch(() => ({ check_runs: [] }));
    const runs = checks.check_runs ?? [];
    const failed = runs.filter((c) => c.status === 'completed' && !['success', 'skipped', 'neutral'].includes(c.conclusion)).length;
    const pending = runs.filter((c) => c.status !== 'completed').length;
    const checkText = !runs.length ? t('pr.noChecks') : failed ? `✗ ${failed} ${t('prCard.failed')}` : pending ? `… ${pending} ${t('prCard.pending')}` : `✓ ${t('prCard.green')}`;
    const conflicted = prConflicts(pr);
    return h('section.card.pr-card',
        h('div.row.between', h('h2', `${t('prCard.title')} #${pr.number}`), h('a', { href: pr.html_url, target: '_blank', rel: 'noopener' }, t('common.github'))),
        h('p.summary', pr.title),
        h('div', h('small.muted', `${pr.head.ref} → ${pr.base.ref} · +${pr.additions} −${pr.deletions}${pr.changed_files ? ` · ${pr.changed_files} ${t('prCard.files')}` : ''}`)),
        h('div', h('small', checkText)),
        conflicted ? h('p.warn', `⚠ ${t('pr.conflicts')}`) : null,
        h('div.actions',
            conflicted ? (fixing ? h('p.muted.small', t('pr.conflictsFixing')) : conflictsButton(app, pr.number)) : null,
            h('button.btn.primary', {
                disabled: pr.mergeable === false,
                onclick: async (e) => {
                    if (!(await confirmSheet(t('pr.approveConfirm')))) return;
                    await busy(e.currentTarget, async () => { await gh.merge(pr.number, `${pr.title} (#${pr.number})`); toast(t('pr.merged')); app.refresh(); });
                },
            }, t('pr.approve')),
            h('button.btn.ghost', { onclick: () => app.go(`#/pr/${pr.number}`) }, t('prCard.changes')),
            h('button.btn.danger', {
                onclick: async (e) => {
                    if (!(await confirmSheet(t('pr.rejectConfirm'), t('pr.reject'), true))) return;
                    await busy(e.currentTarget, async () => { await gh.closePull(pr.number); app.refresh(); });
                },
            }, t('pr.reject'))));
}

/**
 * „Оправи конфликтите“: posts the conflicts marker on the PR, which starts the workflow's `claude-conflicts` job
 * (merge the base in; Claude resolves what git cannot, checks and pushes; the job verifies nothing is left).
 */
function conflictsButton(app, number, wide = false) {
    return h(`button.btn.claude${wide ? '.wide' : ''}`, {
        disabled: app.stopped,
        onclick: async (e) => {
            if (!(await confirmSheet(t('pr.fixConflictsConfirm')))) return;
            await busy(e.currentTarget, async () => { await app.gh.comment(number, conflictsComment(number)); app.refresh(); });
        },
    }, t('pr.fixConflicts'));
}

/** The newest game / edit view / documentation links of a task, as buttons that open a new tab. */
function linksCard(links) {
    const kinds = [['game', '🎮'], ['edit', '✏️'], ['docs', '📖']].filter(([k]) => links[k]);
    if (!kinds.length) return null;
    const newest = kinds.map(([k]) => links[k].at).filter(Boolean).sort().pop();
    return h('div.card.links',
        h('div.row.between', h('h2', t('task.links')), newest ? h('small.muted', ago(newest, getLang())) : null),
        h('div.actions', kinds.map(([k, icon]) => h('a.btn.ghost', { href: links[k].url, target: '_blank', rel: 'noopener' }, `${icon} ${t(`task.link.${k}`)}`))));
}

const WHO_DOT = { gpt: 'gpt', claude: 'claude', human: 'human', bot: 'bot', done: 'gpt' };
const who = (w) => h(`span.who.${w}`, h(`span.dot.${WHO_DOT[w] ?? 'bot'}`), t(`who.${w}`));

/**
 * The top of a task: what happened last (who, what, when) and what comes next – who acts, a button
 * that does it, and the prompt for the next agent.
 */
function progressCard(app, task, { last, next }, prompts, boxes) {
    const { gh } = app;
    const blocked = task.stopped || app.stopped;
    const gm = agentModel(app.config, 'gpt');
    const promptBox = (agent, prompt) => h('div.prompt',
        h('div.row.between', h('small', `${t('now.promptFor')} ${t(`who.${agent}`)}`), h('button.btn.ghost.small', { onclick: () => copy(prompt) }, t('common.copy'))),
        agent === 'gpt' && (gm.model || gm.effort) ? h('small.muted.codex-model', `${t('models.pickInCodex')}: ${gm.model || t('models.default')} · ${gm.effort || t('models.default')}`) : null,
        h('pre.prompt-text', prompt));
    const revisePrompt = () => buildPrompt('revise', { task, repo: gh.repo, config: app.config, agent: 'claude', pr: next.pr, feedback: t('now.reviseFeedback') });

    let body = [];
    switch (next.action) {
        case 'spec':
            body = [
                h('button.btn.gpt.wide', { onclick: () => openWith(prompts.spec(), CODEX_URL) }, t('task.openCodex')),
                promptBox('gpt', prompts.spec()),
                h('small.muted', t('now.pasteHint')),
                boxes.specBox,
                h('div.row', h('label.check', boxes.specToClaude, t('task.specToClaude')), h('button.btn.small', {
                    onclick: (e) => busy(e.currentTarget, async () => {
                        const text = boxes.specBox.value.trim();
                        if (!text) return;
                        await gh.comment(task.number, `<!-- ai-team:spec -->\n## Техническо задание\n_(GPT, поставено от ${app.user?.login ?? 'човек'})_\n\n${text}`);
                        if (boxes.specToClaude.checked && !blocked) await startAgent(app, task, 'claude');
                        app.refresh();
                    }),
                }, t('task.postSpec'))),
            ];
            break;
        case 'implement':
            body = [
                h('button.btn.claude.wide', {
                    disabled: blocked,
                    onclick: async (e) => { if (await confirmSheet(t('task.startClaudeConfirm'))) await busy(e.currentTarget, async () => { await startAgent(app, task, 'claude'); app.refresh(); }); },
                }, t('task.startClaude')),
                promptBox('claude', prompts.implement()),
            ];
            break;
        case 'stalled':
            body = [
                h('p.summary', t(`stalled.${next.reason}`)),
                h('button.btn.claude.wide', {
                    disabled: blocked,
                    onclick: async (e) => { if (await confirmSheet(t('task.startClaudeConfirm'))) await busy(e.currentTarget, async () => { await startAgent(app, task, 'claude'); app.refresh(); }); },
                }, t('stalled.restart')),
                next.run ? h('a.btn.ghost.wide', { href: next.run, target: '_blank', rel: 'noopener' }, t('stalled.seeRun')) : null,
            ];
            break;
        case 'failed':
            body = [
                h('p.summary', `${t('failed.reason')}: ${next.reason || t('failed.unknown')}`),
                h('button.btn.claude.wide', {
                    disabled: blocked,
                    onclick: async (e) => { if (await confirmSheet(t('task.startClaudeConfirm'))) await busy(e.currentTarget, async () => { await startAgent(app, task, 'claude', 'fix', { feedback: next.reason }); app.refresh(); }); },
                }, t('failed.fix')),
                next.run ? h('a.btn.ghost.wide', { href: next.run, target: '_blank', rel: 'noopener' }, t('stalled.seeRun')) : null,
            ];
            break;
        case 'conflicts':
            body = [
                next.stalled ? h('p.summary', t(`stalled.${next.stalled}`)) : next.reason ? h('p.summary', `${t('failed.reason')}: ${next.reason}`) : null,
                conflictsButton(app, next.pr, true),
                next.run ? h('a.btn.ghost.wide', { href: next.run, target: '_blank', rel: 'noopener' }, t('stalled.seeRun')) : null,
            ];
            break;
        case 'working':
            body = [h('a.btn.ghost.wide', { href: `https://github.com/${gh.repo}/actions/workflows/ai-team.yml`, target: '_blank', rel: 'noopener' }, t('now.watchRun'))];
            break;
        case 'review':
            body = [
                h('button.btn.gpt.wide', {
                    disabled: blocked,
                    onclick: async (e) => { if (await confirmSheet(t('task.gptMentionConfirm'))) await busy(e.currentTarget, async () => { await gh.comment(next.pr, '@codex review'); app.refresh(); }); },
                }, `${t('pr.askReview')} · PR #${next.pr}`),
                promptBox('gpt', prompts.review(next.pr)),
            ];
            break;
        case 'revise':
            body = [
                h('button.btn.claude.wide', {
                    disabled: blocked,
                    onclick: async (e) => { if (await confirmSheet(t('task.startClaudeConfirm'))) await busy(e.currentTarget, async () => { await gh.comment(next.pr, `<!-- ai-team:revision -->\n@claude ${revisePrompt()}`); app.refresh(); }); },
                }, t('pr.revise')),
                promptBox('claude', revisePrompt()),
            ];
            break;
        case 'approve':
            body = [h('button.btn.primary.wide', { onclick: () => app.go(`#/pr/${next.pr}`) }, `${t('now.openPr')} #${next.pr}`)];
            break;
        case 'answer':
            body = [h('button.btn.primary.wide', { onclick: () => { boxes.commentBox.scrollIntoView({ behavior: 'smooth', block: 'center' }); boxes.commentBox.focus(); } }, t('now.answerBtn'))];
            break;
        case 'fixSetup':
            body = [h('a.btn.ghost.wide', { href: `https://github.com/${gh.repo}/blob/main/ai-team/README.md`, target: '_blank', rel: 'noopener' }, t('settings.guide'))];
            break;
        case 'unstop':
            body = [h('button.btn.primary.wide', { onclick: () => busy(null, async () => { await gh.setLabels(task.number, task.labels.filter((l) => l !== LABEL.stop)); app.refresh(); }) }, t('task.unstopTask'))];
            break;
        default:
            body = [];
    }

    return h('section.card.now',
        h('h2', t('now.last')),
        last
            ? h('div.last',
                h('div.row', who(last.who), h('small.muted', `${ago(last.at, getLang())} · ${t(`kind.${last.kind}`)}`)),
                last.summary ? h('p.summary', last.summary) : null)
            : h('p.muted', t('now.nothingYet')),
        h('div.divider'),
        h('h2', t('now.next')),
        h('div.row', next.action === 'done' ? h('span.who.done', '✓') : who(next.who), h('b', t(`next.${next.action}`))),
        body);
}

function openWith(prompt, url) {
    copy(prompt);
    window.open(url, '_blank', 'noopener');
}

/** One comment as a chat bubble, coloured by who wrote it. */
export function message(app, c) {
    const who = authorKind(c.user, app.config);
    const kind = commentKind(c.body);
    return h(`div.msg.${who}`,
        h('div.msg-head', h('b', c.user?.login ?? '?'), kind ? pill(`k-${kind}`, kind) : null, h('small', ago(c.created_at, getLang()))),
        h('div.md', { html: markdownLite(c.body) }));
}

// ---------------------------------------------------------------- pull request

export async function prView(app, number) {
    const { gh } = app;
    const [pr, files, reviews, comments] = await Promise.all([gh.pull(number), gh.pullFiles(number), gh.reviews(number), gh.comments(number)]);
    const checks = await gh.checkRuns(pr.head.sha).catch(() => ({ check_runs: [] }));
    const linked = linkedIssues({ body: pr.body, branch: pr.head.ref, title: pr.title });
    const revisions = comments.filter((c) => commentKind(c.body) === 'revision').length;
    const max = app.config?.maxRevisions ?? 3;
    const reviseBox = h('textarea', { rows: 3, placeholder: t('pr.reviseText') });

    const head = h('div.card.task-head',
        h('div.row.between', h('small.key', `PR #${pr.number}`), pill(pr.merged ? 'st-completed' : pr.state === 'closed' ? 'st-failed' : 'st-review', pr.merged ? t('pr.merged') : pr.state === 'closed' ? t('pr.closed') : pr.draft ? t('pr.draft') : 'open')),
        h('h1', pr.title),
        h('small.muted', `${pr.head.ref} → ${pr.base.ref} · +${pr.additions} −${pr.deletions} · ${revisions}/${max} ${t('pr.revisions')} · `,
            h('a', { href: pr.html_url, target: '_blank', rel: 'noopener' }, t('common.github'))),
        linked.length ? h('div', linked.map((n) => h('a.chip', { href: `#/task/${n}` }, `AT-${n}`))) : null,
        pr.state === 'open' ? h('small', prConflicts(pr) ? `⚠ ${t('pr.conflicts')}` : pr.mergeable ? `✓ ${t('pr.mergeable')}` : '') : null);

    // a conflicts fix is going when the newest comment is the „Оправи конфликтите“ marker
    const fixing = commentKind(comments[comments.length - 1]?.body) === 'conflicts';
    const decide = pr.state === 'open' ? section(t('task.actions'),
        h('div.actions',
            prConflicts(pr) ? (fixing ? h('p.muted.small', t('pr.conflictsFixing')) : conflictsButton(app, number)) : null,
            h('button.btn.primary', {
                disabled: pr.mergeable === false,
                onclick: async (e) => {
                    if (!(await confirmSheet(t('pr.approveConfirm')))) return;
                    await busy(e.currentTarget, async () => { await gh.merge(number, `${pr.title} (#${number})`); toast(t('pr.merged')); app.refresh(); });
                },
            }, t('pr.approve')),
            h('button.btn.gpt', {
                disabled: app.stopped,
                onclick: async (e) => { if (await confirmSheet(t('task.gptMentionConfirm'))) await busy(e.currentTarget, async () => { await gh.comment(number, '@codex review'); app.refresh(); }); },
            }, t('pr.askReview')),
            h('button.btn.danger', {
                onclick: async (e) => {
                    if (!(await confirmSheet(t('pr.rejectConfirm'), t('pr.reject'), true))) return;
                    await busy(e.currentTarget, async () => { await gh.closePull(number); app.refresh(); });
                },
            }, t('pr.reject'))),
        reviseBox,
        h('button.btn.claude', {
            disabled: app.stopped,
            onclick: async (e) => {
                const text = reviseBox.value.trim();
                if (!text || !(await confirmSheet(t('task.startClaudeConfirm')))) return;
                await busy(e.currentTarget, async () => {
                    await gh.comment(number, `<!-- ai-team:revision -->\n@claude ${buildPrompt('revise', { task: { key: `PR-${number}`, number: linked[0] ?? number, title: pr.title }, repo: gh.repo, config: app.config, agent: 'claude', pr: number, feedback: text })}`);
                    for (const n of linked) {
                        const issue = await gh.maybe(gh.issue(n));
                        if (issue) { const tk = taskFromIssue(issue); if (tk.labels.includes(LABEL.task)) await gh.setLabels(n, withLabel(tk.labels, 'status:', 'revision-required')); }
                    }
                    reviseBox.value = '';
                    app.refresh();
                });
            },
        }, t('pr.revise'))) : null;

    const checkList = checks.check_runs?.length
        ? h('ul.list', checks.check_runs.map((c) => h('li', h('a', { href: c.html_url, target: '_blank', rel: 'noopener' },
            h(`span.run.${c.status === 'completed' ? c.conclusion : c.status}`), ' ', c.name), h('small', c.status === 'completed' ? t(`run.${c.conclusion}`) : t(`run.${c.status}`)))))
        : h('p.muted', t('pr.noChecks'));

    const reviewList = reviews.length ? h('div.timeline', reviews.filter((r) => r.body || r.state !== 'COMMENTED').map((r) => message(app, { ...r, created_at: r.submitted_at, body: `**${r.state}**\n\n${r.body ?? ''}` }))) : h('p.muted', t('common.none'));

    // phone: head, decision, checks, reviews, files, history; desktop: the diff on the left, the decision on the right
    return h('div.view.pr-view', split(
        [
            place(1, head),
            place(5, section(`${t('pr.files')} (${files.length})`, files.map((f) => diffFile(f)))),
            place(6, section(t('task.history'), h('div.timeline', comments.map((c) => message(app, c))))),
        ],
        [place(2, decide), place(3, section(t('pr.checks'), checkList)), place(4, section(t('pr.reviews'), reviewList))]));
}

function diffFile(f) {
    const body = h('pre.diff', (f.patch ?? '(binary)').split('\n').map((l) => h(`span.${l.startsWith('+') ? 'add' : l.startsWith('-') ? 'del' : l.startsWith('@@') ? 'hunk' : 'ctx'}`, `${l}\n`)));
    return h('details.file', h('summary', h('code', f.filename), h('small', ` +${f.additions} −${f.deletions} ${f.status}`)), body);
}
