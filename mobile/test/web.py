"""
The pages of the app (after `node mobile/app.mjs web`) in Chrome at phone size, at the app's address https://gamuko.com,
with every request outside the app cut off: the lobby shows exactly the games of app.json, each game starts, the choices
against people are switched off and say why, no file is missing and there are no ads. Then with a pretended answer of
our server: they switch on by themselves.

    python3 mobile/test/web.py        pictures: mobile/.build/shots/web-*.png – look at them
"""
import asyncio
import json
import mimetypes
import sys
from pathlib import Path

MOBILE = Path(__file__).resolve().parent.parent
WWW = MOBILE / '.build/app/www'
BASE = 'https://gamuko.com/'
sys.path.insert(0, str(MOBILE.parent / 'app/tools/check'))
from browser import open_phone  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402

GAMES = json.loads((MOBILE / 'app.json').read_text('utf8'))['games']
LOBBY = json.loads((MOBILE.parent / 'lobby/data/lobby.json').read_text('utf8'))
ONLINE = {g['id'] for g in json.loads((WWW / 'games.json').read_text('utf8')) if g.get('online')}
SHOTS = MOBILE / '.build/shots'
STARTED = "!document.body.classList.contains('game-loading')"


def hiding(game: str) -> dict:
    """The lobby as the backoffice saves it after `game` is hidden."""
    return {**LOBBY, 'categories': [
        {**kind, 'games': [{**g, 'hidden': True} if g['id'] == game else g for g in kind['games']]} for kind in LOBBY['categories']]}


async def check(playwright, name: str) -> list[str]:
    browser, page, errors = await open_phone(playwright)
    bad = []
    try:
        # A player's browser, not a program's: the ads would show here.
        await page.add_init_script("Object.defineProperty(navigator, 'webdriver', { get: () => false })")
        await page.add_init_script("Object.defineProperty(navigator, 'onLine', { get: () => !!globalThis.internet })")
        outside = []
        internet = False

        async def route(r):
            url = r.request.url
            if url.startswith(BASE):
                path = url[len(BASE):].split('?')[0].split('#')[0]
                file = WWW / (path + 'index.html' if not path or path.endswith('/') else path)
                if not file.is_file():
                    return await r.fulfill(status=404)
                return await r.fulfill(body=file.read_bytes(), content_type=mimetypes.guess_type(file.name)[0] or 'application/octet-stream')
            if not url.startswith('http'):
                return await r.continue_()
            if internet and url.endswith('/v1/guest'):
                return await r.fulfill(json={'available': True}, headers={'access-control-allow-origin': '*', 'access-control-allow-headers': '*'})
            if internet and url.endswith('/site/lobby.json'):
                return await r.fulfill(json=hiding(GAMES[0]), headers={'access-control-allow-origin': '*'})
            outside.append(url)
            await r.abort()

        await page.route('**/*', route)
        page.on('response', lambda r: bad.append(f'{r.status} {r.url}') if r.status >= 400 else None)
        await page.goto(BASE)
        await page.wait_for_function("document.documentElement.classList.contains('ready')", timeout=30000)
        if name == 'lobby':
            await page.wait_for_timeout(2500)
            shown = await page.evaluate("[...new Set([...document.querySelectorAll('.tile')].map(t => t.dataset.game))].sort()")
            if shown != sorted(GAMES):
                bad.append(f'the lobby shows {shown}')
            await page.screenshot(path=str(SHOTS / 'web-lobby-first.png'))
            for internet in (True, False):  # hidden in the backoffice; the app remembers it without internet
                await page.goto(BASE + 'lobby/')
                await page.wait_for_function("document.documentElement.classList.contains('ready')", timeout=30000)
                if await page.locator(f'.tile[data-game="{GAMES[0]}"]').count():
                    bad.append(f'{GAMES[0]} is hidden in the backoffice, but shown (internet: {internet})')
        else:
            await page.evaluate(f"document.querySelector('.tile[data-game=\"{name}\"]').click()")
            await page.wait_for_url('**/play.html?*', timeout=15000)
            if name in ONLINE:
                people = page.get_by_role('button', name='Намери играч')
                await page.get_by_text('За мултиплейър е нужен достъп до интернет.').wait_for(timeout=30000)
                if not await people.is_disabled():
                    bad.append('„Намери играч“ is on without internet')
                await page.screenshot(path=str(SHOTS / f'web-{name}-offline.png'))
                internet = True
                await page.evaluate("() => { globalThis.internet = true; dispatchEvent(new Event('online')); }")
                await page.wait_for_function("!document.querySelector('dialog button.gold').disabled", timeout=10000)
                await page.screenshot(path=str(SHOTS / f'web-{name}-online.png'))
                await page.get_by_role('button', name='Игра с бот').click()
            await page.wait_for_function(STARTED, timeout=60000)
            await page.wait_for_timeout(2500)
            if await page.locator('.play-error').count():
                bad.append(await page.locator('.play-error').inner_text())
        ads = await page.evaluate("document.querySelectorAll('.ad, .house-anchor, .house-break, .side-ad, ins.adsbygoogle').length")
        if ads:
            bad.append(f'{ads} ads')
        google = [url for url in outside if 'google' in url]
        bad += google + [e for e in errors if 'ERR_FAILED' not in e and 'CORS' not in e]
        print(f'{name}: outside requests cut off: {sorted(set(outside)) or "none"}')
    except Exception as error:  # noqa: BLE001 – the other pages are still checked
        bad.append(f'{type(error).__name__}: {error}')
    await page.screenshot(path=str(SHOTS / f'web-{name}.png'))
    await browser.close()
    return [f'{name}: {line}' for line in bad]


async def main() -> int:
    SHOTS.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as playwright:
        results = await asyncio.gather(*(check(playwright, name) for name in ['lobby', *GAMES]))
    bad = [line for result in results for line in result]
    print('\n'.join(f'✗ {line}' for line in bad) or f'✓ the app: the lobby and {", ".join(GAMES)} start without internet')
    return 1 if bad else 0


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    sys.exit(asyncio.run(main()))
