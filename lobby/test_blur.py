"""
Blur-up: while a banner's picture is on its way the tile and the spotlight show its blurred preview.

    python3 lobby/test_blur.py      (after `node lobby/check.mjs`; pictures lobby/.shots/blur-*.png)

The banner pictures are held back, then answered with their small copies (250 full ones take minutes on a busy machine).
"""
import asyncio
import sys
from urllib.parse import unquote, urlparse

from playwright.async_api import async_playwright
from shot import SHOTS, SITE, open_phone, serve

STATE = """() => {
    const preview = (e) => getComputedStyle(e).backgroundImage.startsWith('url("data:image/webp');
    const tiles = [...document.querySelectorAll('[data-page="all"] .tile')];
    const spot = document.querySelector('[data-page="all"] .spot-slide.is-active') ?? document.querySelector('.spot-slide.is-active');
    return {
        tiles: tiles.length,
        without: tiles.filter((t) => t.querySelector('.tile-art img') && !preview(t.querySelector('.tile-art'))).map((t) => t.dataset.game),
        early: tiles.filter((t) => t.classList.contains('loaded')).length,
        spot: preview(spot.querySelector('.spot-art')), spotOpacity: getComputedStyle(spot.querySelector('.spot-img')).opacity,
    };
}"""


async def main() -> int:
    problems = []

    def check(ok, message):
        print(('  ✓ ' if ok else '  ✗ ') + message)
        if not ok:
            problems.append(message)

    async def look(playwright, base, name, size):
        browser, page, errors = await open_phone(playwright, size=size, scale=1)
        page.set_default_timeout(60000)
        release = asyncio.Event()

        async def hold(route):
            await release.wait()
            file = SITE / unquote(urlparse(route.request.url).path).lstrip('/')
            small = file.parent / 'small' / file.name
            await route.fulfill(path=str(small if small.exists() else file))

        await page.route('**/banners/**', hold)
        await page.goto(base + 'index.html', wait_until='domcontentloaded')
        await page.wait_for_selector('html.ready')
        state = await page.evaluate(STATE)
        check(state['tiles'] > 100 and not state['without'], f"{name}: every banner has its preview {state['without']}")
        check(state['early'] == 0 and state['spot'] and state['spotOpacity'] == '0', f'{name}: the previews show before the pictures, also in the spotlight')
        await page.wait_for_timeout(1500)
        await page.screenshot(path=str(SHOTS / f'blur-{name}-top.png'))
        tile = page.locator('[data-page="all"] .tile[data-game="belot"]')
        await tile.scroll_into_view_if_needed()
        await page.wait_for_timeout(1200)
        await page.screenshot(path=str(SHOTS / f'blur-{name}-before.png'))
        release.set()
        await page.wait_for_function("""() => {
            const tile = document.querySelector('[data-page="all"] .tile[data-game="belot"]');
            return tile.classList.contains('loaded') && getComputedStyle(tile.querySelector('.tile-art img')).opacity === '1';
        }""")
        await page.wait_for_function("getComputedStyle(document.querySelector('.spot-slide.is-active .spot-img')).opacity === '1'")
        await page.wait_for_timeout(900)
        await page.screenshot(path=str(SHOTS / f'blur-{name}-after.png'))
        check(not errors, f'{name}: the pictures clear over the previews, no errors {errors[:3]}')
        await browser.close()

    SHOTS.mkdir(exist_ok=True)
    base = serve()
    async with async_playwright() as playwright:
        await look(playwright, base, 'phone', {'width': 390, 'height': 844})
        await look(playwright, base, 'desktop', {'width': 1280, 'height': 800})
    print('✗ blur-up' if problems else '✓ blur-up')
    return 1 if problems else 0


if __name__ == '__main__':
    sys.exit(asyncio.run(main()))
