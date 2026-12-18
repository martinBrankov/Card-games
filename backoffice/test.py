"""The backoffice as GitHub Pages serves it (no platform). Run after node lobby/check.mjs. All GitHub requests are intercepted."""
import base64
import functools
import http.server
import json
import os
import re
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
    source = (lobby / 'data/lobby.json').read_bytes()
    flags_source = (root / 'shared/flags.json').read_bytes()
    remote = {'lobby/data/lobby.json': b'{}', 'shared/flags.json': flags_source}
    paths = []

    def github(route):
        path = re.search(r'/contents/([^?]+)', route.request.url).group(1)
        if route.request.method == 'GET':
            route.fulfill(json={'sha': 'abc', 'content': base64.b64encode(remote[path]).decode()})
        else:
            paths.append(path)
            writes.append(json.loads(base64.b64decode(route.request.post_data_json['content'])))
            route.fulfill(json={'content': {'sha': 'def'}})

    page.route('https://api.github.com/**', github)
    page.goto(f'http://127.0.0.1:{server.server_port}/backoffice/')
    page.wait_for_selector('#list .item')
    page.screenshot(path=lobby / '.cache/office.png')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    game = page.locator('#list .item').first
    game.locator('.info').click()
    page.locator('dialog input[type=text], dialog input:not([type])').fill('Тест')
    page.locator('dialog .primary').click()
    game.locator('.switch').click()
    page.reload()
    assert 'Тест' in game.inner_text()
    menu(page, 'nav [data-site=categories]')
    page.locator('#list .switch').first.wait_for()
    page.screenshot(path=lobby / '.cache/categories.png')
    for switch in page.locator('.switch.on').all()[::-1]:
        switch.click()
    page.click('#preview')
    frame = page.frame_locator('iframe')
    frame.get_by_text('В момента няма налични игри.').wait_for()
    page.click('dialog button')
    page.click('#undo')
    for conflict in [True, False]:
        page.click('#publish')
        page.locator('dialog input').fill('test')
        page.locator('dialog .primary').click()
        page.get_by_text('Има друга версия' if conflict else 'Записано в GitHub').wait_for()
        if conflict:
            assert not writes
            remote['lobby/data/lobby.json'] = source
    assert len(writes) == 1
    assert any(g.get('badge') == 'Тест' for c in writes[0]['categories'] for g in c['games'])

    # Operator sections need the platform: here they say where to open them.
    menu(page, 'nav [data-go=wallet]')
    page.get_by_text('Само в платформата').wait_for()
    page.screenshot(path=lobby / '.cache/operators.png')
    page.get_by_text('Към лобито', exact=True).click()
    page.locator('#list .item').first.wait_for()

    # Feature flags: a group of players, the ads flag off for it, published as shared/flags.json only.
    menu(page, 'nav [data-site=flags]')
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
    menu(page, 'nav [data-site=lobby]')
    page.locator('#query').fill('рулетка')
    roulette = page.locator('#list [data-game=roulette]')
    assert 'Google реклами: спрян' in roulette.inner_text(), roulette.inner_text()
    roulette.locator('.info').click()
    page.locator('dialog select[name=ads]').select_option('on')
    page.locator('dialog .primary').click()
    assert 'Google реклами: включен' in roulette.inner_text(), roulette.inner_text()
    menu(page, 'nav [data-site=flags]')
    expected = 'Спрян за: категория Казино, категория Деца, Шах, група Без реклами · Включен за: Рулетка'
    page.reload()
    assert expected in page.locator('[data-flag=ads]').inner_text(), 'the draft survives a reload, on the same section'
    assert 'Има нова версия' not in page.locator('#status').inner_text(), page.locator('#status').inner_text()
    page.screenshot(path=lobby / '.cache/flags.png')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    remote['shared/flags.json'] = b'{"flags":{},"groups":{}}'
    for conflict in [True, False]:
        page.click('#publish')
        page.get_by_text('Google реклами · За всички: включен · ' + expected + '.').wait_for()
        page.locator('dialog input').fill('test')
        page.locator('dialog .primary').click()
        page.get_by_text('Има друга версия' if conflict else 'Записано в GitHub').wait_for()
        if conflict:
            assert len(writes) == 1
            remote['shared/flags.json'] = flags_source
    assert paths == ['lobby/data/lobby.json', 'shared/flags.json'], paths
    assert writes[1] == {
        'flags': {'ads': {'all': True, 'groups': {'bez-reklami': False}, 'categories': {'kids': False, 'casino': False},
                          'games': {'chess': False, 'roulette': True}}},
        'groups': {'bez-reklami': {'name': 'Без реклами', 'members': ['Martin', 'иван_2']}},
    }, writes[1]
    group.locator('.info').click()
    page.once('dialog', lambda d: d.accept())
    page.get_by_text('Изтрий', exact=True).click()
    assert page.locator('[data-group]').count() == 0
    assert 'група Без реклами' not in page.locator('[data-flag=ads]').inner_text()
    assert not errors, errors
    browser.close()
    print('Backoffice smoke passed')
