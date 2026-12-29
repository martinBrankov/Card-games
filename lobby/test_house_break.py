"""Our own full-screen ad in the games (app/src/core/ads/HouseBreak.ts). Run after building app/dist and its lobby, like test_access.py.

    python3 lobby/test_house_break.py [phone|wide|flat]...
"""
import asyncio
import functools
import http.server
from pathlib import Path
import re
import sys
import threading

from playwright.async_api import async_playwright, expect
from shot import Quiet, SHOTS, open_phone

SITE = Path(__file__).resolve().parents[1] / 'app' / 'dist'


expect.set_options(timeout=15000)


class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128  # a game asks for many files at once; the usual 5 refuses some


async def check(base):
    async with async_playwright() as pw:
        for name, size in (('phone', None), ('wide', {'width': 1280, 'height': 800}), ('flat', {'width': 740, 'height': 360})):
            if len(sys.argv) > 1 and name not in sys.argv[1:]:
                continue
            browser, page, errors = await open_phone(pw, scale=1)
            google = []
            page.on('request', lambda r: 'google' in r.url and google.append(r.url))
            if size:
                await page.set_viewport_size(size)
            page.set_default_timeout(60000)
            ad = page.locator('dialog.house-break')
            await page.goto(base + 'play.html?game=sudoku&ads=house', wait_until='commit')
            await expect(ad).to_be_visible(timeout=60000)
            await expect(ad.locator('a')).to_have_attribute('href', re.compile(r'^https://www\.brami\.shop/produkti/[a-z-]+$'))
            await expect(ad.locator('a')).to_have_attribute('rel', 'sponsored noopener noreferrer')
            await page.wait_for_function("document.querySelector('.house-break-photo')?.naturalWidth > 0")
            await page.wait_for_timeout(500)
            await page.screenshot(path=str(SHOTS / f'house-break-{name}.png'))
            await expect(ad.locator('button')).to_be_in_viewport(ratio=1)
            await expect(ad.locator('.house-break-badge')).to_be_in_viewport(ratio=1)
            await ad.locator('button').click()
            await expect(ad).to_have_count(0)
            await page.wait_for_function("!document.body.classList.contains('game-loading') && !!window.game")
            if name == 'phone':
                # the next game within two minutes, and the children's games: none
                for game in ('belot', 'maze'):
                    await page.wait_for_load_state('networkidle')  # leaving earlier cancels its files, with errors in the console
                    await page.goto(base + f'play.html?game={game}&ads=house', wait_until='commit')
                    await page.wait_for_function("!document.body.classList.contains('game-loading') && !!window.game")
                    await expect(ad).to_have_count(0)
                    await page.evaluate("sessionStorage.removeItem('gamuko.adAt')")
            assert not google and not errors, (google, set(errors))
            await browser.close()
            print('  ✓', name, flush=True)
    print('✓ our full-screen ad: before a game, closed by its button, not twice in two minutes, none for children')


if __name__ == '__main__':
    SHOTS.mkdir(exist_ok=True)
    server = Server(('127.0.0.1', 0), functools.partial(Quiet, directory=str(SITE)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        asyncio.run(check(f'http://127.0.0.1:{server.server_port}/'))
    finally:
        server.shutdown()
