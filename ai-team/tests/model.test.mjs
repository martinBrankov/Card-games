// Unit tests of the task model and texts:  node --test ai-team/tests
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
    formatBody, parseBody, taskFromIssue, labelsFor, withLabel, fileConflicts, linkedIssues, authorKind, commentKind,
    buildPrompt, mentionComment, latestLinks, siteBase, gamesFromJson, gameLinks, siteLinks, integrationState, markdownLite, safeFileName, allLabels, STATUSES, ago, activityOf, agentModel,
} from '../web/src/model.js';
import { TEXTS } from '../web/src/i18n.js';

const config = JSON.parse(readFileSync(new URL('../config.json', import.meta.url)));

test('body round-trips through format and parse', () => {
    const data = { description: 'Направи бутон.\n\nВтори ред.', criteria: ['вижда се', 'работи'], files: ['app/src/a.ts'], attachments: ['ai-team/data/assets/AT-1/x.png'] };
    assert.deepEqual(parseBody(formatBody(data)), data);
});

test('empty sections parse as empty', () => {
    assert.deepEqual(parseBody(formatBody({})), { description: '', criteria: [], files: [], attachments: [] });
});

test('a plain issue body is all description', () => {
    assert.equal(parseBody('just text').description, 'just text');
    assert.equal(parseBody(null).description, '');
});

test('task from issue: labels → executor, priority, status', () => {
    const t = taskFromIssue({ number: 7, title: 'X', state: 'open', user: { login: 'martin' }, labels: [{ name: 'ai-task' }, { name: 'agent:claude' }, { name: 'prio:high' }, { name: 'status:review' }], body: formatBody({ description: 'd' }) });
    assert.equal(t.key, 'AT-7');
    assert.equal(t.executor, 'claude');
    assert.equal(t.priority, 'high');
    assert.equal(t.status, 'review');
    assert.equal(t.author, 'martin');
    assert.equal(t.description, 'd');
});

test('closed issue without a status label counts as completed', () => {
    assert.equal(taskFromIssue({ number: 1, title: 'x', state: 'closed', labels: [] }).status, 'completed');
    assert.equal(taskFromIssue({ number: 1, title: 'x', state: 'closed', state_reason: 'not_planned', labels: [] }).status, 'failed');
});

test('labels for a new task and swapping one label', () => {
    assert.deepEqual(labelsFor({ executor: 'both' }), ['ai-task', 'status:pending', 'prio:normal', 'agent:both']);
    assert.deepEqual(withLabel(['ai-task', 'status:pending', 'prio:low'], 'status:', 'review'), ['ai-task', 'prio:low', 'status:review']);
});

test('every status has a label and texts', () => {
    const names = allLabels().map((l) => l.name);
    for (const s of STATUSES) {
        assert.ok(names.includes(`status:${s}`));
        assert.ok(TEXTS.bg[`status.${s}`] && TEXTS.en[`status.${s}`]);
    }
    assert.equal(new Set(names).size, names.length);
    for (const l of allLabels()) assert.match(l.color, /^[0-9a-f]{6}$/);
});

test('bg and en have the same keys', () => {
    assert.deepEqual(Object.keys(TEXTS.en).sort(), Object.keys(TEXTS.bg).sort());
});

test('file conflicts: same file, folder containing it, closed tasks ignored', () => {
    const tasks = [
        { number: 1, open: true, status: 'in-progress', files: ['app/src/game/'] },
        { number: 2, open: true, status: 'completed', files: ['app/src/x.ts'] },
        { number: 3, open: false, status: 'review', files: ['app/src/x.ts'] },
        { number: 4, open: true, status: 'pending', files: ['./README.md'] },
    ];
    const hits = fileConflicts(['app/src/game/Belot.ts', 'app/src/x.ts', 'README.md'], tasks);
    assert.deepEqual(hits.map((h) => [h.path, h.task.number]), [['app/src/game/Belot.ts', 1], ['README.md', 4]]);
    assert.equal(fileConflicts(['README.md'], tasks, 4).length, 0);
});

test('linked issues match the shell script rules', () => {
    assert.deepEqual(linkedIssues({ body: 'Closes #12, fixes #3', branch: 'claude/issue-7-x', title: 'AT-12: y' }), [3, 7, 12]);
    assert.deepEqual(linkedIssues({ body: null }), []);
});

test('author kinds come from config bot logins', () => {
    assert.equal(authorKind({ login: 'chatgpt-codex-connector[bot]', type: 'Bot' }, config), 'gpt');
    assert.equal(authorKind({ login: 'claude[bot]', type: 'Bot' }, config), 'claude');
    assert.equal(authorKind({ login: 'github-actions[bot]', type: 'Bot' }, config), 'bot');
    assert.equal(authorKind({ login: 'martinBrankov', type: 'User' }, config), 'human');
});

test('comment kinds', () => {
    assert.equal(commentKind('<!-- ai-team:spec -->\n## x'), 'spec');
    assert.equal(commentKind('hello <!-- ai-team:spec -->'), null);
});

test('prompts name the task, the protocol and the roles', () => {
    const task = { key: 'AT-5', number: 5, title: 'Бутон' };
    const p = buildPrompt('implement', { task, repo: 'o/r', config, agent: 'claude' });
    assert.match(p, /ai-team\/AGENTS\.md/);
    assert.match(p, /Closes #5/);
    assert.match(p, /lead developer/);
    assert.match(buildPrompt('spec', { task, repo: 'o/r', config, agent: 'gpt' }), /<!-- ai-team:spec -->/);
    assert.match(buildPrompt('revise', { task, repo: 'o/r', config, agent: 'claude', pr: 9, feedback: 'поправи X' }), /поправи X/);
    assert.throws(() => buildPrompt('nope', { task, repo: 'o/r', config, agent: 'gpt' }));
    assert.equal(mentionComment('claude', 'do', 'start'), '<!-- ai-team:start -->\n@claude do');
    assert.equal(mentionComment('gpt', 'do'), '@codex do');
});

test('integration state is honest about unknowns', () => {
    assert.equal(integrationState([{ ok: true }, { ok: true }]).state, 'ok');
    assert.equal(integrationState([{ ok: true }, { ok: null }]).state, 'partial');
    assert.equal(integrationState([{ ok: false }]).state, 'off');
    assert.equal(integrationState([{ ok: null }]).state, 'unknown');
});

test('markdownLite escapes HTML and keeps safe links only', () => {
    const html = markdownLite('<script>x</script> **b** `c` [l](javascript:alert(1)) [ok](https://a.b) <!-- ai-team:spec -->');
    assert.ok(!html.includes('<script>'));
    assert.ok(!html.includes('href="javascript'));
    assert.match(html, /<b>b<\/b>/);
    assert.match(html, /<a href="https:\/\/a\.b"/);
    assert.ok(!html.includes('ai-team:spec'));
});

test('safe file names', () => {
    assert.equal(safeFileName('Снимка от екрана 1.PNG'), 'Снимка-от-екрана-1.png');
    assert.equal(safeFileName('a b.png'), 'a-b.png');
    assert.ok(!safeFileName('../../x.js').includes('/'));
    assert.equal(safeFileName('???'), 'file');
});

test('ago', () => {
    assert.equal(ago('2026-01-01T00:00:00Z', 'en', Date.parse('2026-01-01T00:05:00Z')), '5 min');
    assert.equal(ago('2026-01-01T00:00:00Z', 'bg', Date.parse('2026-01-03T00:00:00Z')), '2 д');
});

test('task progress: last action and next step', async () => {
    const { taskProgress, summarize } = await import('../web/src/model.js');
    const task = { key: 'AT-9', number: 9, title: 'x', status: 'assigned', executor: 'both', open: true, stopped: false };
    const at = (m) => `2026-12-02T10:${String(m).padStart(2, '0')}:00Z`;
    const human = { login: 'martinBrankov', type: 'User' };
    const claudeBot = { login: 'claude[bot]', type: 'Bot' };
    const codexBot = { login: 'chatgpt-codex-connector[bot]', type: 'Bot' };
    let p = taskProgress({ task, comments: [], openPr: null, config });
    assert.equal(p.last, null);
    assert.deepEqual([p.next.who, p.next.action], ['gpt', 'spec']);
    const spec = { user: human, created_at: at(1), body: '<!-- ai-team:spec -->\n## Техническо задание\n_(GPT, поставено от martin)_\n\nНаправи бутон.' };
    p = taskProgress({ task, comments: [spec], openPr: null, config });
    assert.deepEqual([p.last.who, p.last.kind, p.next.who, p.next.action], ['gpt', 'spec', 'claude', 'implement']);
    assert.equal(p.last.summary, 'Техническо задание · Направи бутон.');
    const started = { user: human, created_at: at(2), body: '<!-- ai-team:start -->\n@claude You are Claude…' };
    p = taskProgress({ task, comments: [spec, started], openPr: null, config });
    assert.deepEqual([p.last.who, p.next.who, p.next.action], ['human', 'claude', 'working']);
    const result = { user: claudeBot, created_at: at(3), body: '**Claude finished @martin\'s task in 2m** —— [View job](x)\n\n---\nГотово: PR #12' };
    const pr = { number: 12 };
    p = taskProgress({ task: { ...task, status: 'review' }, comments: [spec, started, result], openPr: pr, config });
    assert.deepEqual([p.last.who, p.next.who, p.next.action, p.next.pr], ['claude', 'gpt', 'review', 12]);
    assert.equal(p.last.summary, 'Готово: PR #12');
    const ok = { user: codexBot, created_at: at(4), body: "<!-- codex-review-receipt:v1 -->\n\nCodex Review: Didn't find any major issues. Chef's kiss." };
    p = taskProgress({ task: { ...task, status: 'review' }, comments: [spec, result, ok], openPr: pr, config });
    assert.deepEqual([p.last.who, p.next.who, p.next.action], ['gpt', 'human', 'approve']);
    const findings = { user: codexBot, created_at: at(4), body: '<!-- codex-pull-request-review-summary -->\nP1: the button is cut' };
    p = taskProgress({ task: { ...task, status: 'review' }, comments: [result, findings], openPr: pr, config });
    assert.deepEqual([p.next.who, p.next.action], ['claude', 'revise']);
    const error = { user: { login: 'github-actions[bot]', type: 'Bot' }, created_at: at(5), body: '<!-- ai-team:error -->\n⚠️ Claude не е свързан' };
    assert.equal(taskProgress({ task, comments: [spec, error], openPr: null, config }).next.action, 'fixSetup');
    assert.equal(taskProgress({ task: { ...task, status: 'completed' }, comments: [], openPr: null, config }).next.action, 'done');
    assert.equal(summarize('<!-- x -->\n```js\ncode\n```\n**Bold** [link](http://a)'), 'Bold link');
});

test('latest links: newest game / edit / docs link of the site, other hosts ignored', () => {
    const B = 'https://martinbrankov.github.io/Card-games/';
    const comments = [
        { created_at: '2026-12-01T10:00:00Z', body: `old ${B}play.html?game=belot&v=aaa1111 and ${B}?v=aaa1111#/guide/games.` },
        { created_at: '2026-12-02T10:00:00Z', body: `🎮 ${B}play.html?game=dama&v=bbb2222 · ✏️ [Едит](${B}design/?v=bbb2222&page=games/dama) https://example.com/play.html?game=x` },
    ];
    assert.equal(siteBase('martinBrankov/Card-games'), B);
    const l = latestLinks(comments, 'martinBrankov/Card-games');
    assert.equal(l.game.url, `${B}play.html?game=dama&v=bbb2222`);
    assert.equal(l.edit.url, `${B}design/?v=bbb2222&page=games/dama`);
    assert.equal(l.docs.url, `${B}?v=aaa1111#/guide/games`);
    assert.deepEqual(latestLinks([{ body: 'no links' }], 'martinBrankov/Card-games'), { game: null, edit: null, docs: null });
});

test('games: every game folder of the app (games.json of the site), in order, with play / edit links', async () => {
    const { readGames, gamesJson } = await import('../../app/scripts/games.mjs');
    const folders = readGames();
    const games = gamesFromJson(gamesJson(folders));
    assert.deepEqual(games.map((g) => g.id), folders.map((g) => g.id));
    assert.deepEqual(games[0], { id: 'belot', name: 'Белот' });
    const B = 'https://martinbrankov.github.io/Card-games/';
    assert.deepEqual(gameLinks('martinBrankov/Card-games', '358'), { play: `${B}play.html?game=358`, edit: `${B}design/?page=games/358` });
    assert.equal(siteLinks('martinBrankov/Card-games').edit, `${B}design/`);
    assert.deepEqual(gamesFromJson(''), []);
    assert.deepEqual(gamesFromJson('{"id":"x"}'), []);
});

test('activity marks: every open status is either worked on or waiting', () => {
    assert.equal(activityOf('in-progress'), 'active');
    assert.equal(activityOf('review'), 'active');
    assert.equal(activityOf('revision-required'), 'active');
    assert.equal(activityOf('pending'), 'waiting');
    assert.equal(activityOf('awaiting-approval'), 'waiting');
    assert.equal(activityOf('completed'), null);
    for (const s of STATUSES) assert.equal(activityOf(s) === null, s === 'completed' || s === 'failed', s);
    for (const lang of Object.keys(TEXTS)) for (const a of ['active', 'waiting']) assert.ok(TEXTS[lang][`act.${a}`], `${lang} act.${a}`);
});

test('stalled start: a cancelled / missing run is not „Claude работи“', async () => {
    const { taskProgress, stalledRun } = await import('../web/src/model.js');
    const task = { key: 'AT-25', number: 25, title: 'Омаха', status: 'assigned', executor: 'both', open: true, stopped: false };
    const human = { login: 'martinBrankov', type: 'User' };
    const started = { user: human, created_at: '2026-12-03T19:39:27Z', body: '<!-- ai-team:start -->\n@claude …' };
    const run = (o) => ({ event: 'issue_comment', display_title: 'Омаха', created_at: '2026-12-03T19:39:31Z', status: 'completed', conclusion: 'skipped', html_url: 'u', ...o });
    const later = Date.parse('2026-12-04T12:00:00Z');
    // the run of the start was cancelled while it waited; another task's Claude going now does not block it
    const runs = [run({ conclusion: 'skipped' }), run({ created_at: '2026-12-03T19:39:32Z', conclusion: 'cancelled', html_url: 'c' }),
        run({ display_title: 'Уно', status: 'in_progress', conclusion: null })];
    let p = taskProgress({ task, comments: [started], openPr: null, config, runs, now: later });
    assert.deepEqual([p.next.who, p.next.action, p.next.reason, p.next.run], ['human', 'stalled', 'cancelled', 'c']);
    // its own run is going → working
    p = taskProgress({ task, comments: [started], openPr: null, config, runs: [run({ status: 'queued', conclusion: null })], now: later });
    assert.equal(p.next.action, 'working');
    // no run yet, just started → working; long ago → notStarted
    assert.equal(stalledRun({ task, runs: [], startAt: started.created_at, now: Date.parse(started.created_at) + 30_000 }), null);
    assert.equal(stalledRun({ task, runs: [], startAt: started.created_at, now: later }).reason, 'notStarted');
    assert.equal(stalledRun({ task, runs: [run({ conclusion: 'failure' })], startAt: started.created_at, now: later }).reason, 'failed');
    // without runs (not loaded) the old answer stays
    assert.equal(taskProgress({ task, comments: [started], openPr: null, config }).next.action, 'working');
});

test('failed task: reason + „fix and resume“, retries count as work', async () => {
    const { taskProgress, failureReason, runLink, buildPrompt } = await import('../web/src/model.js');
    const task = { key: 'AT-7', number: 7, title: 'Бакара', status: 'failed', executor: 'both', open: true, stopped: false };
    const bot = { login: 'github-actions[bot]', type: 'Bot' };
    const human = { login: 'martinBrankov', type: 'User' };
    const at = (m) => `2026-12-04T10:${String(m).padStart(2, '0')}:00Z`;
    const start = { user: human, created_at: at(1), body: '<!-- ai-team:start -->\n@claude …' };
    const retry = { user: bot, created_at: at(2), body: '<!-- ai-team:retry -->\n🔁 Опит 2\nПричина за спирането: Claude стигна лимита от ходове, преди да завърши.\nhttps://github.com/o/r/actions/runs/11' };
    const error = { user: bot, created_at: at(3), body: '<!-- ai-team:error -->\n❌ Неуспешна след 3 опита.\nПричина: Стъпка „x“ се провали.\nhttps://github.com/o/r/actions/runs/12\nНатисни …' };
    let p = taskProgress({ task: { ...task, status: 'in-progress' }, comments: [start, retry], openPr: null, config });
    assert.deepEqual([p.last.kind, p.last.who, p.next.action], ['retry', 'bot', 'working']);
    p = taskProgress({ task, comments: [start, retry, error], openPr: null, config });
    assert.deepEqual([p.next.who, p.next.action, p.next.reason, p.next.run], ['human', 'failed', 'Стъпка „x“ се провали.', 'https://github.com/o/r/actions/runs/12']);
    // status failed without an error comment (set by hand / sweep) still offers the fix
    assert.equal(taskProgress({ task, comments: [], openPr: null, config }).next.action, 'failed');
    // old error format
    assert.equal(failureReason('<!-- ai-team:error -->\n❌ Claude спря с грешка: https://github.com/o/r/actions/runs/9'), '❌ Claude спря с грешка:');
    assert.equal(runLink('x https://github.com/o/r/actions/runs/9 y'), 'https://github.com/o/r/actions/runs/9');
    const prompt = buildPrompt('fix', { task, repo: 'o/r', config, agent: 'claude', feedback: 'лимит' });
    assert.match(prompt, /Reason: лимит/); assert.match(prompt, /claude\/issue-7-/); assert.match(prompt, /Closes #7/);
});

test('merge conflicts: „Оправи конфликтите“ first, Claude working, a failed fix keeps the button with its reason', async () => {
    const { taskProgress, prConflicts, conflictsComment } = await import('../web/src/model.js');
    const task = { key: 'AT-3', number: 3, title: 'Омаха', status: 'awaiting-approval', executor: 'both', open: true, stopped: false };
    const at = (m) => `2026-12-05T10:${String(m).padStart(2, '0')}:00Z`;
    const human = { login: 'martinBrankov', type: 'User' };
    const bot = { login: 'github-actions[bot]', type: 'Bot' };
    const pr = { number: 58, title: 'AT-3: Омаха', state: 'open', mergeable: false, mergeable_state: 'dirty' };
    // only the single-PR object knows: unknown (null) or a list item is not a conflict, a closed PR never is
    assert.equal(prConflicts(pr), true);
    assert.equal(prConflicts({ ...pr, mergeable: null, mergeable_state: 'unknown' }), false);
    assert.equal(prConflicts({ number: 58, state: 'open' }), false);
    assert.equal(prConflicts({ ...pr, state: 'closed' }), false);
    assert.equal(prConflicts(null), false);
    // the marker starts the conflicts job, never the general @claude job
    const body = conflictsComment(58);
    assert.ok(body.startsWith('<!-- ai-team:conflicts -->') && body.includes('#58') && !body.includes('@claude'));

    const result = { user: { login: 'claude[bot]', type: 'Bot' }, created_at: at(1), body: '<!-- ai-team:result -->\nГотово' };
    let p = taskProgress({ task, comments: [result], openPr: pr, config });
    assert.deepEqual([p.next.who, p.next.action, p.next.pr], ['human', 'conflicts', 58]);
    const asked = { user: human, created_at: at(2), body };
    p = taskProgress({ task, comments: [result, asked], openPr: pr, config });
    assert.deepEqual([p.last.who, p.last.kind, p.last.summary, p.next.who, p.next.action], ['human', 'conflicts', '', 'claude', 'working']);
    // its run (title = the PR's title) is going → working; it never went → the button again, with why
    const run = (o) => ({ event: 'issue_comment', display_title: 'AT-3: Омаха', created_at: at(2), status: 'in_progress', conclusion: null, html_url: 'r', ...o });
    const later = Date.parse('2026-12-05T12:00:00Z');
    assert.equal(taskProgress({ task, comments: [result, asked], openPr: pr, config, runs: [run()], now: later }).next.action, 'working');
    p = taskProgress({ task, comments: [result, asked], openPr: pr, config, runs: [run({ status: 'completed', conclusion: 'cancelled' })], now: later });
    assert.deepEqual([p.next.action, p.next.stalled, p.next.run], ['conflicts', 'cancelled', 'r']);
    // the job failed → the button stays, with the job's reason and run
    const error = { user: bot, created_at: at(3), body: '<!-- ai-team:error -->\n❌ Конфликтите не са оправени.\nПричина: останаха маркери за конфликт в: `a.ts`\nhttps://github.com/o/r/actions/runs/5' };
    p = taskProgress({ task, comments: [result, asked, error], openPr: pr, config });
    assert.deepEqual([p.next.action, p.next.reason, p.next.run], ['conflicts', 'останаха маркери за конфликт в: `a.ts`', 'https://github.com/o/r/actions/runs/5']);
    // fixed (GitHub says mergeable again) → back to the normal flow
    assert.equal(taskProgress({ task, comments: [result, asked], openPr: { ...pr, mergeable: true, mergeable_state: 'clean' }, config }).next.action, 'approve');
});

test('models: defaults, the config choice, and GPT\'s choice written into its prompt', () => {
    assert.deepEqual(agentModel({}, 'claude'), { model: 'claude-opus-5-5', effort: 'high' });
    assert.deepEqual(agentModel({}, 'gpt'), { model: '', effort: '' });
    const config = { agents: { claude: { roles: [], model: 'claude-sonnet-5-5', effort: 'medium' }, gpt: { roles: [], model: 'gpt-5-codex', effort: 'high' } } };
    assert.deepEqual(agentModel(config, 'claude'), { model: 'claude-sonnet-5-5', effort: 'medium' });
    const task = { key: 'AT-1', number: 1, title: 'x' };
    assert.match(buildPrompt('spec', { task, repo: 'a/b', config, agent: 'gpt' }), /model gpt-5-codex, reasoning effort high/);
    assert.doesNotMatch(buildPrompt('implement', { task, repo: 'a/b', config, agent: 'claude' }), /Martin chose/);
    const repoConfig = JSON.parse(readFileSync(new URL('../config.json', import.meta.url), 'utf8'));
    assert.deepEqual(agentModel(repoConfig, 'claude'), { model: 'claude-opus-5-5', effort: 'high' });
});
