"""
The pages of the app (after `node mobile/app.mjs web`) in Chrome at phone size, with every request outside the app cut
off: the lobby shows exactly the games of app.json, each game starts, no file is missing and there are no ads.

    python3 mobile/test/web.py        pictures: mobile/.build/shots/web-*.png – look at them
"""
import asyncio
import json
import os
import sys
from pathlib import Path

MOBILE = Path(__file__).resolve().parent.parent
os.environ['CHECK_SITE'] = str(MOBILE / '.build/app/www')
sys.path.insert(0, str(MOBILE.parent / 'app/tools/check'))
from browser import open_phone, serve  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402

GAMES = json.loads((MOBILE / 'app.json').read_text('utf8'))['games']
SHOTS = MOBILE / '.build/shots'
STARTED = "!document.body.classList.contains('game-loading')"


async def check(playwright, base: str, name: str) -> list[str]:
    browser, page, errors = await open_phone(playwright)
    bad = []
    try:
        # A player's browser, not a program's: the ads would show here.
        await page.add_init_script("Object.defineProperty(navigator, 'webdriver', { get: () => false })")
        outside = []

        async def route(r):
            if r.request.url.startswith(base) or not r.request.url.startswith('http'):
                return await r.continue_()
            outside.append(r.request.url)
            await r.abort()

        await page.route('**/*', route)
        page.on('response', lambda r: bad.append(f'{r.status} {r.url}') if r.status >= 400 else None)
        await page.goto(base)
        await page.wait_for_function("document.documentElement.classList.contains('ready')", timeout=30000)
        if name == 'lobby':
            await page.wait_for_timeout(2500)
            shown = await page.evaluate("[...new Set([...document.querySelectorAll('.tile')].map(t => t.dataset.game))].sort()")
            if shown != sorted(GAMES):
                bad.append(f'the lobby shows {shown}')
        else:
            await page.evaluate(f"document.querySelector('.tile[data-game=\"{name}\"]').click()")
            await page.wait_for_url('**/play.html?*', timeout=15000)
            await page.wait_for_function(STARTED, timeout=60000)
            await page.wait_for_timeout(2500)
            if await page.locator('.play-error').count():
                bad.append(await page.locator('.play-error').inner_text())
        ads = await page.evaluate("document.querySelectorAll('.ad, .house-anchor, .house-break, .side-ad, ins.adsbygoogle').length")
        if ads:
            bad.append(f'{ads} ads')
        google = [url for url in outside if 'google' in url]
        bad += google + [e for e in errors if 'ERR_FAILED' not in e]
        print(f'{name}: outside requests cut off: {sorted(set(outside)) or "none"}')
    except Exception as error:  # noqa: BLE001 – the other pages are still checked
        bad.append(f'{type(error).__name__}: {error}')
    await page.screenshot(path=str(SHOTS / f'web-{name}.png'))
    await browser.close()
    return [f'{name}: {line}' for line in bad]


async def main() -> int:
    SHOTS.mkdir(parents=True, exist_ok=True)
    base = serve()
    async with async_playwright() as playwright:
        results = await asyncio.gather(*(check(playwright, base, name) for name in ['lobby', *GAMES]))
    bad = [line for result in results for line in result]
    print('\n'.join(f'✗ {line}' for line in bad) or f'✓ the app: the lobby and {", ".join(GAMES)} start without internet')
    return 1 if bad else 0


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    sys.exit(asyncio.run(main()))
