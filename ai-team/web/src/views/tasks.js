/** Views about work: home (agents, runs, PRs), Kanban board, new task, task detail, pull request. */
import { h, toast, confirmSheet, copy, busy, statusPill, pill, agentDot, select, section, errorText } from '../ui.js';
import { t, getLang } from '../i18n.js';
import {
    STATUSES, EXECUTORS, PRIORITIES, LABEL, taskFromIssue, formatBody, labelsFor, withLabel, fileConflicts, linkedIssues,
    authorKind, commentKind, buildPrompt, mentionComment, integrationState, markdownLite, safeFileName, ago, lines, latestHandoff,
} from '../model.js';
import { fileToBase64 } from '../github.js';

const CODEX_URL = 'https://chatgpt.com/codex';
const CLAUDE_URL = 'https://claude.ai/code';
export const WORKFLOW = 'ai-team.yml';
const MAX_FILE = 20 * 1024 * 1024;

const settle = (p) => p.then((value) => ({ ok: true, value }), (error) => ({ ok: false, error }));

/** All tasks (issues labelled ai-task). */
export async function loadTasks(gh, state = 'open') {
    const issues = await gh.issues(LABEL.task, state);
    return issues.filter((i) => !i.pull_request).map(taskFromIssue);
}

// ---------------------------------------------------------------- home

export async function homeView(app) {
    const { gh } = app;
    const [user, repo, tasks, prs, wf, runs, secret, comments, reviewComments] = await Promise.all([
        settle(gh.user()), settle(gh.repoInfo()), settle(loadTasks(gh)), settle(gh.pulls()),
        settle(gh.workflow(WORKFLOW)), settle(gh.runs(WORKFLOW)), settle(gh.secret('CLAUDE_CODE_OAUTH_TOKEN')),
        settle(gh.recentComments()), settle(gh.recentReviewComments()),
    ]);

    const secretOk = secret.ok ? true : secret.error?.status === 404 ? false : null;
    const wfOk = wf.ok ? wf.value.state === 'active' : wf.error?.status === 404 ? false : null;
    const lastRun = runs.ok ? runs.value.workflow_runs?.[0] : null;
    const codexWrites = [...(comments.ok ? comments.value : []), ...(reviewComments.ok ? reviewComments.value : [])]
        .filter((c) => authorKind(c.user, app.config) === 'gpt')
        .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));

    const cards = [
        agentCard('github', 'github', integrationState([
            { id: t('check.token'), ok: user.ok },
            { id: t('check.push'), ok: repo.ok ? Boolean(repo.value.permissions?.push) : null },
        ]), [gh.rate ? `${t('check.rate')}: ${gh.rate.remaining}/${gh.rate.limit}` : null, user.ok ? `@${user.value.login}` : null]),
        agentCard('claude', 'claude', integrationState([
            { id: t('check.workflow'), ok: wfOk },
            { id: t('check.secret'), ok: secretOk, note: secretOk === null ? t('check.secretUnknown') : null },
        ]), [lastRun ? `${t('check.lastRun')}: ${runLabel(lastRun)} · ${ago(lastRun.created_at, getLang())}` : null]),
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

    const prList = prs.ok && prs.value.length
        ? h('ul.list', prs.value.slice(0, 8).map((p) => h('li', { onclick: () => app.go(`#/pr/${p.number}`) },
            h('b', `#${p.number} `), p.title,
            h('small', `${p.head.ref}${p.draft ? ` · ${t('pr.draft')}` : ''} · ${ago(p.updated_at, getLang())}`))))
        : h('p.muted', prs.ok ? t('home.noPrs') : errorText(prs.error));

    return h('div.view',
        section(t('home.agents'), h('div.agents', cards)),
        section(t('home.counts'), h('div.counts', STATUSES.map((s) => h('button.count', { onclick: () => app.go('#/board') },
            h('b', counts[s] ?? 0), statusPill(s))))),
        section(t('home.runs'), runList),
        section(t('home.prs'), prList));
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
            return h('div.col', h('div.col-head', statusPill(s), h('small', items.length)),
                items.length ? items.map((task) => taskCard(app, task)) : h('p.muted.small', t('board.empty')));
        })));
}

function taskCard(app, task) {
    return h(`div.task-card.prio-${task.priority}`, { onclick: () => app.go(`#/task/${task.number}`) },
        h('div.row.between', h('small.key', task.key), task.executor ? h('span.exec', agentDot(task.executor === 'both' ? 'both' : task.executor), t(`exec.${task.executor}`)) : null),
        h('div.title', task.title),
        task.next ? h(`small.next.n-${task.next}`, `➡️ ${nextName(task.next)}`) : null,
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
            if (f.start.checked && !(await confirmStart(executor))) return;
            await busy(create, async () => {
                const data = { description: f.description.value, criteria: lines(f.criteria.value), files: lines(f.files.value), attachments: [] };
                const issue = await app.gh.createIssue({ title: f.title.value.trim(), body: formatBody(data), labels: labelsFor({ executor, priority }) });
                if (f.attach.files.length) {
                    data.attachments = await uploadFiles(app, [...f.attach.files], `AT-${issue.number}`);
                    await app.gh.updateIssue(issue.number, { body: formatBody(data) });
                }
                const task = taskFromIssue({ ...issue, body: formatBody(data) });
                if (f.start.checked) await startAgent(app, task, executor === 'gpt' || executor === 'both' ? 'gpt' : 'claude');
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
    return h('div.view', form);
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
    const [issue, comments, open, pulls, branches] = await Promise.all([
        gh.issue(number), gh.comments(number), loadTasks(gh).catch(() => []),
        gh.pulls('all').catch(() => []), gh.maybe(gh.branchesMatching(`claude/issue-${number}-`)).then((x) => x ?? []).catch(() => []),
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
    const latestPr = prs.find((p) => p.state === 'open') ?? prs[0];

    const specBox = h('textarea', { rows: 4, placeholder: t('task.pasteSpec') });
    const specToClaude = h('input', { type: 'checkbox', checked: true });
    const commentBox = h('textarea', { rows: 3, placeholder: t('task.comment') });
    let mention = 'none';

    const actions = section(t('task.actions'),
        h('div.actions',
            h('button.btn.claude', {
                disabled: task.stopped || app.stopped,
                onclick: async (e) => { if (await confirmSheet(t('task.startClaudeConfirm'))) await busy(e.currentTarget, async () => { await startAgent(app, task, 'claude'); app.refresh(); }); },
            }, t('task.startClaude')),
            h('button.btn.ghost.claude-line', { onclick: () => openWith(prompts.implement(), CLAUDE_URL) }, t('task.openClaude')),
            h('button.btn.gpt', { onclick: () => openWith(latestPr ? prompts.review(latestPr.number) : prompts.spec(), CODEX_URL) }, latestPr ? `${t('task.openCodex')} (PR #${latestPr.number})` : `${t('task.gptSpec')} – ${t('task.openCodex')}`),
            h('button.btn.ghost.gpt-line', {
                disabled: task.stopped || app.stopped,
                onclick: async (e) => { if (await confirmSheet(t('task.gptMentionConfirm'))) await busy(e.currentTarget, async () => { await startAgent(app, task, 'gpt'); app.refresh(); }); },
            }, t('task.gptMention'))),
        h('p.muted.small', t('task.semiNote')),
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
            select([['none', t('task.mentionNone')], ['claude', '@claude'], ['gpt', '@codex']], mention, (v) => { mention = v; }),
            h('button.btn.primary.small', {
                onclick: (e) => busy(e.currentTarget, async () => {
                    const text = commentBox.value.trim();
                    if (!text) return;
                    if (mention !== 'none' && !(await confirmStart(mention))) return;
                    await gh.comment(number, mention === 'none' ? text : `${mention === 'gpt' ? '@codex' : '@claude'} ${text}`);
                    commentBox.value = '';
                    app.refresh();
                }),
            }, t('common.send'))));

    return h('div.view',
        h('div.card.task-head',
            h('div.row.between', h('small.key', task.key), statusPill(task.status)),
            h('h1', task.title),
            h('div.meta',
                h('label', t('task.status'), select(STATUSES.map((s) => [s, t(`status.${s}`)]), task.status, setLabel('status:'))),
                h('label', t('task.executor'), select(EXECUTORS.map((x) => [x, t(`exec.${x}`)]), task.executor ?? '', setLabel('agent:'))),
                h('label', t('task.priority'), select(PRIORITIES.map((x) => [x, t(`prio.${x}`)]), task.priority, setLabel('prio:'))),
                h('small.muted', `${t('task.author')}: @${task.author} · `, h('a', { href: task.url, target: '_blank', rel: 'noopener' }, t('common.github'))))),
        nextSection(app, task, comments),
        task.description ? section(t('task.description'), h('div.md', { html: markdownLite(task.description) })) : null,
        task.criteria.length ? section(t('task.criteria'), h('ul.plain', task.criteria.map((c) => h('li', `☐ ${c}`)))) : null,
        task.files.length ? section(t('task.files'), h('ul.plain', task.files.map((f) => h('li', h('code', f))))) : null,
        conflicts.length ? h('p.warn', `${t('task.conflicts')}: `, conflicts.map((x) => `${x.path} → ${x.task.key}`).join(', ')) : null,
        task.attachments.length ? section(t('task.attachments'), h('ul.plain', task.attachments.map((p) => h('li', h('a', { href: `#/files?path=${encodeURIComponent(p)}` }, p.split('/').pop()))))) : null,
        actions, prSection, history);
}

/** Name of who acts next (label / handoff value). */
function nextName(next) {
    return next === 'martin' ? t('next.martin.who') : t(`next.${next}`);
}

/**
 * „Следващ ход“: from the latest handoff comment (who is next, more work, what Martin must do, assets, the prompt with
 * buttons to send it), or – before any handoff – what the status implies.
 */
function nextSection(app, task, comments) {
    const hand = latestHandoff(comments);
    if (!hand) return section(t('next.title'), h('p.muted.small', t('next.noHandoff')), h('p.next-guess', t(`next.guess.${task.status}`)));
    const yesNo = hand.more === null ? t('next.unknown') : t(hand.more ? 'next.yes' : 'next.no');
    const buttons = hand.prompt ? h('div.actions',
        h('button.btn.small', { onclick: () => copy(hand.prompt) }, t('common.copy')),
        hand.next === 'claude' ? h('button.btn.claude.small', {
            disabled: task.stopped || app.stopped,
            onclick: async (e) => {
                if (await confirmSheet(t('task.startClaudeConfirm'))) {
                    await busy(e.currentTarget, async () => { await app.gh.comment(task.number, mentionComment('claude', hand.prompt, 'start')); app.refresh(); });
                }
            },
        }, t('next.sendClaude')) : null,
        hand.next === 'claude' ? h('button.btn.ghost.claude-line.small', { onclick: () => openWith(hand.prompt, CLAUDE_URL) }, t('next.openClaude')) : null,
        hand.next === 'gpt' ? h('button.btn.gpt.small', { onclick: () => openWith(hand.prompt, CODEX_URL) }, t('next.openCodex')) : null) : null;
    return section(t('next.title'),
        h('dl.next-box',
            h('dt', t('next.who')), h(`dd.next.n-${hand.next ?? 'unknown'}`, hand.next ? nextName(hand.next) : t('next.unknown')),
            h('dt', t('next.more')), h('dd', yesNo),
            h('dt', t('next.martin')), h(`dd${hand.martin ? '.martin-todo' : ''}`, hand.martin || t('next.nothing')),
            hand.assets.length ? [h('dt', t('next.assets')), h('dd', hand.assets.map((p) => h('div', h('a', { href: `#/files?path=${encodeURIComponent(p)}` }, p))))] : null),
        hand.prompt ? [h('label.small', t('next.prompt')), h('pre.prompt', hand.prompt), buttons] : null,
        h('small.muted', `${t('next.from')} ${hand.comment.user?.login ?? '?'} · ${ago(hand.comment.created_at, getLang())}`));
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
        pr.state === 'open' ? h('small', pr.mergeable === false ? `⚠ ${t('pr.notMergeable')}` : pr.mergeable ? `✓ ${t('pr.mergeable')}` : '') : null);

    const decide = pr.state === 'open' ? section(t('task.actions'),
        h('div.actions',
            h('button.btn.primary', {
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

    return h('div.view', head, decide,
        section(t('pr.checks'), checkList),
        section(t('pr.reviews'), reviewList),
        section(`${t('pr.files')} (${files.length})`, files.map((f) => diffFile(f))),
        section(t('task.history'), h('div.timeline', comments.map((c) => message(app, c)))));
}

function diffFile(f) {
    const body = h('pre.diff', (f.patch ?? '(binary)').split('\n').map((l) => h(`span.${l.startsWith('+') ? 'add' : l.startsWith('-') ? 'del' : l.startsWith('@@') ? 'hunk' : 'ctx'}`, `${l}\n`)));
    return h('details.file', h('summary', h('code', f.filename), h('small', ` +${f.additions} −${f.deletions} ${f.status}`)), body);
}
