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
    for choice in ('Намери играч', 'Създай маса', 'Игра с бот'):  # all in one window, no step in between
        expect(site.button(choice)).to_be_visible()

    site = open_site()
    site.answers['sync'] = state(available=False)
    site.page.evaluate("() => social.beforePlay('chess', 'Шах', 2, true)")  # switched off: the game starts, no question
    expect(site.page.locator('dialog')).to_have_count(0)
    print('  ✓ no answer about the online game: the player is asked; switched off: the game starts')


def check_offline(open_site):
    site = open_site()
    site.answers['sync'] = None
    site.page.evaluate("() => { social.beforePlay('chess', 'Шах', 2, true).then(() => { globalThis.started = true; }); }")
    needs = site.page.get_by_text('нужен достъп до интернет')
    expect(needs).to_be_visible()
    for choice in ('Намери играч', 'Създай маса'):
        expect(site.button(choice)).to_be_disabled()
    expect(site.button('Игра с бот')).to_be_enabled()
    site.answers['sync'] = state()
    site.page.clock.run_for(4100)
    expect(site.button('Намери играч')).to_be_enabled()  # by itself
    expect(needs).to_have_count(0)
    site.page.evaluate("() => { Object.defineProperty(navigator, 'onLine', { get: () => false, configurable: true }); dispatchEvent(new Event('offline')); }")
    expect(site.page.get_by_text('За мултиплейър е нужен достъп до интернет.', exact=True)).to_be_visible()
    expect(site.button('Създай маса')).to_be_disabled()
    site.button('Игра с бот').click()
    site.page.wait_for_function('() => globalThis.started')
    print('  ✓ without internet: the choices against people are off and say why, the bots play; they come back with it')


def check_visitor(open_site):
    site = open_site()
    site.answers.update(check={'available': True}, play=429)
    site.page.evaluate("() => { social.beforePlay('chess', 'Шах', 2, true, () => { globalThis.signIn = true; }); }")
    expect(site.button('Създай маса')).to_have_count(0)
    site.button('Намери играч').click()
    expect(site.page.get_by_text('Твърде много опити')).to_be_visible()
    check, play = site.asked
    assert (check['action'], play['action'], play['game']) == ('check', 'play', 'chess'), site.asked
    assert check['guest'] == play['guest'] and len(play['guest']) == 64, 'the same guest'
    site.button('Влез, за да играеш с приятели').click()
    site.page.wait_for_function('() => globalThis.signIn')
    print('  ✓ without an account: an opponent is searched as a guest, a table with friends asks for a sign-in')


def check_friend(open_site):
    site = open_site()
    site.page.evaluate("social.bindOpponents({ canvas: document.createElement('canvas'), root: { children: [] } })")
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


def check_link(open_site):
    site = open_site()
    code = '12345678-1234-4321-8123-123456789abc'
    site.answers.update(sync=state(), create={'room': 'room-1', 'code': code}, room={'members': [], 'here': 1, 'manual': True, 'bots': 0})
    site.page.evaluate("() => { void social.chooseMode('curling', 'Кърлинг'); }")
    expect(site.button('Към лобито')).to_be_visible()
    site.button('Създай маса').click()
    field = site.page.get_by_label('Линк за покана')
    expect(field).to_have_value(site.url + 'play.html?game=curling#join=' + code)
    expect(site.page.locator('.room-share img')).to_be_visible()
    expect(site.button('Старт')).to_be_disabled()
    site.button('Добави приятел').click()
    expect(site.page.locator('dialog').last.get_by_label('Линк за покана')).to_have_value(field.first.input_value())
    site.button('Назад').last.click()
    site.answers['room'].update(here=2, seats=2, bots=1)
    site.page.clock.run_for(2600)
    expect(site.button('Старт')).to_be_enabled()
    assert 'start' not in site.actions()
    site.answers['room'].update(here=1, seats=4, min=2, bots=0)
    site.page.clock.run_for(2600)
    expect(site.button('Старт')).to_be_disabled()
    expect(site.page.get_by_text('Играе се от 2 до 4 играчи.')).to_be_visible()
    site.answers['room'].update(here=2)
    site.page.clock.run_for(2600)
    expect(site.button('Старт')).to_be_enabled()
    expect(site.button('+ Добави бот')).to_be_enabled()
    expect(site.page.get_by_text('Можеш да започнеш или да изчакаш още играчи.')).to_be_visible()
    site.button('Отмени масата').click()
    site.wait_for('cancel')
    visitor = open_site()
    visitor.answers.update(joinLink={'room': 'room-1', 'variant': 'classic'}, ready={'here': 2, 'seats': 2, 'started': False})
    visitor.page.evaluate("code => social.sharedInvitation('curling','Кърлинг',code,true,true,new URL(location.href),()=>{})", code)
    assert visitor.actions() == ['linkStatus']
    visitor.page.get_by_label('Име за тази маса').fill('Иван 7!')
    visitor.button('Присъедини се като гост').click()
    expect(visitor.page.get_by_text('На масата · 2 / 2 · Чакаме домакина')).to_be_visible()
    visitor.button('Напусни').click()
    visitor.wait_for('leave')
    assert visitor.actions() == ['linkStatus', 'joinLink', 'ready', 'leave']
    assert len({call['guest'] for call in visitor.asked}) == 1
    expired = open_site()
    expired.answers.update(linkStatus=410)
    expired.page.evaluate("code => social.sharedInvitation('curling','Кърлинг',code,true,true,new URL(location.href),()=>{})", code)
    expect(expired.page.get_by_text('Играта приключи.')).to_be_visible()
    expect(expired.page.get_by_label('Име за тази маса')).to_have_count(0)
    print('  ✓ private invitation link, QR code and anonymous seat')


def check_watch(open_site):
    site = open_site()
    link = '99999999-2222-4333-8444-555555555555'
    site.page.evaluate("""() => {
        window.sent = [];
        window.share = new social.TableShare({ send: type => sent.push(type) });
        window.hear = (type, payload) => share.receive({ type, payload });
        history.replaceState(null, '', '?game=chess');
        share.open();
    }""")
    site.page.wait_for_function('sent.length')  # sharing starts at once, without a question
    assert site.page.evaluate('sent') == ['watch:share']
    site.page.evaluate("code => hear('watch:shared', { viewers: 0, code })", link)
    field = site.page.get_by_label('Линк за гледане')
    expect(field).to_have_value(site.url + 'play.html?game=chess#watch=' + link)
    expect(site.page.get_by_text('Зрителите гледат масата на живо.')).to_be_visible()
    site.button('Към играта').click()
    badge = site.page.locator('.watch-live')
    site.page.evaluate("code => hear('watch:shared', { viewers: 2, code })", link)
    expect(badge).to_have_text('● На живо · 2')
    badge.click()
    site.button('Спри споделянето').click()
    assert site.page.evaluate('sent') == ['watch:share', 'watch:stop']
    site.page.evaluate("hear('watch:shared', { viewers: null })")
    expect(badge).to_have_count(0)
    print('  ✓ a player shares the table: the link, how many watch, the end')


def check_exit(open_site):
    site = open_site()
    site.page.evaluate("""() => {
        const back = document.body.appendChild(document.createElement('button'));
        back.id = 'back';
        back.onclick = () => (window.toLobby = true);
        const heard = [], none = { subscribe: () => ({ unsubscribe() {} }) };
        const network = { state$: none, received$: { subscribe: (f) => (heard.push(f), { unsubscribe() {} }) }, messages: () => none, connect: async () => {}, send() {}, destroy() {} };
        social.joinTable({ network: () => network }, 'ws://x', 2);
        heard.forEach((f) => f({ type: 'table:closed', payload: { reason: 'time' } }));
    }""")
    expect(site.page.get_by_text('Времето за хода ти изтече.')).to_be_visible()
    site.button('Изход').click()
    assert site.page.evaluate('window.toLobby') is True
    print('  ✓ „Изход“ after the end leads to the lobby')


def check_match(open_site):
    site = open_site()
    p = site.page
    p.add_style_tag(path=str(HERE.parent / 'app/src/play.css'))
    p.evaluate("""() => {
        window.sent=[]; window.mp=new social.MatchPanel({send:(type,data)=>sent.push([type,data])});
        const who=(name,rating,wins,losses)=>({name,record:{rating,wins,losses,drops:0,leaves:0}});
        mp.receive({type:'match:found',payload:{players:[who('Мартин62',1293,553,734),who('Силвия98',1182,116,168),who('pernik74',1203,200,196)],me:who('Играч',1183,0,1),ms:60000}});
    }""")
    dialog = p.locator('dialog.game-setup')
    # Before that they come one by one: the same dialog, free places, no „Приемам“ yet; bots are a button on it.
    expect(dialog.locator('.match-player')).to_have_count(4)
    p.evaluate("""() => {
        mp.receive({type:'table:start',payload:{}});
        const one=name=>({name,record:{rating:1200,wins:1,losses:2,drops:0,leaves:0}});
        window.wait=(...names)=>mp.receive({type:'match:waiting',payload:{players:names.map(one),me:one('Играч'),of:4}});
        wait();
    }""")
    expect(dialog.locator('.match-player')).to_have_count(4)
    expect(dialog.locator('.match-player.free')).to_have_count(3)
    expect(site.button('Приемам')).to_be_disabled()
    p.evaluate("wait('Мартин62','Силвия98')")
    expect(dialog).to_have_count(1)
    expect(dialog.locator('.match-player.free')).to_have_count(1)
    expect(dialog.locator('.mode-note')).to_have_text('На масата: 3 от 4')
    p.set_viewport_size(dict(width=390, height=844))
    p.wait_for_timeout(900)
    p.screenshot(path=str(HERE / '.shots/match-waiting.png'))
    p.evaluate("mp.receive({type:'table:botOffer',payload:{here:3,seats:4}})")
    site.button('Игра с ботове').click()
    assert p.evaluate('sent.pop()') == ['table:bots', {'yes': True}]
    p.evaluate("""() => {
        const one=(name,rating,wins,losses)=>({name,record:{rating,wins,losses,drops:0,leaves:0}});
        mp.receive({type:'match:found',payload:{players:[one('Мартин62',1293,553,734),one('Силвия98',1182,116,168),one('pernik74',1203,200,196)],me:one('Играч',1183,0,1),ms:60000}});
    }""")
    expect(dialog).to_have_count(1)
    expect(dialog.locator('.match-player.free')).to_have_count(0)
    expect(dialog.locator('.match-player')).to_have_count(4)
    p.keyboard.press('Escape')
    expect(dialog).to_be_visible()
    accept = site.button('Приемам')
    top = accept.bounding_box()['y']
    p.evaluate("mp.receive({type:'match:accepted',payload:{count:1,of:4}})")
    expect(dialog.locator('.mode-note')).to_have_text('Приели: 1 от 4')
    assert abs(accept.bounding_box()['y'] - top) < 1
    for width, height in [(320, 568), (390, 844), (844, 390), (1673, 886)]:
        p.set_viewport_size(dict(width=width, height=height))
        for selector in ('.setup-panel', '.match-roster', '.mode-choice', '.match-clock', '.mode-note'):
            element = dialog.locator(selector).first
            expect(element).to_be_in_viewport(ratio=0.99)
            assert element.evaluate('el => el.scrollWidth <= el.clientWidth')
    accept.click()
    expect(accept).to_be_disabled()
    assert p.evaluate('sent') == [['match:answer', {'yes': True}]]
    p.evaluate("document.body.insertAdjacentHTML('beforeend', '<button id=back onclick=\"window.toLobby=true\"></button>')")
    site.button('Към лобито').click()
    p.wait_for_function('window.toLobby')
    assert p.evaluate('sent.pop()')[0] == 'match:leave'
    p.evaluate("mp.receive({type:'table:start',payload:{}})")
    expect(dialog).to_have_count(0)
    # the time of a move ran out: the others give more or not, the late one waits
    p.set_viewport_size(dict(width=390, height=844))
    late = "own => mp.receive({type:'match:late',payload:{name:'Мартин62',own,ms:15000}})"
    for text, yes in (('Да, давам', True), ('Не', False)):
        p.evaluate(late, False)
        expect(dialog).to_contain_text('Времето на Мартин62 изтече. Даваш ли още 30 секунди?')
        expect(dialog.locator('.match-clock')).to_contain_text('15 сек.')
        p.screenshot(path=str(HERE / '.shots/more-time.png'))
        dialog.get_by_role('button', name=text, exact=True).click()
        assert p.evaluate('sent.pop()') == ['match:more', {'yes': yes}]
        expect(dialog).to_have_count(0)
    p.evaluate(late, True)
    expect(dialog.locator('.mode-choice')).to_have_count(0)
    p.screenshot(path=str(HERE / '.shots/more-time-own.png'))
    p.evaluate("mp.receive({type:'match:more',payload:{name:'Мартин62',own:true,yes:true}})")
    expect(dialog).to_have_count(0)
    expect(p.locator('.table-notes')).to_contain_text('Имаш още 30 секунди.')
    print('  ✓ multiplayer confirmation, statistics and countdown across screen sizes')


def main():
    with TemporaryDirectory() as folder:
        bundle = Path(folder) / 'social.js'
        subprocess.run(['node', str(HERE / 'test_social.mjs'), str(bundle)], check=True)
        script = bundle.read_text(encoding='utf-8')
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=chrome_path())
        for check in (check_guest, check_host, check_link, check_watch, check_no_answer, check_offline, check_visitor, check_friend, check_exit, check_match):
            check(lambda: Site(browser, script))
        browser.close()
    print('✓ friends and private tables in the browser')


if __name__ == '__main__':
    main()
