/**
 * Pure task model of AI Team Manager: no DOM, no network – tested in Node (ai-team/tests).
 *
 * A task is a GitHub issue labelled `ai-task`:
 *   id = issue number (shown as AT-<n>), author = issue author,
 *   executor / priority / status = labels `agent:*`, `prio:*`, `status:*`,
 *   description / acceptance criteria / affected files / attachments = sections of the body.
 */

export const LABEL = { task: 'ai-task', chat: 'ai-chat', pr: 'ai-team', stop: 'ai-stop' };

export const STATUSES = ['pending', 'assigned', 'in-progress', 'review', 'revision-required', 'awaiting-approval', 'completed', 'failed'];
export const EXECUTORS = ['gpt', 'claude', 'both'];
export const PRIORITIES = ['low', 'normal', 'high', 'urgent'];
export const OPEN_STATUSES = STATUSES.filter((s) => s !== 'completed' && s !== 'failed');

/** Statuses in which an agent is working on the task right now / in which it waits for someone. */
export const ACTIVE_STATUSES = ['in-progress', 'review', 'revision-required'];
export const WAITING_STATUSES = ['pending', 'assigned', 'awaiting-approval'];

/** 'active' | 'waiting' | null (closed) – drives the ⚙ / ⏳ marks on the board. */
export function activityOf(status) {
    return ACTIVE_STATUSES.includes(status) ? 'active' : WAITING_STATUSES.includes(status) ? 'waiting' : null;
}

/** Role ids an agent can have (texts in i18n). */
export const ROLES = ['project-manager', 'architect', 'ui-ux', 'specs', 'review', 'lead-developer', 'implementation', 'assets', 'optimization', 'bugfix', 'testing'];

const STATUS_COLORS = {
    pending: '6e7681', assigned: '1f6feb', 'in-progress': 'd29922', review: 'a371f7',
    'revision-required': 'db6d28', 'awaiting-approval': 'f778ba', completed: '2ea043', failed: 'da3633',
};

/** Every label AI Team uses, with colours – created by Settings → "Create labels". */
export function allLabels() {
    return [
        { name: LABEL.task, color: '0e8a16', description: 'AI Team task' },
        { name: LABEL.chat, color: '5319e7', description: 'AI Team chat thread' },
        { name: LABEL.pr, color: '8b949e', description: 'Pull request of an AI Team task' },
        { name: LABEL.stop, color: 'b60205', description: 'Stop: agents must not act here' },
        { name: 'agent:gpt', color: '19c37d', description: 'Executor: GPT / Codex' },
        { name: 'agent:claude', color: 'd97a4a', description: 'Executor: Claude' },
        { name: 'agent:both', color: 'c5a46d', description: 'Executor: GPT spec + Claude code' },
        ...PRIORITIES.map((p, i) => ({ name: `prio:${p}`, color: ['c2e0c6', 'bfd4f2', 'fbca04', 'b60205'][i], description: `Priority: ${p}` })),
        ...STATUSES.map((s) => ({ name: `status:${s}`, color: STATUS_COLORS[s], description: `Status: ${s}` })),
    ];
}

const SECTIONS = {
    description: ['Описание', 'Description'],
    criteria: ['Критерии за приемане', 'Acceptance criteria'],
    files: ['Засегнати файлове', 'Affected files'],
    attachments: ['Прикачени', 'Attachments'],
};
export const BODY_MARK = '<!-- ai-team:task v1 -->';

/** The issue body of a task. */
export function formatBody({ description = '', criteria = [], files = [], attachments = [] }) {
    const list = (items, check) => (items.length ? items.map((x) => (check ? `- [ ] ${x}` : `- ${x}`)).join('\n') : '—');
    return [
        BODY_MARK,
        `### ${SECTIONS.description[0]}`, description.trim() || '—', '',
        `### ${SECTIONS.criteria[0]}`, list(criteria, true), '',
        `### ${SECTIONS.files[0]}`, list(files.map((f) => `\`${f}\``)), '',
        `### ${SECTIONS.attachments[0]}`, list(attachments), '',
    ].join('\n');
}

/** Sections of a task body (any issue body works: without headings it is all description). */
export function parseBody(body = '') {
    const out = { description: '', criteria: [], files: [], attachments: [] };
    const text = String(body ?? '').replace(BODY_MARK, '').replace(/\r/g, '');
    const parts = text.split(/^###\s+/m);
    const loose = parts.shift().trim();
    if (!parts.length) { out.description = loose; return out; }
    for (const part of parts) {
        const nl = part.indexOf('\n');
        const head = (nl < 0 ? part : part.slice(0, nl)).trim();
        const content = (nl < 0 ? '' : part.slice(nl + 1)).trim();
        const key = Object.keys(SECTIONS).find((k) => SECTIONS[k].some((n) => n.toLowerCase() === head.toLowerCase()));
        if (!key) { out.description += `${out.description ? '\n\n' : ''}### ${part.trim()}`; continue; }
        if (key === 'description') out.description = content === '—' ? '' : content;
        else out[key] = listItems(content).map((x) => (key === 'files' ? x.replace(/^`|`$/g, '') : x));
    }
    if (loose) out.description = `${loose}\n\n${out.description}`.trim();
    return out;
}

function listItems(text) {
    return text.split('\n').map((l) => l.trim()).filter((l) => /^[-*]\s+/.test(l))
        .map((l) => l.replace(/^[-*]\s+(\[[ xX]\]\s+)?/, '').trim()).filter((l) => l && l !== '—');
}

/** One line per non-empty input line ("a\nb" → ["a","b"]). */
export function lines(text = '') {
    return String(text).split('\n').map((l) => l.replace(/^[-*]\s+/, '').trim()).filter(Boolean);
}

const pick = (names, prefix, allowed, fallback) => {
    const hit = names.find((n) => n.startsWith(prefix) && allowed.includes(n.slice(prefix.length)));
    return hit ? hit.slice(prefix.length) : fallback;
};

/** A task view of a GitHub issue object (REST shape). */
export function taskFromIssue(issue) {
    const names = (issue.labels ?? []).map((l) => (typeof l === 'string' ? l : l.name));
    const closed = issue.state === 'closed';
    let status = pick(names, 'status:', STATUSES, closed ? 'completed' : 'pending');
    if (closed && issue.state_reason === 'not_planned' && !names.some((n) => n.startsWith('status:'))) status = 'failed';
    return {
        number: issue.number,
        key: `AT-${issue.number}`,
        title: issue.title,
        author: issue.user?.login ?? '',
        executor: pick(names, 'agent:', EXECUTORS, null),
        priority: pick(names, 'prio:', PRIORITIES, 'normal'),
        status,
        labels: names,
        stopped: names.includes(LABEL.stop),
        open: !closed,
        url: issue.html_url,
        updatedAt: issue.updated_at,
        comments: issue.comments ?? 0,
        isPull: Boolean(issue.pull_request),
        ...parseBody(issue.body),
    };
}

/** Labels for a new task. */
export function labelsFor({ executor, priority = 'normal', status = 'pending' }) {
    return [LABEL.task, `status:${status}`, `prio:${priority}`, ...(executor ? [`agent:${executor}`] : [])];
}

/** The label names after setting one `prefix:value` (status:, agent:, prio:). */
export function withLabel(names, prefix, value) {
    return [...names.filter((n) => !n.startsWith(prefix)), `${prefix}${value}`];
}

/** Files another open task already claims: [{ path, task }] (prevents two agents editing one file). */
export function fileConflicts(files, tasks, selfNumber = null) {
    const norm = (p) => p.replace(/^\.?\//, '').trim();
    const mine = files.map(norm).filter(Boolean);
    const hits = [];
    for (const t of tasks) {
        if (t.number === selfNumber || !t.open || !OPEN_STATUSES.includes(t.status)) continue;
        for (const other of t.files.map(norm)) {
            for (const f of mine) {
                if (f === other || f.startsWith(`${other.replace(/\/$/, '')}/`) || other.startsWith(`${f.replace(/\/$/, '')}/`)) hits.push({ path: f, task: t });
            }
        }
    }
    return hits;
}

/** Issue numbers a PR belongs to (same rules as ai-team/scripts/linked-issues.sh). */
export function linkedIssues({ body = '', branch = '', title = '' }) {
    const nums = new Set();
    for (const m of String(body ?? '').matchAll(/(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?) +#(\d+)/gi)) nums.add(Number(m[1]));
    for (const m of `${branch} ${title}`.matchAll(/(?:AT|issue)-(\d+)/gi)) nums.add(Number(m[1]));
    return [...nums].sort((a, b) => a - b);
}

/** Who wrote a comment: 'gpt' | 'claude' | 'bot' | 'human'. */
export function authorKind(user, config) {
    const login = user?.login ?? '';
    const agents = config?.agents ?? {};
    for (const id of ['gpt', 'claude']) {
        if ((agents[id]?.botLogins ?? []).includes(login)) return id;
    }
    if (/codex/i.test(login) && user?.type === 'Bot') return 'gpt';
    if (/^claude/i.test(login) && user?.type === 'Bot') return 'claude';
    if (user?.type === 'Bot') return 'bot';
    return 'human';
}

/** The protocol marker of a comment (`<!-- ai-team:spec -->` …) or null. */
export function commentKind(body = '') {
    const m = /^\s*<!--\s*ai-team:([a-z-]+)\s*-->/.exec(body ?? '');
    return m ? m[1] : null;
}

const ROLE_EN = {
    'project-manager': 'project manager', architect: 'software architect', 'ui-ux': 'UI/UX designer', specs: 'author of concepts and specs',
    review: 'reviewer of results', 'lead-developer': 'lead developer', implementation: 'implementer of features', assets: 'integrator of graphic assets',
    optimization: 'code optimizer', bugfix: 'bug hunter and fixer', testing: 'tester',
};

/** Models the panel offers per agent (Настройки → Модели и ефорт); stored in ai-team/config.json → agents.<agent>.model / effort. */
export const CLAUDE_MODELS = [
    ['claude-opus-5-5', 'Claude Opus 5.5'], ['claude-sonnet-5-5', 'Claude Sonnet 5.5'],
    ['claude-haiku-5-5', 'Claude Haiku 5.5'], ['claude-fable-5-2', 'Claude Fable 5.2'],
];
/** Effort levels: Claude Code reads them from CLAUDE_CODE_EFFORT_LEVEL / effortLevel (the workflow sets both). */
export const CLAUDE_EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];
/** GPT's reasoning effort as Codex names it; '' = Codex's own default. */
export const GPT_EFFORTS = ['', 'low', 'medium', 'high', 'xhigh'];
export const DEFAULT_MODEL = { claude: { model: 'claude-opus-5-5', effort: 'high' }, gpt: { model: '', effort: '' } };

/** The model and effort chosen for an agent, with the defaults filled in. */
export function agentModel(config, agent) {
    const a = config?.agents?.[agent] ?? {};
    const d = DEFAULT_MODEL[agent] ?? { model: '', effort: '' };
    return { model: a.model ?? d.model, effort: a.effort ?? d.effort };
}

/**
 * The text sent to an agent. kind: 'spec' (GPT writes the technical spec), 'implement' (Claude codes it),
 * 'review' (GPT reviews a PR), 'revise' (Claude fixes feedback).
 */
export function buildPrompt(kind, { task, repo, config, agent, pr = null, feedback = '' }) {
    const roles = (config?.agents?.[agent]?.roles ?? []).map((r) => ROLE_EN[r] ?? r).join(', ');
    const ref = `${task.key} – https://github.com/${repo}/issues/${task.number}`;
    const head = [
        `You are ${agent === 'gpt' ? 'GPT/Codex' : 'Claude'} in the AI Team of the repository ${repo}${roles ? ` (your roles: ${roles})` : ''}.`,
        'First read ai-team/AGENTS.md, ai-team/RULES.md, ai-team/PROJECT_CONTEXT.md and your role file in ai-team/agents/. If ai-team/config.json has "stopped": true, do nothing.',
        `Task ${ref}: "${task.title}". Read the issue with all its comments and attachments.`,
    ];
    // Codex picks its model in its own UI: the choice from the panel goes into the prompt, so it is visible there too
    const gm = agent === 'gpt' ? agentModel(config, 'gpt') : null;
    if (gm && (gm.model || gm.effort)) head.push(`Martin chose for GPT: model ${gm.model || 'Codex default'}, reasoning effort ${gm.effort || 'default'}.`);
    const tail = {
        spec: [
            'Write the technical specification for this task: goal, steps, affected files, testable acceptance criteria, how to test.',
            `If the task needs pictures (design, assets), make them yourself as files – PNG with a transparent background, plus a short README.md listing each file and its size – and commit them to ai-team/data/assets/${task.key}/ on a new branch named codex/${task.key}-assets. Open a pull request titled "${task.key}: assets" with "Refs #${task.number}" in its description. Change nothing outside that folder in that pull request: it is merged automatically, so Martin never uploads anything by hand.`,
            `Post it as a comment on issue #${task.number} that starts with <!-- ai-team:spec --> and the heading "## Техническо задание". Write in Bulgarian.`,
            'If something essential is unclear, ask Martin with a comment that starts with <!-- ai-team:question --> instead.',
        ],
        implement: [
            'Implement it following the latest <!-- ai-team:spec --> comment (if any) and the acceptance criteria.',
            `Work on a new branch (never on main), run the checks the repository allows, open a pull request titled "${task.key}: …" with "Closes #${task.number}" in its description (or give the link to create it).`,
            'Finish with a comment that starts with <!-- ai-team:result -->, in Bulgarian: what changed, how you checked it, what is left.',
            `End that comment with the three live links (valid once merged and deployed): game ${siteBase(repo)}play.html?game=<id>&v=<short sha>, edit view ${siteBase(repo)}design/?v=<short sha>&page=games/<id>, documentation ${siteBase(repo)}?v=<short sha>#/guide/<chapter>.`,
        ],
        fix: [
            `The previous attempt on this task failed. Reason: ${feedback.trim() || 'see the last error comment on the issue'}.`,
            `Keep the earlier work: if a branch claude/issue-${task.number}-* or claude/AT-${task.number}-* exists, merge the newest one into your branch first (git fetch origin <branch> && git merge FETCH_HEAD) and continue from it.`,
            'Fix the cause of the failure first (for example: work in smaller steps, commit and push often), then finish the task by the latest <!-- ai-team:spec --> comment and the acceptance criteria.',
            `Run the checks the repository allows, open a pull request titled "${task.key}: …" with "Closes #${task.number}" in its description (or give the link to create it).`,
            'Finish with a comment that starts with <!-- ai-team:result -->, in Bulgarian: what changed, how you checked it, what is left, and the game / edit view / documentation links.',
        ],
        review: [
            `Review pull request #${pr} against the acceptance criteria and the spec. Report only real problems (with file and line).`,
            'If it is acceptable say so clearly ("Приемам"); otherwise list exactly what must be fixed. Write in Bulgarian.',
        ],
        revise: [
            `Fix this feedback on the branch of pull request #${pr ?? '(see the issue)'} (never on main), push, and answer with <!-- ai-team:result --> ending with the game / edit view / documentation links (${siteBase(repo)}play.html?game=<id>&v=<sha>, …design/?v=<sha>&page=games/<id>, …?v=<sha>#/guide/<chapter>):`,
            feedback.trim(),
        ],
    }[kind];
    if (!tail) throw new Error(`unknown prompt kind: ${kind}`);
    return [...head, ...tail].filter(Boolean).join('\n');
}

/**
 * Does an open pull request have merge conflicts with its base? Needs the single-PR object (GET /pulls/<n>):
 * the list endpoint has no `mergeable`, and GitHub answers null while it still computes it (→ false, the next refresh knows).
 */
export function prConflicts(pr) {
    return Boolean(pr && pr.state === 'open' && (pr.mergeable === false || pr.mergeable_state === 'dirty'));
}

/**
 * The comment „Оправи конфликтите“ posts on a pull request. Its marker starts the `claude-conflicts` job of the
 * AI Team workflow (merge the base in, Claude resolves what git cannot, push). No "@claude": that would also start
 * the general Claude job on the same PR.
 */
export function conflictsComment(pr) {
    return `<!-- ai-team:conflicts -->\n🔀 Оправи конфликтите на PR #${pr}: main се слива в branch-а му; каквото git не слее само, Claude го разрешава, проверява и push-ва.`;
}

/** A comment that starts an agent through GitHub: "@claude …" (Claude workflow) or "@codex …" (Codex GitHub app). */
export function mentionComment(agent, prompt, marker = null) {
    const at = agent === 'gpt' ? '@codex' : '@claude';
    return `${marker ? `<!-- ai-team:${marker} -->\n` : ''}${at} ${prompt}`;
}

/**
 * The real state of one integration, from facts the panel could check.
 * Returns { state: 'ok' | 'partial' | 'off' | 'unknown', checks: [{ id, ok: true|false|null }] }.
 */
export function integrationState(checks) {
    const known = checks.filter((c) => c.ok !== null);
    if (!known.length) return { state: 'unknown', checks };
    if (known.every((c) => c.ok) && known.length === checks.length) return { state: 'ok', checks };
    if (known.some((c) => c.ok)) return { state: 'partial', checks };
    return { state: 'off', checks };
}

/** Base URL of the GitHub Pages site of a repository: "owner/Name" → "https://owner.github.io/Name/". */
export function siteBase(repo = '') {
    const [owner = '', name = ''] = String(repo).split('/');
    return `https://${owner.toLowerCase()}.github.io/${name}/`;
}

/**
 * The games of the site, from its `games.json` (written by the app's build from every game folder
 * `app/src/game/<folder>/game.json`), in menu order: [{ id, name }]. A game an agent adds shows up
 * in the panel (deployed at /team/ of the same site) after its deploy, without touching the panel.
 */
export function gamesFromJson(text = '') {
    let list;
    try {
        list = JSON.parse(String(text));
    } catch {
        return [];
    }
    if (!Array.isArray(list)) return [];
    const games = [];
    for (const g of list) {
        if (g && typeof g.id === 'string' && typeof g.name === 'string' && !games.some((x) => x.id === g.id)) games.push({ id: g.id, name: g.name });
    }
    return games;
}

/** Live links of a game on the site: { play, edit } (the game and its page in the design tool). */
export function gameLinks(repo, id) {
    const base = siteBase(repo);
    return { play: `${base}play.html?game=${encodeURIComponent(id)}`, edit: `${base}design/?page=games/${encodeURIComponent(id)}` };
}

/** Links of the whole site: the edit view (design tool) and the documentation. */
export function siteLinks(repo) {
    const base = siteBase(repo);
    return { edit: `${base}design/`, docs: `${base}#/games` };
}

/**
 * The newest links to the live game, the design tool (edit view) and the documentation found in
 * comments ({ body, created_at }), e.g. the three links of a Claude result.
 * Returns { game, edit, docs } – each { url, at } or null.
 */
export function latestLinks(comments = [], repo = '') {
    const base = siteBase(repo).toLowerCase();
    const found = { game: null, edit: null, docs: null };
    const sorted = [...comments].filter((c) => c?.body).sort((a, b) => Date.parse(b.created_at ?? 0) - Date.parse(a.created_at ?? 0));
    for (const c of sorted) {
        for (const m of String(c.body).matchAll(/https:\/\/[^\s<>"'()\]\[`]+/g)) {
            const url = m[0].replace(/[.,;:!?*_]+$/, '');
            const low = url.toLowerCase();
            if (!low.startsWith(base)) continue;
            const rest = low.slice(base.length);
            const kind = /^play\.html\?(.*&)?game=/.test(rest) ? 'game'
                : /^design\//.test(rest) ? 'edit'
                : /^(index\.html)?\?[^#]*#\/(guide|assets|games)/.test(rest) || /^(index\.html)?#\/(guide|assets|games)/.test(rest) ? 'docs' : null;
            if (kind && !found[kind]) found[kind] = { url, at: c.created_at ?? null };
        }
        if (found.game && found.edit && found.docs) break;
    }
    return found;
}

/** Safe HTML for comment text: escapes everything, then a few markdown bits (code, bold, links, images, lists). */
export function markdownLite(text = '') {
    const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const src = String(text ?? '').replace(/<!--[\s\S]*?-->/g, '').trim();
    const blocks = src.split(/```/);
    return blocks.map((block, i) => {
        if (i % 2) return `<pre><code>${esc(block.replace(/^[a-z]*\n/, ''))}</code></pre>`;
        let s = esc(block);
        s = s.replace(/!\[([^\]]*)\]\((https:\/\/[^)\s]+)\)/g, '<img alt="$1" src="$2" loading="lazy">');
        s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
        s = s.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
        s = s.replace(/`([^`\n]+)`/g, '<code>$1</code>');
        s = s.replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>');
        s = s.replace(/^#{1,6}\s+(.+)$/gm, '<b>$1</b>');
        s = s.replace(/^\s*[-*]\s+\[( |x|X)\]\s+(.+)$/gm, (_, c, t) => `${c === ' ' ? '☐' : '☑'} ${t}`);
        s = s.replace(/^\s*[-*]\s+(.+)$/gm, '• $1');
        return s.replace(/\n/g, '<br>');
    }).join('');
}

/** "AT-12-name.png" style safe file name. */
export function safeFileName(name) {
    const dot = name.lastIndexOf('.');
    const base = (dot > 0 ? name.slice(0, dot) : name).normalize('NFC').replace(/[^\p{L}\p{N}_.-]+/gu, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') || 'file';
    const ext = dot > 0 ? name.slice(dot).toLowerCase().replace(/[^.\w]/g, '') : '';
    return `${base.slice(0, 60)}${ext}`;
}

/** Relative time like "5 мин" / "5 min". */
export function ago(iso, lang = 'bg', now = Date.now()) {
    const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
    const u = lang === 'bg' ? ['сек', 'мин', 'ч', 'д'] : ['s', 'min', 'h', 'd'];
    if (s < 60) return `${s} ${u[0]}`;
    if (s < 3600) return `${Math.round(s / 60)} ${u[1]}`;
    if (s < 86400) return `${Math.round(s / 3600)} ${u[2]}`;
    return `${Math.round(s / 86400)} ${u[3]}`;
}

// ---------------------------------------------------------------- where a task stands: last action, next step

const GPT_MARKS = /codex-review-receipt|codex-pull-request-review-summary|_\(GPT|_\(отговор на GPT/;

/** Who did a comment's action (GPT pasted by Martin still counts as GPT) and what kind of action it was. */
export function classify(c, config) {
    const body = c.body ?? '';
    let kind = commentKind(body);
    if (/codex-review-receipt|codex-pull-request-review-summary/.test(body)) kind = 'review';
    let who = authorKind(c.user, config);
    if (kind === 'spec' || kind === 'review' || kind === 'assets' || GPT_MARKS.test(body)) who = 'gpt';
    else if (kind === 'start' || kind === 'conflicts') who = 'human';
    else if (kind === 'error' || kind === 'limit' || kind === 'retry') who = 'bot';
    return { who, kind: kind ?? 'comment' };
}

/** The first line of a comment that says something (no markers, headings, links to the job, code). */
export function summarize(body = '', max = 170) {
    const lines = String(body).replace(/<!--[\s\S]*?-->/g, '').replace(/```[\s\S]*?```/g, '').split('\n')
        .map((l) => l.replace(/^#+\s*/, '').replace(/^[-*]\s+/, '').replace(/\*\*|__|`/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').trim())
        .filter((l) => l && !/^Claude finished|^—+$|^-{3,}$|^_\(|^<details|^<summary|^Reviewed commit|^ℹ️/.test(l));
    const text = lines.slice(0, 2).join(' · ');
    return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/**
 * Where a task stands: the last thing an agent (or Martin) did, and the next step – who acts and what.
 * `comments` = the task's comments and those of its open PR (any order); `openPr` = that PR or null.
 * `runs` (optional) = recent "AI Team" workflow runs: with them a start that never became a run (cancelled,
 * failed, never queued) is `stalled` instead of `working`, with its reason and the other Claude runs going now.
 * A failed task (an error comment or status failed) → `failed` with the `reason` from that comment and its run link.
 * An open PR with merge conflicts → `conflicts` (with the `reason` of a failed fix, or `stalled` when its run never went).
 * next.action: spec | implement | working | stalled | failed | conflicts | review | revise | approve | answer | fixSetup | unstop | done
 */
export function taskProgress({ task, comments, openPr, config, runs, now = Date.now() }) {
    const sorted = [...comments].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
    const events = sorted.map((c) => {
        const kind = classify(c, config);
        // a start is the prompt itself: its label says enough
        return { ...kind, at: c.created_at, url: c.html_url, summary: kind.kind === 'start' || kind.kind === 'conflicts' ? '' : summarize(c.body), user: c.user?.login ?? '' };
    });
    const meaningful = events.filter((e) => e.kind !== 'comment' || e.who === 'claude' || e.who === 'gpt');
    const last = meaningful[meaningful.length - 1] ?? null;
    const pr = openPr ? openPr.number : null;
    const next = (who, action) => ({ who, action, pr });

    let step;
    if (task.status === 'completed' || !task.open) step = next('done', 'done');
    else if (task.stopped) step = next('human', 'unstop');
    else if (last?.kind === 'error' && /не е свързан|not connected/i.test(last.summary)) step = next('human', 'fixSetup');
    else if (prConflicts(openPr)) {
        // the PR cannot be merged until its conflicts are gone: that comes before review, approval or an older error
        if (last?.kind === 'conflicts') {
            const stalled = runs ? stalledRun({ task: { title: openPr.title, key: `PR-${pr}` }, runs, startAt: last.at, now }) : null;
            step = stalled ? { ...next('human', 'conflicts'), stalled: stalled.reason, run: stalled.run } : next('claude', 'working');
        } else {
            const body = last?.kind === 'error' ? sorted.find((c) => c.created_at === last.at)?.body ?? '' : '';
            step = { ...next('human', 'conflicts'), reason: body ? failureReason(body) : '', run: body ? runLink(body) : null };
        }
    }
    else if (last?.kind === 'error' || (task.status === 'failed' && last?.kind !== 'start')) {
        const error = [...events].reverse().find((e) => e.kind === 'error');
        step = { ...next('human', 'failed'), reason: error ? failureReason(sorted.find((c) => c.created_at === error.at)?.body ?? '') : '', run: error ? runLink(sorted.find((c) => c.created_at === error.at)?.body ?? '') : null };
    }
    else if (last?.kind === 'question') step = next('human', 'answer');
    else if (openPr) {
        if (task.status === 'awaiting-approval' || last?.kind === 'limit' || (last?.who === 'gpt' && last.kind === 'review' && /didn.t find any major issues|приемам|no major issues/i.test(sorted[sorted.length - 1]?.body ?? last.summary))) step = next('human', 'approve');
        else if (last?.kind === 'revision' || task.status === 'revision-required') step = next('claude', 'working');
        else if (last?.who === 'gpt' && last.kind === 'review') step = next('claude', 'revise');
        else step = next('gpt', 'review');
    } else if (task.status === 'in-progress' || last?.kind === 'start' || last?.kind === 'retry') {
        const stalled = runs ? stalledRun({ task, runs, startAt: lastStartAt(events), now }) : null;
        step = stalled ? { ...next('human', 'stalled'), ...stalled } : next('claude', 'working');
    }
    else if (last?.kind === 'spec' || last?.kind === 'assets' || task.executor === 'claude') step = next('claude', 'implement');
    else step = next('gpt', 'spec');
    return { last, next: step };
}

const ACTIVE = new Set(['queued', 'in_progress', 'waiting', 'pending', 'requested']);
/** A Claude start is still on its way to a run for this long (GitHub lists a new run after a few seconds). */
const START_GRACE_MS = 3 * 60 * 1000;

function lastStartAt(events) {
    const starts = events.filter((e) => e.kind === 'start' || e.kind === 'retry');
    return starts.length ? starts[starts.length - 1].at : null;
}

/**
 * Is a started Claude run really going? Finds the run of the last `@claude` start (an `issue_comment` run
 * of the task's issue – its display title is the issue title – created at or after the start) and returns
 * null while it runs, else `{ reason, run }`: reason `cancelled` | `failed` | `ended` | `notStarted`.
 * Other tasks' Claude runs do not matter: each task has its own concurrency group, so tasks run side by side.
 */
export function stalledRun({ task, runs, startAt, now = Date.now() }) {
    const claudeRuns = runs.filter((r) => r.event === 'issue_comment' || (r.event === 'workflow_dispatch' && / retry$/.test(r.display_title ?? '')));
    const since = startAt ? Date.parse(startAt) - 60_000 : 0;
    const own = (r) => r.display_title === task.title || r.display_title === `${task.key}: retry`;
    const mine = claudeRuns.filter((r) => own(r) && Date.parse(r.created_at) >= since)
        .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
    if (mine.some((r) => ACTIVE.has(r.status))) return null;
    const run = mine.find((r) => r.conclusion !== 'skipped') ?? mine[0] ?? null;
    if (!run && startAt && now - Date.parse(startAt) < START_GRACE_MS) return null;
    const reason = !run ? 'notStarted' : run.conclusion === 'cancelled' ? 'cancelled' : run.conclusion === 'failure' ? 'failed' : 'ended';
    return { reason, run: run ? run.html_url : null };
}

/** The reason line of an error comment („Причина: …“), else its first line without markers. */
export function failureReason(body = '') {
    const m = /Причина(?: за спирането)?:\s*(.+)/.exec(body);
    return m ? m[1].trim() : summarize(body.replace(/https?:\/\/\S+/g, ''));
}

/** The GitHub Actions run link in a comment, if any. */
export function runLink(body = '') {
    return /(https:\/\/github\.com\/[^\s)]+\/actions\/runs\/\d+)/.exec(body)?.[1] ?? null;
}
