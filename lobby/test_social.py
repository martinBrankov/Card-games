"""The windows of friends and private tables against a pretended server: lost connections, closed pages, bot-players."""
import json
import subprocess
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright, expect
from shot import serve  # noqa: F401  (puts the shared browser helpers on the path)
from browser import chrome_path

HERE = Path(__file__).resolve().parent
INVITE = {'id': 'room-1', 'name': 'Ани', 'game': 'chess', 'variant': 'classic'}


def state(**more):
    return {'friends': [], 'requests': [], 'invites': [], 'inGame': False, 'now': 1, 'available': True, **more}


class Site:
    """
    A page and its server; `answers[action]` = the reply, a status (int) or None (no connection); `asked` = what came.
    A real server: Playwright does not see what a page sends while it closes.
    """

    def __init__(self, browser, script):
        self.answers, self.asked = {}, []
        site = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def reply(self, status, body=b'', kind='application/json'):
                self.send_response(status)
                for name, value in (('Access-Control-Allow-Origin', '*'), ('Access-Control-Allow-Headers', 'authorization, content-type'),
                                    ('Content-Type', kind), ('Content-Length', str(len(body)))):
                    self.send_header(name, value)
                self.end_headers()
                self.wfile.write(body)

            def do_OPTIONS(self):
                self.reply(204)

            def do_GET(self):
                self.reply(200, b'<!doctype html><body>', 'text/html')

            def do_POST(self):
                body = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
                site.asked.append(body)
                answer = site.answers.get(body['action'], {})
                if answer is None:
                    self.close_connection = True
                    return
                refused = isinstance(answer, int)
                self.reply(answer if refused else 200, json.dumps({} if refused else answer).encode())

        def start():
            server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
            threading.Thread(target=server.serve_forever, daemon=True).start()
            return f'http://127.0.0.1:{server.server_address[1]}/'

        self.url, api = start(), start()  # two origins, as on the site
        script = script.replace('https://api.gamuko.com/', api)
        self.context = browser.new_context(viewport={'width': 390, 'height': 844})
        self.page = self.context.new_page()
        self.page.clock.install()
        self.page.goto(self.url)
        self.page.add_script_tag(content=script)

    def actions(self):
        return [a['action'] for a in self.asked]

    def button(self, name):
        return self.page.get_by_role('button', name=name, exact=True)

    def wait_for(self, action):
        for _ in range(100):
            if action in self.actions():
                return
            self.page.wait_for_timeout(20)
        raise AssertionError(f'no {action}: {self.actions()}')


def guest(site):
    """An accepted invitation: the guest waits at the table."""
    site.answers.update(sync=state(invites=[INVITE]), ready={'here': 2, 'seats': 3})
    site.page.evaluate("() => { social.watchInvites(false, () => 'Шах'); }")
    site.button('Включи се').click()
    expect(site.page.get_by_text('На масата · 2 / 3')).to_be_visible()


def check_guest(open_site):
    site = open_site()
    guest(site)
    site.answers['ready'] = None
    site.page.clock.run_for(4100)
    expect(site.page.get_by_text('Няма връзка. Опитай пак.')).to_be_visible()
    site.answers['ready'] = {'here': 2, 'seats': 3}
    site.page.clock.run_for(4100)
    expect(site.page.get_by_text('Няма връзка. Опитай пак.')).to_have_count(0)
    site.button('Напусни').click()
    expect(site.page.locator('dialog')).to_have_count(0)
    assert 'leave' in site.actions(), 'the server knows that the guest left'

    site = open_site()
    guest(site)
    site.answers['ready'] = 403
    site.page.clock.run_for(4100)
    expect(site.page.get_by_text('Масата вече е закрита.')).to_be_visible()
    site.button('Затвори').click()
    assert 'leave' not in site.actions(), 'nothing to leave'

    site = open_site()
    guest(site)
    site.page.goto('about:blank')
    site.wait_for('leave')
    print('  ✓ a guest: a lost check passes, a closed table says so, leaving reaches the server')


def check_host(open_site):
    site = open_site()
    site.answers.update(sync=state(), create={'room': 'room-1'}, room={'members': [], 'here': 1})
    site.page.evaluate("() => social.privateTable('chess', 'Шах', 2)")
    expect(site.page.get_by_text('На масата · 1 / 2')).to_be_visible()
    site.page.goto('about:blank')
    site.wait_for('cancel')
    print('  ✓ a host who closes the page cancels the table')


def check_no_answer(open_site):
    site = open_site()
    site.answers['sync'] = 503
    site.page.evaluate("() => { social.beforePlay('chess', 'Шах', 2, true).then(() => { globalThis.started = true; }); }")
    expect(site.page.get_by_text('Онлайн играта не отговаря')).to_be_visible()
    assert not site.page.evaluate('() => globalThis.started'), 'no game out of nowhere'
    site.answers['sync'] = state()
    site.button('Опитай пак').click()
    expect(site.button('Мултиплеър')).to_be_visible()

    site = open_site()
    site.answers['sync'] = state(available=False)
    site.page.evaluate("() => social.beforePlay('chess', 'Шах', 2, true)")  # switched off: the game starts, no question
    expect(site.page.locator('dialog')).to_have_count(0)
    print('  ✓ no answer about the online game: the player is asked; switched off: the game starts')


def check_visitor(open_site):
    site = open_site()
    site.answers.update(check={'available': True}, play=429)
    site.page.evaluate("() => { social.beforePlay('chess', 'Шах', 2, true, () => { globalThis.signIn = true; }); }")
    site.button('Мултиплеър').click()
    expect(site.button('Създай маса')).to_have_count(0)
    site.button('Автоматично търсене').click()
    expect(site.page.get_by_text('Твърде много опити')).to_be_visible()
    check, play = site.asked
    assert (check['action'], play['action'], play['game']) == ('check', 'play', 'chess'), site.asked
    assert check['guest'] == play['guest'] and len(play['guest']) == 64, 'the same guest'
    site.button('Влез, за да играеш с приятели').click()
    site.page.wait_for_function('() => globalThis.signIn')
    print('  ✓ without an account: an opponent is searched as a guest, a table with friends asks for a sign-in')


def check_friend(open_site):
    site = open_site()
    say = lambda payload: site.page.evaluate("p => social.roster({ type: 'chess:view', payload: p })", payload)
    say({'opponentName': 'Гошо_77', 'opponentContact': 'id-7'})
    site.page.evaluate("() => social.inviteOpponent('Гошо_77 (1200)')")
    site.button('Предложи приятелство').click()
    expect(site.page.get_by_text('Поканата за приятелство е изпратена.')).to_be_visible()
    assert site.asked[-1] == {'action': 'request', 'player': 'id-7'}, site.asked
    site.button('Затвори').click()
    say({'opponentName': 'Гост'})
    site.page.evaluate("() => social.inviteOpponent('Гост')")
    expect(site.page.locator('dialog')).to_have_count(0)
    print('  ✓ friendship is asked by the id from the server, never by a name')


def main():
    with TemporaryDirectory() as folder:
        bundle = Path(folder) / 'social.js'
        subprocess.run(['node', str(HERE / 'test_social.mjs'), str(bundle)], check=True)
        script = bundle.read_text(encoding='utf-8')
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=chrome_path())
        for check in (check_guest, check_host, check_no_answer, check_visitor, check_friend):
            check(lambda: Site(browser, script))
        browser.close()
    print('✓ friends and private tables in the browser')


if __name__ == '__main__':
    main()
