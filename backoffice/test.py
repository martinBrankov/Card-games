"""Run after node lobby/check.mjs. All GitHub requests are intercepted."""
import base64
import functools
import http.server
import json
import os
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright

lobby = Path(__file__).resolve().parents[1] / 'lobby'


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(lobby / '.site')))
threading.Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME'))
    page = browser.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    page.set_default_timeout(5000)
    errors = []
    writes = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    source = (lobby / 'data/lobby.json').read_bytes()
    remote = b'{}'

    def github(route):
        if route.request.method == 'GET':
            route.fulfill(json={'sha': 'abc', 'content': base64.b64encode(remote).decode()})
        else:
            writes.append(json.loads(base64.b64decode(route.request.post_data_json['content'])))
            route.fulfill(json={'content': {'sha': 'def'}})

    page.route('https://api.github.com/**', github)
    page.goto(f'http://127.0.0.1:{server.server_port}/backoffice/')
    page.wait_for_selector('.row')
    page.screenshot(path=lobby / '.cache/office.png')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    game = page.locator('.row').first
    game.locator('.info').click()
    page.locator('dialog input[type=text], dialog input:not([type])').fill('Тест')
    page.locator('dialog .primary').click()
    game.locator('.switch').click()
    page.reload()
    assert 'Тест' in game.inner_text()
    page.get_by_text('Категории', exact=True).click()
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
            remote = source
    assert len(writes) == 1
    assert any(g.get('badge') == 'Тест' for c in writes[0]['categories'] for g in c['games'])
    assert not errors, errors
    browser.close()
    print('Backoffice smoke passed')
