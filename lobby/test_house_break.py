"""Our own ads in the games: full screen (app/src/core/ads/HouseBreak.ts) and beside the game (SideAd.ts). Run after building app/dist and its lobby, like test_access.py.

    python3 lobby/test_house_break.py [phone|wide|flat|google]...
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


# Google's script: no full-screen ad, but one for the unit beside the game (`filled`) or none
FAKE_GOOGLE = """(() => {
    const answer = (call) => {
        if (call.adBreakDone) return call.adBreakDone({ breakStatus: 'notReady' });
        const unit = document.querySelector('ins.adsbygoogle:not([data-ad-status])');
        if (unit && !Object.keys(call).length) unit.dataset.adStatus = 'STATUS';
    };
    (window.adsbygoogle || []).forEach(answer);
    window.adsbygoogle = { push: answer };
})();"""


async def with_google(base):
    """A visitor to whom Google answers; nothing leaves the machine."""
    async with async_playwright() as pw:
        for status in ('filled', 'unfilled'):
            browser, page, errors = await open_phone(pw, scale=1)
            page.set_default_timeout(60000)
            await page.set_viewport_size({'width': 1677, 'height': 892})
            await page.add_init_script("Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }); Math.random = () => 0")
            script = FAKE_GOOGLE.replace('STATUS', status)

            async def answer(route):
                await route.fulfill(content_type='text/javascript', headers={'Access-Control-Allow-Origin': '*'}, body=script)

            await page.route('https://pagead2.googlesyndication.com/**', answer)
            await page.goto(base + 'play.html?game=sudoku', wait_until='commit')
            await page.locator('dialog.house-break button').click(timeout=60000)
            side = page.locator('.side-ad')
            await expect(side.locator('ins' if status == 'filled' else 'a')).to_be_visible(timeout=60000)
            await expect(side.locator('> *')).to_have_count(1)
            if status == 'filled':
                assert await side.locator('ins').evaluate('e => [e.offsetWidth, e.offsetHeight]') == [300, 600]
                await page.wait_for_timeout(900)  # it slides in
                ad_box, game_box = await side.bounding_box(), await page.locator('#play').bounding_box()
                assert ad_box['x'] >= 0 and game_box['x'] - ad_box['x'] - ad_box['width'] >= 150, (ad_box, game_box)  # Google's distance
                await page.set_viewport_size({'width': 1280, 'height': 720})
                await expect(side).to_be_hidden()
            assert not errors, set(errors)
            await browser.close()
            print('  ✓ google', status, flush=True)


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
            # our own ad fills the free column to the left of the game, never over it; none on a narrow window
            side = page.locator('.side-ad')
            if name == 'wide':
                await expect(side.locator('a')).to_have_attribute('rel', 'sponsored noopener noreferrer')
                for width, height in ((1677, 892), (1280, 720), (1366, 640)):
                    await page.set_viewport_size({'width': width, 'height': height})
                    await expect(side.locator('a')).to_be_visible()
                    await page.wait_for_timeout(900)
                    await page.screenshot(path=str(SHOTS / f'side-ad-{width}x{height}.png'))
                    ad_box, game_box = await side.bounding_box(), await page.locator('#play').bounding_box()
                    assert ad_box['x'] >= 0 and ad_box['x'] + ad_box['width'] <= game_box['x'], (width, ad_box, game_box)
                    assert ad_box['y'] >= 0 and ad_box['y'] + ad_box['height'] <= height, (width, ad_box)
                await page.set_viewport_size({'width': 900, 'height': 900})
            await expect(side).to_be_hidden()
            assert not google and not errors, (google, set(errors))
            await browser.close()
            print('  ✓', name, flush=True)
    print('✓ our full-screen ad: before a game, closed by its button, not twice in two minutes, none for children; one beside the game on a computer')


if __name__ == '__main__':
    SHOTS.mkdir(exist_ok=True)
    server = Server(('127.0.0.1', 0), functools.partial(Quiet, directory=str(SITE)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        if len(sys.argv) < 2 or 'google' in sys.argv:
            asyncio.run(with_google(f'http://127.0.0.1:{server.server_port}/'))
        asyncio.run(check(f'http://127.0.0.1:{server.server_port}/'))
    finally:
        server.shutdown()
