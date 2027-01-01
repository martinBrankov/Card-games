"""
The pages of the app (after `node mobile/app.mjs web`) in Chrome at phone size, at the app's address https://gamuko.com,
with every request outside the app cut off and with the answers of the native part (AppFiles.java) played here:

- the lobby shows the games, marks the ones that are not on the phone, and downloads them all with one button;
- every game starts without internet with exactly its own files on the phone; a file that is missing from its list in
  app/files.json is an error. The choices against people are switched off and say why, and there are no ads without internet;
- a game that is not on the phone asks for internet, downloads itself with it, and then starts without it.

    python3 mobile/test/web.py              the lobby, the games inside the app and the download
    python3 mobile/test/web.py chess lobby  only these
    python3 mobile/test/web.py all 1/3      also every other game; one part of three (they can run at the same time)

Pictures: mobile/.build/shots/web-*.png – look at them.
"""
import asyncio
import json
import mimetypes
import re
import sys
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

MOBILE = Path(__file__).resolve().parent.parent
ROOT = MOBILE.parent
WWW = MOBILE / '.build/app/www'
BASE = 'https://gamuko.com/'
sys.path.insert(0, str(ROOT / 'app/tools/check'))
from browser import PHONE, chrome_path, open_phone  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402

BUILT_IN = json.loads((MOBILE / 'app.json').read_text('utf8'))['builtIn']
LOBBY = json.loads((ROOT / 'lobby/data/lobby.json').read_text('utf8'))
GAMES = json.loads((WWW / 'games.json').read_text('utf8'))
ONLINE = {g['id'] for g in GAMES if g.get('online')}
FILES = json.loads((WWW / 'app/files.json').read_text('utf8'))
SIZE = {path: size for path, _, size in FILES['files']}
NEEDS = {game: [FILES['files'][i][0] for i in own] for game, own in FILES['games'].items()}
SHOTS = MOBILE / '.build/shots'
STARTED = "!document.body.classList.contains('game-loading')"
READY = "document.documentElement.classList.contains('ready')"
#: a big one (it asks first) for the whole way: no internet → download → again without internet
DOWNLOADED = 'dragon-rider'
#: still to download when the lobby's button is pressed
LEFT = ['358', 'samurai', 'jigsaw']
AT_ONCE = 3


def hiding(game: str) -> dict:
    """The lobby as the backoffice saves it after `game` is hidden."""
    return {**LOBBY, 'categories': [
        {**kind, 'games': [{**g, 'hidden': True} if g['id'] == game else g for g in kind['games']]} for kind in LOBBY['categories']]}


class Phone:
    """The app's native part: what is inside, what is downloaded, and whether there is internet."""

    def __init__(self, page, downloaded=()):
        self.page, self.here, self.internet = page, set(downloaded), False
        self.outside, self.bad = [], []

    def missing(self, game: str) -> list[str]:
        return [path for path in NEEDS.get(game, []) if path not in self.here]

    async def switch(self, on: bool) -> None:
        self.internet = on
        await self.page.evaluate("(on) => { sessionStorage.internet = on ? '1' : ''; dispatchEvent(new Event(on ? 'online' : 'offline')); }", on)

    async def route(self, r) -> None:
        url = r.request.url
        if not url.startswith('http'):
            return await r.continue_()
        if not url.startswith(BASE):
            if self.internet and url.endswith('/v1/guest'):
                return await r.fulfill(json={'available': True}, headers={'access-control-allow-origin': '*', 'access-control-allow-headers': '*'})
            if self.internet and url.endswith('/site/lobby.json'):
                return await r.fulfill(json=hiding(BUILT_IN[0]), headers={'access-control-allow-origin': '*'})
            self.outside.append(url)
            return await r.abort()
        path = urlsplit(url).path[1:]
        if path == 'app/state':
            return await r.fulfill(json={
                'games': {game: sum(SIZE[p] for p in self.missing(game)) for game in NEEDS},
                'all': sum(SIZE[p] for p in {p for game in NEEDS for p in self.missing(game)})})
        if path == 'app/need':
            missing = self.missing(parse_qs(urlsplit(url).query)['game'][0])
            return await r.fulfill(json={'missing': [[p, SIZE[p]] for p in missing], 'bytes': sum(SIZE[p] for p in missing), 'room': True})
        file = WWW / (path + 'index.html' if not path or path.endswith('/') else path)
        if not file.is_file() and path in SIZE:
            if path not in self.here and not self.internet:
                self.bad.append(f'not in the list of the game: {path}')
                return await r.abort()
            self.here.add(path)
            file = ROOT / ('app/public' if path.startswith('asset-packs/') else '') / path
        if not file.is_file():
            self.bad.append(f'404 {path}')
            return await r.fulfill(status=404)
        await r.fulfill(body=file.read_bytes(), content_type=mimetypes.guess_type(file.name)[0] or 'application/octet-stream')


async def lobby_phone(playwright):
    """Without `open_phone`'s software WebGL, which also draws the page: too slow for a lobby of 142 pictures."""
    browser = await playwright.chromium.launch(executable_path=chrome_path())
    page = await (await browser.new_context(viewport=PHONE, device_scale_factor=2, is_mobile=True, has_touch=True)).new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(f'pageerror: {e}'))
    return browser, page, errors


async def lobby(page, phone) -> None:
    await page.goto(BASE, wait_until='domcontentloaded')
    await page.wait_for_function(READY, timeout=60000)
    await page.wait_for_timeout(2500)
    shown = set(await page.evaluate("[...document.querySelectorAll('.tile')].map(t => t.dataset.game)"))
    hidden = {g['id'] for kind in LOBBY['categories'] for g in kind['games'] if g.get('hidden')}
    if shown != {g['id'] for g in GAMES} - hidden:
        phone.bad.append(f'not in the lobby: {sorted({g["id"] for g in GAMES} - hidden - shown)}, too many: {sorted(shown & hidden)}')
    marked = set(await page.evaluate("[...document.querySelectorAll('.tile:has(.tile-download)')].map(t => t.dataset.game)"))
    if marked != shown & NEEDS.keys() or marked & set(BUILT_IN):
        phone.bad.append(f'marked as not downloaded: {sorted(marked ^ (shown & NEEDS.keys()))}')
    await page.screenshot(path=str(SHOTS / 'web-lobby-first.png'))
    for on in (True, False):  # hidden in the backoffice; the app remembers it without internet
        await phone.switch(on)
        await page.goto(BASE + 'lobby/', wait_until='domcontentloaded')
        await page.wait_for_function(READY, timeout=60000)
        if await page.locator(f'.tile[data-game="{BUILT_IN[0]}"]').count():
            phone.bad.append(f'{BUILT_IN[0]} is hidden in the backoffice, but shown (internet: {on})')
    await phone.switch(True)
    # all but three are on the phone by now: 140 MB more would only measure this program
    phone.here = {p for game in NEEDS if game not in LEFT for p in NEEDS[game]}
    await page.reload(wait_until='domcontentloaded')
    await page.wait_for_function(READY, timeout=60000)
    button = page.locator('.download-all').first
    await button.scroll_into_view_if_needed()
    await page.screenshot(path=str(SHOTS / 'web-lobby-all.png'))
    await button.click()
    await page.wait_for_function("document.querySelector('.download-all').hidden && !document.querySelector('.tile-download')", timeout=90000)


async def started(page, phone) -> None:
    await page.wait_for_function(STARTED, timeout=60000)
    await page.wait_for_timeout(2500)
    if await page.locator('.play-error').count():
        phone.bad.append(await page.locator('.play-error').inner_text())


async def play(page, phone, name: str) -> None:
    await page.goto(f'{BASE}play.html?game={name}', wait_until='domcontentloaded')
    if name == 'tabla':
        await page.get_by_role('button', name='Табла', exact=True).click()
    if name in ONLINE:
        people = page.get_by_role('button', name='Намери играч')
        await page.get_by_text('За мултиплейър е нужен достъп до интернет.').wait_for(timeout=30000)
        if not await people.is_disabled():
            phone.bad.append('„Намери играч“ is on without internet')
        await page.screenshot(path=str(SHOTS / f'web-{name}-offline.png'))
        await phone.switch(True)
        await page.wait_for_function("!document.querySelector('dialog button.gold').disabled", timeout=10000)
        await phone.switch(False)
        await page.get_by_role('button', name='Игра с бот').click()
    await started(page, phone)


async def first_time(page, phone, name: str) -> None:
    await page.goto(f'{BASE}play.html?game={name}', wait_until='domcontentloaded')
    await page.get_by_text('За първото пускане на играта е нужен достъп до интернет').wait_for(timeout=30000)
    await page.screenshot(path=str(SHOTS / 'web-download-offline.png'))
    await phone.switch(True)
    await page.get_by_text('Играта ще свали').wait_for(timeout=10000)
    await page.screenshot(path=str(SHOTS / 'web-download-ask.png'))
    await page.get_by_role('button', name='Свали', exact=True).click()
    await started(page, phone)
    await phone.switch(False)
    await page.reload(wait_until='domcontentloaded')
    await started(page, phone)


async def check(playwright, name: str, slots) -> list[str]:
    async with slots:
        browser, page, errors = await (lobby_phone if name == 'lobby' else open_phone)(playwright)
        phone = Phone(page, () if name in ('lobby', 'download') else NEEDS.get(name, ()))
        try:
            # A player's browser, not a program's: the ads would show here.
            await page.add_init_script("Object.defineProperty(navigator, 'webdriver', { get: () => false })")
            await page.add_init_script("Object.defineProperty(navigator, 'onLine', { get: () => !!sessionStorage.internet })")
            # a full-screen ad was just now: none comes before a game
            await page.add_init_script("sessionStorage.setItem('gamuko.adAt', String(Date.now()))")
            await page.route('**/*', phone.route)
            if name == 'lobby':
                await lobby(page, phone)
            elif name == 'download':
                await first_time(page, phone, DOWNLOADED)
            else:
                await play(page, phone, name)
            ads = await page.evaluate("document.querySelectorAll('.ad, .house-anchor, .house-break, .side-ad, ins.adsbygoogle').length")
            # the site's ads, but only with internet (nothing of them leaves this computer)
            if not await page.evaluate('!!sessionStorage.internet'):
                if ads:
                    phone.bad.append(f'{ads} ads')
                phone.bad += [url for url in phone.outside if 'google' in url]
            phone.bad += [e for e in errors if not re.search('ERR_FAILED|CORS|audio device', e)]
        except Exception as error:  # noqa: BLE001 – the other pages are still checked
            phone.bad.append(f'{type(error).__name__}: {error}')
        try:
            await page.screenshot(path=str(SHOTS / f'web-{name}.png'))
        except Exception:  # noqa: BLE001 – the checks are done; a busy computer may be too slow for a picture of a 3D game
            print(f'  {name}: no picture in time', flush=True)
        await browser.close()
        print('✗' if phone.bad else '·', name, flush=True)
        return [f'{name}: {line}' for line in dict.fromkeys(phone.bad)]


async def main() -> int:
    SHOTS.mkdir(parents=True, exist_ok=True)
    names = ['lobby', 'download', *BUILT_IN]
    if 'all' in sys.argv:
        hidden = {g['id'] for kind in LOBBY['categories'] for g in kind['games'] if g.get('hidden')}
        names += [g['id'] for g in GAMES if g['id'] not in BUILT_IN and g['id'] not in hidden]
    part = next((arg for arg in sys.argv[1:] if '/' in arg), '1/1').split('/')
    names = [arg for arg in sys.argv[1:] if arg in names] or names
    names = names[int(part[0]) - 1::int(part[1])]
    slots = asyncio.Semaphore(AT_ONCE)
    async with async_playwright() as playwright:
        results = await asyncio.gather(*(check(playwright, name, slots) for name in names))
    bad = [line for result in results for line in result]
    print('\n'.join(f'✗ {line}' for line in bad) or f'✓ the app: {len(names)} checks without internet')
    return 1 if bad else 0


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    sys.exit(asyncio.run(main()))
