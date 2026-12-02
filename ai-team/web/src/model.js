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
/** Who acts next on a task (label `next:*`, set from the latest handoff): an agent, Martin, or nobody (done). */
export const NEXT = ['gpt', 'claude', 'martin', 'none'];

/** Role ids an agent can have (texts in i18n). */
export const ROLES = ['project-manager', 'architect', 'ui-ux', 'specs', 'review', 'lead-developer', 'implementation', 'assets', 'optimization', 'bugfix', 'testing'];

const STATUS_COLORS = {
    pending: '6e7681', assigned: '1f6feb', 'in-progress': 'd29922', review: 'a371f7',
    'revision-required': 'db6d28', 'awaiting-approval': 'f778ba', completed: '2ea043', failed: 'da3633',
};

const NEXT_COLORS = { gpt: '19c37d', claude: 'd97a4a', martin: 'f778ba', none: 'cccccc' };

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
        ...NEXT.map((n) => ({ name: `next:${n}`, color: NEXT_COLORS[n], description: `Next step: ${n}` })),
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
        next: pick(names, 'next:', NEXT, null),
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

export const HANDOFF_MARK = '<!-- ai-team:handoff -->';

const NEXT_WORDS = {
    gpt: ['gpt', 'codex', 'gpt/codex', 'gpt / codex'], claude: ['claude'],
    martin: ['martin', 'мартин', 'човек', 'human'], none: ['none', 'никой', 'няма', '—', '-', 'готово'],
};
const YES = ['да', 'yes', 'true'];
const NO = ['не', 'no', 'false'];

/**
 * The handoff block every agent ends its comment with (see ai-team/AGENTS.md → „Предаване“):
 * who is next, whether more work is expected, what Martin must do, where the assets are, and the prompt for the next agent.
 */
export function formatHandoff({ next = 'none', more = false, martin = '', assets = [], prompt = '' }) {
    const who = { gpt: 'GPT', claude: 'Claude', martin: 'Мартин', none: 'никой' }[next] ?? next;
    return [
        HANDOFF_MARK,
        '### ➡️ Следващ ход',
        `- **Следващ:** ${who}`,
        `- **Още работа:** ${more ? 'да' : 'не'}`,
        `- **От Мартин:** ${martin.trim() || 'нищо'}`,
        `- **Асети:** ${assets.length ? assets.map((a) => `\`${a}\``).join(', ') : '—'}`,
        '',
        '**Промпт за следващия:**',
        '```text',
        prompt.trim() || '—',
        '```',
    ].join('\n');
}

/** The handoff in a comment body (anywhere in it, usually at the end), or null. */
export function parseHandoff(body = '') {
    const text = String(body ?? '').replace(/\r/g, '');
    const at = text.indexOf(HANDOFF_MARK);
    if (at < 0) return null;
    const block = text.slice(at + HANDOFF_MARK.length);
    const field = (...names) => {
        for (const n of names) {
            const m = new RegExp(`^\\s*[-*]?\\s*\\**${n}\\**\\s*:?\\s*\\**\\s*:?\\s*(.+)$`, 'im').exec(block);
            if (m) return m[1].trim();
        }
        return '';
    };
    const nextRaw = field('Следващ(?: агент)?', 'Next(?: agent)?').toLowerCase().replace(/[*_`.]/g, '').trim();
    const next = Object.keys(NEXT_WORDS).find((k) => NEXT_WORDS[k].some((w) => nextRaw === w || nextRaw.startsWith(`${w} `) || nextRaw.startsWith(`${w}(`))) ?? null;
    const moreRaw = field('Още работа', 'Очаква се още работа', 'More work').toLowerCase();
    const more = YES.some((w) => moreRaw.startsWith(w)) ? true : NO.some((w) => moreRaw.startsWith(w)) ? false : null;
    const martinRaw = field('От Мартин', 'Действие от Мартин', 'Martin');
    const martin = /^(нищо|няма|—|-|none|nothing)\.?$/i.test(martinRaw) ? '' : martinRaw;
    const assetsRaw = field('Асети', 'Assets');
    const assets = [...assetsRaw.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
    const code = /```[a-z]*\n([\s\S]*?)```/.exec(block);
    const prompt = code && code[1].trim() !== '—' ? code[1].trim() : '';
    return { next, more, martin, assets, prompt };
}

/** The latest handoff of a task: { ...handoff, comment } from its comments (oldest first), or null. */
export function latestHandoff(comments = []) {
    for (let i = comments.length - 1; i >= 0; i--) {
        const h = parseHandoff(comments[i].body);
        if (h) return { ...h, comment: comments[i] };
    }
    return null;
}

/** Folder where the assets of a task are published, e.g. ai-team/data/assets/AT-5. */
export const assetFolder = (task, config) => `${config?.paths?.assets ?? 'ai-team/data/assets'}/${task.key}`;

const HANDOFF_RULE = (task, config) => [
    `Publish every file you produce for the next agent (pictures, sheets, specs) in ${assetFolder(task, config)}/ on your branch and list the paths.`,
    'End your comment with the handoff block (ai-team/AGENTS.md → „Предаване“): it starts with <!-- ai-team:handoff -->,',
    'says who is next (GPT, Claude, Мартин or никой), whether more work is expected (да / не), what Martin must do to continue (or „нищо“), the asset paths,',
    'and gives the full prompt for the next agent in a ```text block. Do not write @claude or @codex in it (that would start an agent); the panel sends it.',
].join(' ');

const ROLE_EN = {
    'project-manager': 'project manager', architect: 'software architect', 'ui-ux': 'UI/UX designer', specs: 'author of concepts and specs',
    review: 'reviewer of results', 'lead-developer': 'lead developer', implementation: 'implementer of features', assets: 'integrator of graphic assets',
    optimization: 'code optimizer', bugfix: 'bug hunter and fixer', testing: 'tester',
};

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
    const tail = {
        spec: [
            'Write the technical specification for this task: goal, steps, affected files, testable acceptance criteria, how to test.',
            `Post it as a comment on issue #${task.number} that starts with <!-- ai-team:spec --> and the heading "## Техническо задание". Write in Bulgarian.`,
            'If something essential is unclear, ask Martin with a comment that starts with <!-- ai-team:question --> instead.',
        ],
        implement: [
            'Implement it following the latest <!-- ai-team:spec --> comment (if any) and the acceptance criteria.',
            `Work on a new branch (never on main), run the checks the repository allows, open a pull request titled "${task.key}: …" with "Closes #${task.number}" in its description (or give the link to create it).`,
            'Finish with a comment that starts with <!-- ai-team:result -->, in Bulgarian: what changed, how you checked it, what is left.',
        ],
        review: [
            `Review pull request #${pr} against the acceptance criteria and the spec. Report only real problems (with file and line).`,
            'If it is acceptable say so clearly ("Приемам"); otherwise list exactly what must be fixed. Write in Bulgarian.',
        ],
        revise: [
            `Fix this feedback on the branch of pull request #${pr ?? '(see the issue)'} (never on main), push, and answer with <!-- ai-team:result -->:`,
            feedback.trim(),
        ],
    }[kind];
    if (!tail) throw new Error(`unknown prompt kind: ${kind}`);
    return [...head, ...tail, HANDOFF_RULE(task, config)].filter(Boolean).join('\n');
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
