"""Feature flag `ads` on the real play page, from the published flags.json and a local lobby profile.

Run after building app/dist and its lobby (local profile mode), like test_access.py:
    npm run build --prefix app && LOBBY_AUTH=local node lobby/build.mjs app/dist/lobby && python3 lobby/test_flags.py
flags.json is served from this script (each case its own), Google's script by a stand-in: nothing leaves the machine.
"""
import asyncio
import functools
import http.server
import json
from pathlib import Path
import threading

from playwright.async_api import async_playwright, expect
from shot import Quiet, open_phone

ROOT = Path(__file__).resolve().parents[1] / 'app/dist'
PLAYER = 'Играч_01'
# The Ad Placement API answers every break with „no ad ready“ at once, so a game never waits for it.
FAKE_GOOGLE = """(function () {
    function answer(o) { if (o && o.adBreakDone) setTimeout(function () { o.adBreakDone({ breakStatus: 'notReady' }); }, 0); }
    (window.adsbygoogle || []).forEach(answer);
    window.adsbygoogle = { push: answer };
})();"""
served = {'flags': None}


class Site(Quiet):
    """app/dist, but flags.json is the current case (None = a server error)."""

    def do_GET(self):
        if self.path.split('?')[0] != '/flags.json':
            return super().do_GET()
        body = served['flags']
        if body is None:
            self.send_error(500)
            return
        data = json.dumps(body).encode()
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)


class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128  # a game page asks for many files at once; the default 5 refuses some on Windows

    def handle_error(self, request, client_address):
        pass  # a navigation drops the downloads of the page before it


def flags(all_on, group=None, categories=None, games=None):
    """Ads `all_on` for everyone; `group` = the value for a group that holds PLAYER (other letter case); per category / game."""
    rule = {'all': all_on, 'groups': {} if group is None else {'mine': group}, 'categories': categories or {}, 'games': games or {}}
    groups = {} if group is None else {'mine': {'name': 'Моята', 'members': ['someone', PLAYER.upper()]}}
    return {'flags': {'ads': rule}, 'groups': groups}


async def check(base):
    play = base + 'play.html?game=belot&ads=test&v=test'
    kids = base + 'play.html?game=balloons&ads=test&v=test'
    roulette = base + 'play.html?game=roulette&ads=test&v=test'
    async with async_playwright() as pw:
        browser, page, errors = await open_phone(pw, scale=1)
        try:
            page.set_default_timeout(20000)
            google, files = [], []
            page.on('request', lambda r: google.append(r.url) if 'googlesyndication' in r.url else
                    files.append(r.url) if '/flags.json' in r.url else None)
            await page.route('https://pagead2.googlesyndication.com/**',
                             lambda route: route.fulfill(content_type='text/javascript', body=FAKE_GOOGLE))

            # A guest gets the ads too; then sign up a local profile in the lobby.
            served['flags'] = flags(True)
            await page.goto(play)
            await page.wait_for_function('!!window.game')
            assert google, 'ads on for everyone: also for a guest'
            google.clear()
            await page.goto(base + 'lobby/')
            dialog = page.locator('.account-dialog')
            await page.locator('.account-bar').get_by_text('Регистрация').click()
            await dialog.locator('[name=username]').fill(PLAYER)
            for field in ('password', 'confirm'):
                await dialog.locator('[name=' + field + ']').fill('only used for testing')
            await dialog.locator('[type=submit]').click()
            await expect(page.locator('.account-name')).to_have_text(PLAYER)
            await page.goto(play)
            await page.wait_for_function('!!window.game')
            assert google, 'ads on for everyone: Google is asked'
            assert files, 'the page read flags.json'

            no_kids = flags(True, True, {'kids': False, 'casino': False}, {'roulette': True})
            cases = [
                ('off for a group of the player', flags(True, False), play, False),
                ('off for everyone', flags(False), play, False),
                ('off for everyone, on for a group of the player', flags(False, True), play, True),
                ('kids category off, also for a group that has it on', no_kids, kids, False),
                ('casino off, roulette on by itself', no_kids, roulette, True),
                ('a game outside the switched-off categories', no_kids, play, True),
                ('flags.json cannot be read: the copy in the page (on in belot)', None, play, True),
                ('flags.json cannot be read: the copy in the page (off in kids games)', None, kids, False),
            ]
            for name, body, url, expected in cases:
                served['flags'] = body
                google.clear()
                files.clear()
                await page.goto(url)
                await page.wait_for_function('!!window.game')
                assert files, name + ': flags.json was not requested'
                assert bool(google) == expected, f'{name}: Google asked = {bool(google)}, expected {expected}'
                print(f'  ✓ {name}: ads {"on" if expected else "off"}')
            errors = [e for e in errors if 'flags.json' not in e and 'status of 500' not in e]
            assert not errors, errors
            print('✓ feature flag ads on play.html: everyone, groups (any letter case), categories, single games, fallback to the built-in copy')
        finally:
            await browser.close()


if __name__ == '__main__':
    if not (ROOT / 'lobby/version.json').is_file() or not (ROOT / 'flags.json').is_file():
        raise SystemExit('Run npm run build --prefix app and LOBBY_AUTH=local node lobby/build.mjs app/dist/lobby first')
    server = Server(('127.0.0.1', 0), functools.partial(Site, directory=str(ROOT)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    asyncio.run(check(f'http://127.0.0.1:{server.server_address[1]}/'))
