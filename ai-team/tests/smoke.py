"""
End-to-end check of the AI Team panel in headless Chrome at phone size (390 × 844).

The GitHub API is replaced by an in-memory fake (FakeGitHub below) – TEST FIXTURE ONLY, never shipped.
It checks that the panel makes the right GitHub calls for the whole flow:
  connect → home (real integration checks) → create a task (issue + labels + attachment upload)
  → start Claude (@claude comment + status label) → paste GPT spec → PR view (diff, approve = merge)
  → chat → files → settings (labels, roles) → emergency stop (config, workflow disabled, runs cancelled).
Screenshots: ai-team/tests/.shots/*.png

    python3 ai-team/tests/smoke.py
"""
import asyncio
import base64
import functools
import http.server
import json
import re
import shutil
import sys
import threading
from pathlib import Path
from urllib.parse import urlparse, parse_qs, unquote

from playwright.async_api import async_playwright

HERE = Path(__file__).resolve().parent
WEB = HERE.parent / 'web'
SHOTS = HERE / '.shots'
GAME_DIRS = HERE.parent.parent / 'app/src/game'
CONFIG = json.loads((HERE.parent / 'config.json').read_text())
REPO = 'martinBrankov/Card-games'


def site_games():
    """games.json as the app's build writes it: every app/src/game/<folder>/game.json, in menu order."""
    games = [json.loads(f.read_text(encoding='utf-8')) for f in GAME_DIRS.glob('*/game.json')]
    games.sort(key=lambda g: (g.get('order', 1000), g['id']))
    return json.dumps([{'id': g['id'], 'name': g['name']} for g in games], ensure_ascii=False)
NOW = '2026-12-01T20:00:00Z'


class FakeGitHub:
    """A tiny stateful stand-in for the endpoints the panel uses."""

    def __init__(self):
        self.calls = []
        self.labels = [{'name': 'bug'}]
        self.issues = {
            1: {**self.issue(1, 'AI Team · чат', ['ai-chat'], 'chat'), 'pull_request': {'url': 'x'}},  # the chat is a draft PR
            2: self.issue(2, 'Поправи бутона „Пас“', ['ai-task', 'agent:claude', 'prio:high', 'status:review'],
                          '<!-- ai-team:task v1 -->\n### Описание\nБутонът е изрязан.\n\n### Критерии за приемане\n- [ ] вижда се целият\n\n### Засегнати файлове\n- `app/src/components/action/ActionBar.ts`\n\n### Прикачени\n—\n'),
            4: self.issue(4, 'Направи нова игра Бакара', ['ai-task', 'agent:both', 'prio:normal', 'status:failed'], '<!-- ai-team:task v1 -->\n### Описание\nБакара.\n'),
            3: self.issue(3, 'Направи покер омаха', ['ai-task', 'agent:both', 'prio:normal', 'status:assigned'], '<!-- ai-team:task v1 -->\n### Описание\nОмаха.\n'),
        }
        self.comments = {1: [self.comment('martinBrankov', 'User', 'Здравейте, екип!'), self.comment('claude[bot]', 'Bot', '<!-- ai-team:result -->\nГотово: PR #5.')],
                         2: [self.comment('chatgpt-codex-connector[bot]', 'Bot', '<!-- ai-team:spec -->\n## Техническо задание\n- увеличи ширината')],
                         4: [self.comment('github-actions[bot]', 'Bot', '<!-- ai-team:error -->\n❌ Неуспешна след 3 опита.\nПричина: Claude стигна лимита от ходове, преди да завърши.\nhttps://github.com/martinBrankov/Card-games/actions/runs/12\nНатисни „Поправи и поднови“.')],
                         3: [self.comment('martinBrankov', 'User', '<!-- ai-team:start -->\n@claude You are Claude…')],
                         5: [self.comment('claude[bot]', 'Bot', '<!-- ai-team:result -->\nГотово.\n🎮 https://martinbrankov.github.io/Card-games/play.html?game=belot&v=abc1234 · ✏️ https://martinbrankov.github.io/Card-games/design/?v=abc1234&page=games/belot · 📖 https://martinbrankov.github.io/Card-games/?v=abc1234#/guide/games')]}
        self.next = 6
        self.config = dict(CONFIG)
        self.workflow_state = 'active'
        self.files = {'ai-team/data/assets/shared/.gitkeep': b'', 'app/public/asset-packs/dama/title@2x.webp': b'x', 'app/public/asset-packs/dama/pack.json': b'{}'}
        self.merged = False
        self.conflicts = False  # PR #5 has merge conflicts with main (GitHub: mergeable false, state dirty)

    @staticmethod
    def issue(n, title, labels, body):
        return {'number': n, 'title': title, 'state': 'open', 'labels': [{'name': x} for x in labels], 'body': body,
                'user': {'login': 'martinBrankov', 'type': 'User'}, 'html_url': f'https://github.com/{REPO}/issues/{n}',
                'updated_at': NOW, 'created_at': NOW, 'comments': 0}

    @staticmethod
    def comment(login, kind, body):
        return {'id': 1, 'user': {'login': login, 'type': kind}, 'body': body, 'created_at': NOW, 'updated_at': NOW}

    def pr(self):
        return {'number': 5, 'title': 'AT-2: Поправи бутона „Пас“', 'state': 'closed' if self.merged else 'open', 'merged': self.merged, 'merged_at': NOW if self.merged else None,
                'draft': False, 'body': 'Closes #2', 'head': {'ref': 'claude/issue-2-20261201', 'sha': 'abc123'}, 'base': {'ref': 'main'},
                'additions': 3, 'deletions': 1, 'mergeable': not self.conflicts, 'mergeable_state': 'dirty' if self.conflicts else 'clean', 'html_url': f'https://github.com/{REPO}/pull/5', 'updated_at': NOW, 'user': {'login': 'claude[bot]'}}

    def handle(self, method, url, body):
        u = urlparse(url)
        path, q = unquote(u.path), parse_qs(u.query)
        data = json.loads(body) if body else None
        self.calls.append((method, path, data))
        r = f'/repos/{REPO}'
        if path == '/user':
            return 200, {'login': 'martinBrankov', 'type': 'User'}
        if path == '/user/repos':
            return 200, [{'full_name': REPO, 'open_issues_count': 3, 'private': False, 'pushed_at': NOW}]
        if path == r:
            return 200, {'full_name': REPO, 'permissions': {'push': True}}
        if path == f'{r}/issues' and method == 'GET':
            want = set(q.get('labels', [''])[0].split(',')) - {''}
            items = [i for i in self.issues.values() if want <= {l['name'] for l in i['labels']} and (q.get('state') == ['all'] or i['state'] == 'open')]
            return 200, items
        if path == f'{r}/issues' and method == 'POST':
            n = self.next; self.next += 1
            self.issues[n] = self.issue(n, data['title'], data.get('labels', []), data.get('body', ''))
            self.comments[n] = []
            return 201, self.issues[n]
        m = re.fullmatch(rf'{r}/issues/(\d+)', path)
        if m:
            n = int(m.group(1))
            if method == 'PATCH':
                self.issues[n].update({k: v for k, v in data.items() if k != 'labels'})
            return 200, self.issues[n]
        m = re.fullmatch(rf'{r}/issues/(\d+)/labels', path)
        if m:
            self.issues[int(m.group(1))]['labels'] = [{'name': x} for x in data['labels']]
            return 200, self.issues[int(m.group(1))]['labels']
        m = re.fullmatch(rf'{r}/issues/(\d+)/comments', path)
        if m:
            n = int(m.group(1))
            if method == 'POST':
                c = self.comment('martinBrankov', 'User', data['body'])
                self.comments.setdefault(n, []).append(c)
                return 201, c
            return 200, self.comments.get(n, [])
        if path in (f'{r}/issues/comments', f'{r}/pulls/comments'):
            return 200, [c for cs in self.comments.values() for c in cs]
        if path == f'{r}/labels':
            if method == 'POST':
                self.labels.append({'name': data['name']})
                return 201, data
            return 200, self.labels
        if path == f'{r}/git/ref/heads/main':
            return 200, {'object': {'sha': 'abc'}}
        if path == f'{r}/git/refs' and method == 'POST':
            return 422, {'message': 'Reference already exists'}
        m = re.fullmatch(rf'{r}/pulls/(\d+)', path)
        if m and method == 'PATCH' and int(m.group(1)) in self.issues:
            self.issues[int(m.group(1))]['state'] = data.get('state', 'open')
            return 200, self.issues[int(m.group(1))]
        if path == f'{r}/pulls' and method == 'POST':
            n = self.next; self.next += 1
            self.issues[n] = {**self.issue(n, data['title'], [], data.get('body', '')), 'pull_request': {'url': 'x'}}
            self.comments[n] = []
            return 201, {'number': n}
        if path == f'{r}/pulls':
            return 200, [self.pr()] if not self.merged or q.get('state') == ['all'] else []
        if path == f'{r}/pulls/5':
            return 200, self.pr()
        if path == f'{r}/pulls/5/files':
            return 200, [{'filename': 'app/src/components/action/ActionBar.ts', 'status': 'modified', 'additions': 3, 'deletions': 1,
                          'patch': '@@ -10,7 +10,9 @@\n const W = 120;\n-const PAD = 4;\n+const PAD = 12;\n+// wider so the label fits\n'}]
        if path == f'{r}/pulls/5/reviews':
            return 200, [{'user': {'login': 'chatgpt-codex-connector[bot]', 'type': 'Bot'}, 'state': 'COMMENTED', 'body': 'Приемам.', 'submitted_at': NOW}]
        if path == f'{r}/pulls/5/merge':
            self.merged = True
            return 200, {'merged': True}
        if path.startswith(f'{r}/commits/abc123/check-runs'):
            return 200, {'check_runs': [{'name': 'build', 'status': 'completed', 'conclusion': 'success', 'html_url': 'https://github.com'}]}
        if path.startswith(f'{r}/git/matching-refs/heads/claude/issue-'):
            return 200, [{'ref': f'refs/heads/{path.split("heads/")[1]}20261201'}]
        if path == f'{r}/actions/workflows/ai-team.yml':
            return 200, {'path': '.github/workflows/ai-team.yml', 'state': self.workflow_state}
        if path == f'{r}/actions/workflows/ai-team.yml/disable':
            self.workflow_state = 'disabled_manually'
            return 204, None
        if path == f'{r}/actions/workflows/ai-team.yml/enable':
            self.workflow_state = 'active'
            return 204, None
        if path == f'{r}/actions/workflows/ai-team.yml/runs':
            status = q.get('status', [None])[0]
            runs = [{'id': 99, 'status': 'in_progress', 'conclusion': None, 'display_title': 'AT-2: @claude', 'event': 'issue_comment', 'created_at': NOW, 'html_url': 'https://github.com'},
                    {'id': 98, 'status': 'completed', 'conclusion': 'success', 'display_title': 'PR #5', 'event': 'pull_request', 'created_at': NOW, 'html_url': 'https://github.com'}]
            # the start of AT-3 was cancelled while it waited; a task started in the test runs at once
            runs.append({'id': 97, 'status': 'completed', 'conclusion': 'cancelled', 'display_title': 'Направи покер омаха', 'event': 'issue_comment', 'created_at': NOW, 'html_url': 'https://github.com/run/97'})
            for n, cs in self.comments.items():
                if n > 5 and any(c['body'].startswith('<!-- ai-team:start -->') for c in cs):
                    runs.append({'id': 90 + n, 'status': 'in_progress', 'conclusion': None, 'display_title': self.issues[n]['title'], 'event': 'issue_comment', 'created_at': NOW, 'html_url': 'https://github.com'})
            # „Оправи конфликтите“ on PR #5 → the conflicts job runs (its title = the PR's title)
            if any(c['body'].startswith('<!-- ai-team:conflicts -->') for c in self.comments.get(5, [])):
                runs.append({'id': 96, 'status': 'in_progress', 'conclusion': None, 'display_title': self.pr()['title'], 'event': 'issue_comment', 'created_at': NOW, 'html_url': 'https://github.com'})
            event = q.get('event', [None])[0]
            return 200, {'workflow_runs': [x for x in runs if (not status or x['status'] == status) and (not event or x['event'] == event)]}
        if re.fullmatch(rf'{r}/actions/runs/\d+/cancel', path):
            return 202, {}
        if path == f'{r}/actions/secrets/CLAUDE_CODE_OAUTH_TOKEN':
            return 200, {'name': 'CLAUDE_CODE_OAUTH_TOKEN'}
        m = re.fullmatch(rf'{r}/contents/(.+)', path)
        if m:
            p = m.group(1)
            if p == 'ai-team/config.json':
                if method == 'PUT':
                    self.config = json.loads(base64.b64decode(data['content']))
                    return 200, {'content': {'sha': 'sha2'}}
                return 200, {'content': base64.b64encode(json.dumps(self.config).encode()).decode(), 'sha': 'sha1', 'type': 'file'}
            if method == 'PUT':
                self.files[p] = base64.b64decode(data['content'])
                return 201, {'content': {'path': p}}
            kids = sorted({k[len(p) + 1:].split('/')[0] for k in self.files if k.startswith(p + '/')})
            if kids:
                return 200, [{'name': k, 'path': f'{p}/{k}', 'type': 'file' if f'{p}/{k}' in self.files else 'dir', 'size': len(self.files.get(f'{p}/{k}', b''))} for k in kids]
            if p in self.files:
                return 200, {'name': p.split('/')[-1], 'path': p, 'type': 'file', 'size': len(self.files[p]), 'html_url': 'https://github.com'}
            return 404, {'message': 'Not Found'}
        return 404, {'message': f'fake: no route {method} {path}'}

    def did(self, method, pattern):
        return [c for c in self.calls if c[0] == method and re.search(pattern, c[1])]


def serve():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(WEB)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return f'http://127.0.0.1:{server.server_address[1]}/'


def chrome():
    for p in ('/usr/bin/google-chrome', shutil.which('google-chrome'), shutil.which('chromium'),
              'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'):
        if p and Path(p).exists():
            return p
    return None


async def wire(page, gh, errors):
    """Routes the page's GitHub API, the site's games.json and raw pictures to the fake; collects page errors."""
    page.on('pageerror', lambda e: errors.append(f'pageerror: {e}'))
    page.on('console', lambda m: errors.append(f'console: {m.text}') if m.type == 'error' else None)

    async def api(route):
        req = route.request
        if req.method == 'OPTIONS':
            await route.fulfill(status=204, headers={'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*'})
            return
        status, data = gh.handle(req.method, req.url, req.post_data)
        await route.fulfill(status=status, headers={'access-control-allow-origin': '*', 'content-type': 'application/json', 'x-ratelimit-remaining': '4990', 'x-ratelimit-limit': '5000'},
                            body='' if data is None else json.dumps(data))
    await page.route('https://api.github.com/**', api)
    await page.route('**/games.json', lambda route: route.fulfill(  # the site's games: the real game folders
        status=200, headers={'access-control-allow-origin': '*', 'content-type': 'application/json'}, body=site_games()))
    icon = (WEB / 'icons' / 'icon-192.png').read_bytes()
    await page.route('https://raw.githubusercontent.com/**', lambda route: route.fulfill(status=200, headers={'content-type': 'image/png', 'access-control-allow-origin': '*'}, body=icon))


async def main():
    SHOTS.mkdir(exist_ok=True)
    gh = FakeGitHub()
    base = serve()
    failures, errors = [], []

    def check(ok, what):
        print(('  ✓ ' if ok else '  ✗ ') + what)
        if not ok:
            failures.append(what)

    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=chrome())
        ctx = await browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        page = await ctx.new_page()
        await wire(page, gh, errors)

        async def shot(name):
            await page.wait_for_timeout(350)
            await page.screenshot(path=str(SHOTS / f'{name}.png'))

        page.set_default_timeout(8000)
        try:
            await flow(page, base, gh, check, shot)
        except Exception as e:  # show what the page looked like
            await page.screenshot(path=str(SHOTS / 'error.png'))
            print('ERROR', type(e).__name__, str(e).splitlines()[0], errors[:5], gh.calls[-5:])
            failures.append('flow')

        # the same panel on a desktop screen, against a fresh fake
        dgh = FakeGitHub()
        dpage = await (await browser.new_context(viewport={'width': 1440, 'height': 900})).new_page()
        await wire(dpage, dgh, errors)
        dpage.set_default_timeout(8000)

        async def dshot(name):
            await dpage.wait_for_timeout(350)
            await dpage.screenshot(path=str(SHOTS / f'{name}.png'))
        try:
            await desktop(dpage, base, check, dshot)
        except Exception as e:
            await dpage.screenshot(path=str(SHOTS / 'error-desktop.png'))
            print('ERROR desktop', type(e).__name__, str(e).splitlines()[0], errors[:5])
            failures.append('desktop')
        await browser.close()

    # HTTP 404 / 422 answers the panel expects (a missing file, an existing branch) are logged by Chrome too
    real_errors = [e for e in errors if 'favicon' not in e and 'Failed to load resource' not in e]
    check(not real_errors, 'no page errors' + (f': {real_errors[:3]}' if real_errors else ''))
    print(f'screenshots: {SHOTS}')
    return 1 if failures else 0


async def flow(page, base, gh, check, shot):
        await page.goto(base)
        await page.wait_for_selector('.setup')
        await shot('01-setup')
        await page.fill('input[type=password]', 'github_pat_TEST')
        await page.click('button:has-text("Свържи")')
        await page.wait_for_selector('.agents')
        await shot('02-home')
        text = await page.inner_text('.agents')
        check('свързан' in text and 'Claude е отговарял' in text, 'home: real integration checks shown')
        check('Codex е писал' in text, 'home: Codex activity detected from its comments')
        await page.wait_for_selector('.games li')
        names = await page.locator('.games .game-name').all_inner_texts()
        hrefs = await page.locator('.games a, .site-links a').evaluate_all('els => els.map(e => e.href)')
        check(len(names) >= 6 and 'Белот' in names and 'Шах' in names, f'home: every game of the catalog listed ({len(names)})')
        check(any(u.endswith('play.html?game=belot') for u in hrefs) and any(u.endswith('design/?page=games/belot') for u in hrefs)
              and any(u.endswith('/design/') for u in hrefs), 'home: play / edit links per game and the edit view')
        await page.locator('.games').scroll_into_view_if_needed()
        await shot('02b-home-games')

        await page.click('nav.bottom a[href="#/board"]')
        await page.wait_for_selector('.board')
        await shot('03-board')
        check('AT-2' in await page.inner_text('.board'), 'board: task AT-2 in its column')
        check(await page.locator('.task-card.is-active .act-active').count() >= 1, 'board: task in review is marked ⚙ (worked on now)')
        check(await page.locator('.col-head .act-waiting').count() >= 1, 'board: waiting columns are marked ⏳')
        await page.locator('.task-card.is-active').scroll_into_view_if_needed()
        await shot('03b-board-active')

        # New task with an attachment, executor Claude, started right away.
        await page.click('nav.bottom a[href="#/new"]')
        await page.wait_for_selector('form.form')
        await page.fill('form input:not([type])', 'Нов екран за Сантасе')
        await page.fill('form textarea >> nth=0', 'Направи началния екран по-ясен.')
        await page.fill('form textarea >> nth=1', 'бутоните са големи\nтекстът се чете')
        await page.fill('form textarea >> nth=2', 'app/src/components/action/ActionBar.ts')
        await page.wait_for_selector('.warn')
        check('AT-2' in await page.inner_text('.warn'), 'new task: file conflict with AT-2 is shown')
        await page.click('.chip:has-text("Claude")')
        await page.set_input_files('form input[type=file]', files=[{'name': 'скица 1.png', 'mimeType': 'image/png', 'buffer': (HERE.parent / 'web/icons/icon-192.png').read_bytes()}])
        await page.check('form label.check input')
        await shot('04-new-task')
        await page.click('text=Създай задачата')
        await page.click('.sheet .btn.primary')
        await page.wait_for_selector('.task-title')
        await shot('05-task')
        created = gh.issues[6]
        labels = {l['name'] for l in created['labels']}
        check({'ai-task', 'agent:claude', 'prio:normal'} <= labels, 'create: issue labels ai-task / agent:claude / prio:normal')
        check('status:assigned' in labels, 'start: status → assigned')
        check(any(k.startswith('ai-team/data/assets/AT-6/') and k.endswith('скица-1.png') for k in gh.files), 'create: attachment uploaded to assets/AT-6')
        check('ai-team/data/assets/AT-6/' in created['body'] and 'Засегнати файлове' in created['body'], 'create: body lists attachment and files')
        start = [c for c in gh.comments[6] if '@claude' in c['body']]
        check(bool(start) and 'ai-team/AGENTS.md' in start[0]['body'] and 'Closes #6' in start[0]['body'], 'start: @claude comment with the protocol prompt')

        # GPT spec pasted back and handed to Claude.
        now = await page.inner_text('.now')
        check('последно действие' in now.lower() and 'claude работи' in now.lower(), 'task: top card shows the last action and the next step: ' + now.replace('\n', ' | ')[:90])
        await page.click('summary:has-text("Още действия")')
        await page.fill('textarea[placeholder^="Постави"]', '1. Увеличи бутоните\n2. Тествай на 390 px')
        await page.click('text=Запиши като задание')
        await page.wait_for_timeout(600)
        check(any(c['body'].startswith('<!-- ai-team:spec -->') for c in gh.comments[6]), 'spec: pasted GPT answer saved as spec comment')

        # Task AT-3: started, but GitHub cancelled the run while it waited → not „Claude работи“, a reason and „start again“ (other tasks' runs never block it).
        await page.goto(base + '#/task/3')
        await page.wait_for_selector('.now')
        await page.wait_for_timeout(400)
        await shot('05c-task-stalled')
        now3 = await page.inner_text('.now')
        check('отменено' in now3 and 'Изчакай' not in now3 and 'claude работи…' not in now3.lower(), 'task: a cancelled start shows its reason: ' + now3.replace('\n', ' | ')[:120])
        check(not await page.is_disabled('.now button.btn.claude'), 'task: „start again“ is free while another task\'s Claude runs')

        # Task AT-4 failed: the reason and „Поправи и поднови“ → a fix prompt that keeps the earlier branch.
        await page.goto(base + '#/task/4')
        await page.wait_for_selector('text=Поправи и поднови')
        await shot('05d-task-failed')
        check('лимита от ходове' in await page.inner_text('.now'), 'task: a failed task shows its reason')
        await page.click('.now button.btn.claude')
        await page.click('.sheet .btn.primary')
        await page.wait_for_timeout(600)
        fix = [c for c in gh.comments[4] if c['body'].startswith('<!-- ai-team:start -->')]
        check(bool(fix) and 'Reason: Claude стигна лимита' in fix[-1]['body'] and 'claude/issue-4-' in fix[-1]['body'], 'task: „Поправи и поднови“ starts Claude with the reason and the earlier branch')

        # Task AT-2's PR has merge conflicts → „Оправи конфликтите“ first; the button posts the marker on the PR.
        gh.conflicts = True
        await page.goto(base + '#/task/2')
        await page.wait_for_selector('.pr-card .btn.claude')
        await shot('05e-task-conflicts')
        check('конфликт' in (await page.inner_text('.now')).lower() and await page.is_disabled('.pr-card .btn.primary'),
              'conflicts: next step „Оправи конфликтите“, approve is off')
        await page.click('.now .btn.claude')
        await page.click('.sheet .btn.primary')
        await page.wait_for_selector('.pr-card >> text=Claude оправя конфликтите')
        posted = [c for c in gh.comments.get(5, []) if c['body'].startswith('<!-- ai-team:conflicts -->')]
        check(len(posted) == 1 and '@claude' not in posted[0]['body'] and 'claude работи' in (await page.inner_text('.now')).lower(),
              'conflicts: marker comment on PR #5 (no @claude), Claude works on it')
        await shot('05f-task-conflicts-fixing')
        gh.conflicts = False

        # Task AT-2 → its PR, approve and merge (reload: the same hash does not navigate).
        await page.goto(base + '#/task/2')
        await page.reload()
        await page.wait_for_selector('text=#5')
        await shot('05b-task-next')
        check('PR-а' in await page.inner_text('.now'), 'task with an open PR: next step is about the PR')
        prcard = await page.inner_text('.pr-card')
        check('#5' in prcard and 'Одобри' in prcard and 'проверките минаха' in prcard, 'task: open PR card with checks and approve: ' + prcard.replace('\n', ' | ')[:120])
        hrefs = await page.eval_on_selector_all('.links a', 'as => as.map(a => [a.href, a.target])')
        check(len(hrefs) == 3 and all(t == '_blank' for _, t in hrefs) and 'game=belot' in hrefs[0][0] and '/design/' in hrefs[1][0] and '#/guide/games' in hrefs[2][0],
              f'task: latest game / edit / docs links open in a new tab: {hrefs}')
        ys = [(await box(page, s))['y'] for s in ('.task-title', '.links', '.pr-card', '.now', 'details.more', '.timeline')]
        check(ys == sorted(ys) and len({round(x) for x in [(await box(page, s))['x'] for s in ('.task-title', '.now', '.links')]}) == 1,
              'phone task: one column – title, links, PR, next step, details, history')
        await page.click('li:has-text("#5")')
        await page.wait_for_selector('pre.diff', state='attached')
        await page.click('details.file summary')
        await shot('06-pr')
        await page.click('text=Одобри и слей в main')
        await page.click('.sheet .btn.primary')
        await page.wait_for_timeout(600)
        check(gh.merged and gh.did('PUT', r'/pulls/5/merge'), 'approve: PR merged through the API (squash)')

        await page.click('nav.bottom a[href="#/chat"]')
        await page.wait_for_selector('.composer')
        await page.fill('.composer textarea', 'Здравей, Claude!')
        await page.click('.composer .btn.primary')
        await page.wait_for_timeout(600)
        await shot('07-chat')
        check(any(c['body'] == 'Здравей, Claude!' for c in gh.comments[1]), 'chat: message posted to the chat issue')
        await page.click('button:has-text("Нов чат")')
        await page.click('.sheet .btn.primary')
        await page.wait_for_timeout(900)
        new_chat = [i for i in gh.issues.values() if i.get('pull_request') and i['state'] == 'open' and any(l['name'] == 'ai-chat' for l in i['labels'])]
        check(gh.issues[1]['state'] == 'closed' and len(new_chat) == 1 and new_chat[0]['number'] != 1, 'chat: „Нов чат“ closes the old PR and opens a new one')

        await page.click('nav.bottom a[href="#/files"]')
        await page.click('text=Асети на игрите')
        await page.click('text=dama')
        await page.wait_for_selector('.thumb img')
        await shot('08-files-games')
        check(await page.locator('.thumb').count() == 1, 'files: game pack pictures as thumbnails')
        await page.click('nav.bottom a[href="#/files"]')
        await page.click('text=Асети от задачите')
        await page.wait_for_selector('text=AT-6')
        await shot('08-files')

        await page.goto(base + '#/settings')
        await page.wait_for_selector('text=Роли на агентите')
        await page.click('text=Създай етикетите в repository')
        await page.wait_for_timeout(800)
        check(len(gh.did('POST', r'/repos/[^/]+/[^/]+/labels$')) == 19, 'settings: missing labels created')
        await page.click('.roles >> nth=0 >> .chip:has-text("тестване")')
        await page.click('section.card:has(.roles) >> text=Запиши в ai-team/config.json')
        await page.wait_for_timeout(600)
        check('testing' in gh.config['agents']['gpt']['roles'], 'settings: GPT role added and saved to config.json')
        # models: Claude Opus 5.5 / high by default; change Claude's effort and GPT's model, save
        models = page.locator('section.card:has(h2:has-text("Модели и ефорт"))')
        check(await models.locator('select >> nth=0').input_value() == 'claude-opus-5-5' and await models.locator('select >> nth=1').input_value() == 'high', 'settings: Claude is Opus 5.5 on high by default')
        await models.locator('select >> nth=1').select_option('max')
        await models.locator('input').fill('gpt-5-codex')
        await models.locator('select >> nth=2').select_option('high')
        await models.locator('text=Запиши в ai-team/config.json').click()
        await page.wait_for_timeout(600)
        a = gh.config['agents']
        check((a['claude'].get('model'), a['claude'].get('effort'), a['gpt'].get('model'), a['gpt'].get('effort')) == ('claude-opus-5-5', 'max', 'gpt-5-codex', 'high') and 'testing' in a['gpt']['roles'], 'settings: models and effort saved to config.json: ' + str(a['claude'].get('effort')) + ' ' + str(a['gpt'].get('model')))
        await models.scroll_into_view_if_needed()
        await shot('09-settings')

        await page.click('button.stop')
        await page.click('.sheet .btn.danger')
        await page.wait_for_selector('.banner')
        await shot('10-stopped')
        check(gh.config['stopped'] is True, 'stop: config.json stopped = true')
        check(gh.workflow_state == 'disabled_manually', 'stop: workflow disabled')
        check(bool(gh.did('POST', r'/actions/runs/99/cancel')), 'stop: running run cancelled')
        await page.click('button.stop.resume')
        await page.click('.sheet .btn.primary')
        await page.wait_for_timeout(600)
        check(gh.config['stopped'] is False and gh.workflow_state == 'active', 'resume: config and workflow back on')

        await page.click('button.lang')
        await page.wait_for_timeout(300)
        check('Tasks' in await page.inner_text('nav.bottom'), 'language: English')


async def box(page, selector):
    return await page.locator(selector).first.bounding_box()


async def desktop(page, base, check, shot):
    """1440 × 900: sidebar instead of the bottom bar, two columns on home / task / PR, settings in columns, dialog sheet."""
    await page.goto(base)
    await page.wait_for_selector('.setup')
    await page.fill('input[type=password]', 'github_pat_TEST')
    await page.click('button:has-text("Свържи")')
    await page.wait_for_selector('.games li')
    await shot('d1-home')
    nav = await box(page, 'nav.bottom')
    check(nav['x'] == 0 and nav['width'] < 300 and nav['height'] >= 850, f'desktop: navigation is a left sidebar ({nav})')
    check(await page.is_visible('nav.bottom a[href="#/settings"]'), 'desktop: settings in the sidebar')
    games, runs = await box(page, '.split-main'), await box(page, '.split-side')
    check(games['x'] + games['width'] <= runs['x'] and abs(games['y'] - runs['y']) < 2, 'desktop home: games | counts, runs, PRs side by side')

    await page.click('nav.bottom a[href="#/board"]')
    await page.wait_for_selector('.board .task-card')
    await shot('d2-board')
    cols = await page.locator('.board .col:not(.empty)').evaluate_all('els => els.map(e => e.getBoundingClientRect().width)')
    fits = await page.eval_on_selector('.board', 'b => b.scrollWidth <= b.clientWidth')
    check(fits and min(cols) >= 180, f'desktop board: every column fits, columns with tasks wider ({[round(w) for w in cols]})')

    await page.click('.task-card:has-text("AT-2")')
    await page.wait_for_selector('.pr-card')
    await shot('d3-task')
    main, side = await box(page, '.split-main .now'), await box(page, '.split-side .pr-card')
    check(main['x'] + main['width'] <= side['x'], 'desktop task: next step on the left, PR card on the right')
    check(await page.locator('nav.bottom a.on[href="#/board"]').count() == 1, 'desktop task: „Задачи“ marked in the sidebar')

    await page.click('.pr-card button:has-text("Виж промените")')
    await page.wait_for_selector('pre.diff', state='attached')
    await page.click('details.file summary')
    await shot('d4-pr')
    diff, decide = await box(page, '.split-main details.file'), await box(page, '.split-side .actions')
    check(diff['x'] + diff['width'] <= decide['x'], 'desktop PR: diff on the left, decision on the right')

    await page.click('nav.bottom a[href="#/new"]')
    await page.wait_for_selector('form.form')
    await shot('d5-new')
    await page.click('nav.bottom a[href="#/settings"]')
    await page.wait_for_selector('text=Роли на агентите')
    await shot('d6-settings')
    xs = await page.locator('.settings-view > .card').evaluate_all('els => [...new Set(els.map(e => Math.round(e.getBoundingClientRect().x)))]')
    check(len(xs) == 2, f'desktop settings: cards in two columns ({xs})')
    await page.click('nav.bottom a[href="#/chat"]')
    await page.wait_for_selector('.composer')
    await shot('d7-chat')

    await page.click('button.stop')
    sheet = await box(page, '.sheet')
    await shot('d8-confirm')
    check(abs(sheet['x'] + sheet['width'] / 2 - 720) < 4 and sheet['width'] <= 460, 'desktop: confirm sheet is a centred dialog')
    await page.click('.sheet .btn.ghost')


if __name__ == '__main__':
    sys.exit(asyncio.run(main()))
