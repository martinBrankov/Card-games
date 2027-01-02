"""The backoffice, run after node lobby/check.mjs.

1. As GitHub Pages serves it (no platform): the sections show the built settings, but saving points to admin.gamuko.com
   and the operator sections say where they work.
2. With the platform (`<meta name="platform" content="/v1/">`, as on admin.gamuko.com): sign-in with the admin key, the
   site's settings loaded from and saved into the database through the API (faked here): the database password once,
   a version conflict, then the saves.
"""
import functools
import http.server
import json
import os
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
lobby = root / 'lobby'


def menu(page, selector):
    """A section of the menu; on a phone the menu opens first."""
    if page.locator('#menu').is_visible() and page.locator('#menu').get_attribute('aria-expanded') != 'true':
        page.locator('#menu').click()
    page.locator(selector).click()


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128

    def handle_error(self, request, client_address):
        pass  # a reload drops the downloads of the page before it


server = Server(('127.0.0.1', 0), functools.partial(Quiet, directory=str(lobby / '.site')))
threading.Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME'))
    page = browser.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    page.set_default_timeout(5000)
    errors = []
    writes = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    url = f'http://127.0.0.1:{server.server_port}/backoffice/'

    # 1. GitHub Pages: no platform, nothing to save to.
    page.goto(url)
    page.wait_for_selector('#list .item')
    page.click('#list .switch')
    page.click('#publish')
    page.get_by_text('Настройките се записват от бекофиса на admin.gamuko.com').wait_for()
    page.locator('dialog .primary').click()
    menu(page, 'nav [data-go=wallet]')
    page.get_by_text('Само в платформата').wait_for()
    page.screenshot(path=lobby / '.cache/operators.png')
    page.get_by_text('Към лобито', exact=True).click()
    page.locator('#list .item').first.wait_for()
    page.click('#reset') if page.locator('#reset').is_enabled() else None
    page.evaluate('sessionStorage.clear()')

    # 2. The platform: the same page with the API's address, the API faked.
    remote = {
        'lobby': {'value': json.loads((lobby / 'data/lobby.json').read_text(encoding='utf-8')), 'version': 1},
        'flags': {'value': json.loads((root / 'shared/flags.json').read_text(encoding='utf-8')), 'version': 1},
    }
    database = {'connected': False, 'waiting': True, 'tries': []}
    calls = []
    networks = {'operatorNames': {'gamuko': 'Gamuko'}, 'version': 1, 'rows': [], 'blocks': [], 'operators': ['gamuko'],
                'games': [{'id': 'belot', 'name': 'Белот', 'category': 'cards', 'label': 'Карти', 'hidden': False, 'online': True}],
                'bots': False, 'sessions': True, 'finance': False, 'preview': False, 'global': True, 'servers': True, 'banned': {'gamuko': []}}

    instance = {'id': '92-a', 'slot': '92', 'version': '5d8d83c9', 'started': 1798800000000, 'people': 12, 'load': 0.2, 'memory': 0.5, 'state': 'active', 'busy': False}
    fleet = {'connected': False, 'domain': 'rt.gamuko.com', 'zone': None, 'locations': None, 'machines': [
        {'id': 'main', 'name': 'Основен сървър', 'main': True, 'type': '', 'price': '', 'capacity': 400, 'stopping': False, 'created': 0,
         'instances': [instance, dict(instance, id='93-b', version='ff41d089', people=3, state='drain')]}]}

    def servers(name, body):
        if name == 'servers/token':
            fleet.update(connected=True, zone={'servers': ['helium.ns.hetzner.de', 'oxygen.ns.hetzner.com'], 'ready': False}, locations=[
                {'id': 'fsn1', 'name': 'Falkenstein, DE', 'types': [{'id': 'cpx11', 'cores': 2, 'memory': 2, 'price': '5.10'}]},
                {'id': 'ash', 'name': 'Ashburn, US', 'types': [{'id': 'cpx11', 'cores': 2, 'memory': 2, 'price': '6.20'}]}])
        if name == 'servers' and body:
            fleet['machines'].append({'id': 'ash-aa', 'name': 'Ashburn, US', 'main': False, 'type': body['type'], 'price': body['price'], 'capacity': 800, 'stopping': False,
                                      'created': 1, 'instances': [dict(instance, id='92-c', people=0)]})
        if name == 'servers/stop':
            fleet['machines'][1]['stopping'] = body['stopping']
        return fleet

    def with_platform(route):
        html = route.fetch().text().replace('<meta name="platform" content="">', '<meta name="platform" content="/v1/">')
        route.fulfill(body=html, content_type='text/html; charset=utf-8')

    def api(route):
        request = route.request
        name = request.url.split('/v1/', 1)[1]
        calls.append((request.method, name, request.headers.get('authorization')))
        body = request.post_data_json if request.post_data else None
        if name == 'me':
            return route.fulfill(json={'global': True, 'operators': ['gamuko']})
        if name == 'admins':
            return route.fulfill(json={'admins': []})
        if name.split('/')[0] == 'servers':
            return route.fulfill(json=servers(name, body))
        if name == 'networks':
            return route.fulfill(json=networks)
        if name == 'site/gamuko' and request.method == 'GET':
            return route.fulfill(json={'connected': database['connected'], 'waiting': database['waiting'], **{k: dict(v, updatedAt=None, updatedBy='seed') for k, v in remote.items()}})
        if name == 'database':
            database['tries'].append(body['password'])
            if body['password'] != 'right password':
                return route.fulfill(status=403, json={'error': 403})
            database['connected'] = True
            return route.fulfill(json={'connected': True})
        if name == 'site/gamuko' and request.method == 'PUT':
            stored = remote[body['name']]
            if not database['connected']:
                return route.fulfill(status=503, json={'error': 503})
            if body['version'] != stored['version']:
                return route.fulfill(status=409, json={'error': 409})
            stored.update(value=body['value'], version=stored['version'] + 1)
            writes.append((body['name'], body['value']))
            return route.fulfill(json={'version': stored['version']})
        route.fulfill(status=404, json={'error': 404})

    page.route(url, with_platform)
    page.route('**/v1/**', api)

    def publish(expect):
        """„Публикувай“ and its dialog; `expect` = the text the page shows after it."""
        page.click('#publish')
        page.locator('dialog .primary').click()
        page.get_by_text(expect).wait_for()

    def sign_in(section):
        """The admin key (the local demo's sign-in; admin.gamuko.com signs in with the Supabase admin), then a site section."""
        page.locator('#key').fill('k' * 64)
        page.locator('#login button').click()
        page.locator('#shell').wait_for()
        menu(page, f'#operator-nav [data-site={section}]')

    page.goto(url)
    sign_in('lobby')
    page.wait_for_selector('#list .item')
    assert ('GET', 'site/gamuko', 'Bearer ' + 'k' * 64) in calls, calls
    page.screenshot(path=lobby / '.cache/office.png')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    hidden = page.evaluate("[...document.querySelectorAll('nav [data-go]')].filter(b => b.hidden).map(b => b.dataset.go)")
    assert hidden == ['wallet', 'history'], hidden  # this server runs no wallet
    game = page.locator('#list .item').first
    game.locator('.info').click()
    page.locator('dialog input[type=text], dialog input:not([type])').fill('Тест')
    page.locator('dialog .primary').click()
    game.locator('.switch').click()
    page.reload()
    sign_in('lobby')
    page.wait_for_selector('#list .item')
    assert 'Тест' in game.inner_text(), 'the draft survives a reload'
    menu(page, '#operator-nav [data-site=categories]')
    page.locator('#list .switch').first.wait_for()
    page.screenshot(path=lobby / '.cache/categories.png')
    for switch in page.locator('.switch.on').all()[::-1]:
        switch.click()
    page.click('#preview')
    frame = page.frame_locator('iframe')
    frame.get_by_text('В момента няма налични игри.').wait_for()
    page.click('dialog button')
    page.click('#undo')
    # A database that is there but does not answer: nobody is asked for its password.
    publish('Базата не отговаря в момента.')
    assert page.locator('dialog[open]').count() == 0 and page.locator('#publish').is_enabled()
    database['waiting'] = False
    # The first save asks for the database's password (a wrong one is refused), then saves.
    page.click('#publish')
    page.locator('dialog .primary').click()
    page.locator('dialog input[type=password]').fill('wrong password')
    page.locator('dialog .primary').click()
    page.get_by_text('Грешна парола на базата.').wait_for()
    page.click('#publish')
    page.locator('dialog .primary').click()
    page.locator('dialog input[type=password]').fill('right password')
    page.screenshot(path=lobby / '.cache/database.png')
    page.locator('dialog .primary').click()
    page.get_by_text('Базата е свързана').wait_for()
    assert database['tries'] == ['wrong password', 'right password'], database
    remote['lobby']['version'] = 7  # somebody saved meanwhile
    publish('Някой е записал по-нова версия')
    assert not writes
    remote['lobby']['version'] = 1
    publish('Записано. Лобито и игрите го виждат до минута.')
    assert [name for name, _ in writes] == ['lobby'], writes
    assert any(g.get('badge') == 'Тест' for c in writes[0][1]['categories'] for g in c['games'])

    # Feature flags: a group of players, the ads flag off for it, published as shared/flags.json only.
    menu(page, '#operator-nav [data-site=flags]')
    flag = page.locator('[data-flag=ads]')
    flag.wait_for()
    page.get_by_text('+ Нова група').click()
    page.locator('dialog input').fill('Без реклами')
    members = page.locator('dialog textarea')
    members.fill('Martin\nbad name!')
    page.locator('dialog .primary').click()
    assert page.locator('dialog[open]').count() == 1, 'an invalid member keeps the dialog open'
    members.fill('Martin\nиван_2\nMARTIN')
    page.locator('dialog .primary').click()
    group = page.locator('[data-group=bez-reklami]')
    assert '2 играчи' in group.inner_text(), group.inner_text()
    assert 'Спрян за: категория Деца' in flag.inner_text(), 'no ads in the children\'s games (shared/flags.json)'
    page.locator('[data-flag=multiplayer] .info').click()
    page.get_by_text('По игри', exact=True).click()
    games = page.locator('dialog [aria-label="Добави игра"]')
    assert games.locator('option[value=runner]').count() == 0
    games.select_option('tabla')
    page.locator('dialog .primary').click()
    flag.locator('.info').click()
    page.get_by_text('По групи играчи').click()
    page.locator('dialog select[name=bez-reklami]').select_option('off')
    page.get_by_text('По игри', exact=True).click()
    page.locator('dialog [aria-label="Добави игра"]').select_option('chess')
    page.locator('dialog select[name=casino]').select_option('off')
    page.screenshot(path=lobby / '.cache/flag-dialog.png')
    page.locator('dialog .primary').click()
    expected = 'Спрян за: категория Казино, категория Деца, Шах, група Без реклами'
    assert expected in flag.inner_text(), flag.inner_text()
    # A single game from its own dialog in „Игри в лобито“: on again in roulette (its category is off).
    menu(page, '#operator-nav [data-site=lobby]')
    page.locator('#query').fill('рулетка')
    roulette = page.locator('#list [data-game=roulette]')
    assert 'Google реклами: спрян' in roulette.inner_text(), roulette.inner_text()
    roulette.locator('.info').click()
    page.locator('dialog select[name=ads]').select_option('on')
    page.locator('dialog .primary').click()
    assert 'Google реклами: включен' in roulette.inner_text(), roulette.inner_text()
    menu(page, '#operator-nav [data-site=flags]')
    expected = 'Спрян за: категория Казино, категория Деца, Шах, група Без реклами · Включен за: Рулетка'
    page.reload()
    sign_in('flags')
    page.locator('[data-flag=ads]').wait_for()
    assert expected in page.locator('[data-flag=ads]').inner_text(), 'the draft survives a reload'
    assert 'Има нова версия' not in page.locator('#status').inner_text(), page.locator('#status').inner_text()
    page.screenshot(path=lobby / '.cache/flags.png')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.click('#publish')
    page.get_by_text('Google реклами · За всички: включен · ' + expected + '.').wait_for()
    page.locator('dialog .primary').click()
    page.get_by_text('Записано. Лобито и игрите го виждат до минута.').wait_for()
    assert [name for name, _ in writes] == ['lobby', 'flags'], writes
    assert writes[1][1] == {
        'flags': {'multiplayer': {'all': True, 'groups': {}, 'categories': {}, 'games': {'tabla': False}},
                  'ads': {'all': True, 'groups': {'bez-reklami': False}, 'categories': {'kids': False, 'casino': False},
                          'games': {'chess': False, 'roulette': True}},
                  'coins': {'all': False, 'groups': {}, 'categories': {}, 'games': {}}},
        'groups': {'bez-reklami': {'name': 'Без реклами', 'members': ['Martin', 'иван_2']}},
    }, writes[1]
    # Skins: for all games, a category and a game; the search shows only games; saved with the flags.
    menu(page, '#operator-nav [data-site=skins]')
    page.locator('[data-skin=all] select').select_option('glass')
    page.locator('[data-category=cards] select').select_option('classic')
    page.locator('#query').fill('белот')
    belot = page.locator('#list [data-game=belot]')
    assert 'Класически' in belot.locator('small').inner_text(), belot.inner_text()
    belot.locator('select').select_option('emerald')
    assert 'Оникс' in belot.locator('small').inner_text()
    assert page.locator('[data-category]').count() == 0
    page.locator('#query').fill('')
    page.locator('[data-skin=all]').wait_for()
    page.screenshot(path=lobby / '.cache/skins.png')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.click('#publish')
    page.get_by_text('Скинове · За всички: Стъкло · Карти: Класически · Белот: Оникс.').wait_for()
    page.locator('dialog .primary').click()
    page.get_by_text('Записано. Лобито и игрите го виждат до минута.').wait_for()
    assert writes[-1][0] == 'flags' and writes[-1][1]['skins'] == {'all': 'glass', 'categories': {'cards': 'classic'}, 'games': {'belot': 'emerald'}}, writes[-1]
    menu(page, '#operator-nav [data-site=flags]')
    group.locator('.info').click()
    page.once('dialog', lambda d: d.accept())
    page.get_by_text('Изтрий', exact=True).click()
    assert page.locator('[data-group]').count() == 0
    assert 'група Без реклами' not in page.locator('[data-flag=ads]').inner_text()
    menu(page, '#global-nav [data-go=operators]')
    page.locator('[data-stop=gamuko]').wait_for()
    page.screenshot(path=lobby / '.cache/operators-list.png', full_page=True)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    # Servers: the instances, Hetzner's token once, the names' servers, then an order at the price that was agreed to.
    menu(page, '#global-nav [data-go=servers]')
    main = page.locator('[data-machine=main]')
    main.wait_for()
    assert 'Версия 5d8d83c9' in main.inner_text() and 'Довършва игрите' in main.inner_text(), main.inner_text()
    assert main.get_by_text('Спри', exact=True).count() == 0
    page.locator('main input[type=password]').fill('T' * 64)
    page.screenshot(path=lobby / '.cache/servers.png', full_page=True)
    page.get_by_text('Свържи', exact=True).click()
    page.get_by_text('helium.ns.hetzner.de').wait_for()
    assert page.get_by_text('Добави сървър').count() == 0
    fleet['zone']['ready'] = True
    page.click('#refresh')
    page.locator('main select').first.select_option('ash')
    asked = []
    page.once('dialog', lambda d: (asked.append(d.message), d.accept()))
    page.get_by_text('Добави сървър').click()
    other = page.locator('[data-machine=ash-aa]')
    other.wait_for()
    assert '6.20 € на месец' in asked[0], asked
    page.screenshot(path=lobby / '.cache/servers-order.png', full_page=True)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.once('dialog', lambda d: d.accept())
    other.get_by_text('Спри', exact=True).click()
    other.get_by_text('Върни в употреба').wait_for()
    assert not errors, errors
    browser.close()
    print('Backoffice smoke passed')
