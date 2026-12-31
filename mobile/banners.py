"""
Which of the lobby's pictures a phone really shows: mobile/.build/banners.json, read by app.mjs (they go into the app;
the others, made for bigger screens, come from the site if they are ever asked for). The lobby itself chooses the size
that is sharp on the screen (lobby/src/model/banners.ts), so nothing is compressed again.

    node lobby/build.mjs && python3 mobile/banners.py
"""
import asyncio
import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
os.environ['CHECK_SITE'] = str(ROOT / 'lobby/.site')
sys.path.insert(0, str(ROOT / 'app/tools/check'))
from browser import chrome_path, serve  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402

SCREENS = [(360, 740, 3), (393, 852, 3), (412, 915, 2.6), (430, 932, 3)]
# every tile of every tab, whether it was on screen or not
SHOWN = """() => [...document.querySelectorAll('img')].map((i) => i.src)"""


async def pictures(playwright, base, width, height, scale) -> set[str]:
    browser = await playwright.chromium.launch(executable_path=chrome_path())
    context = await browser.new_context(viewport={'width': width, 'height': height}, device_scale_factor=scale, is_mobile=True, has_touch=True)
    page = await context.new_page()
    seen = set()
    page.on('request', lambda request: seen.add(request.url))
    # only the lobby's own files: our server and the ads are not needed here
    await page.route(lambda url: not url.startswith(base), lambda route: route.abort())
    await page.goto(base, wait_until='domcontentloaded')
    await page.wait_for_function("document.documentElement.classList.contains('ready')", timeout=60000)
    for tab in await page.evaluate("[...document.querySelectorAll('.tab')].map((t) => t.dataset.tab)"):
        await page.evaluate("(id) => document.querySelector(`.tab[data-tab=\"${id}\"]`).click()", tab)
        await page.wait_for_timeout(700)
        seen |= set(await page.evaluate(SHOWN))
        if tab == 'all':
            for _ in range(60):
                end = await page.evaluate('(() => { scrollBy(0, innerHeight * 0.9); return scrollY + innerHeight >= document.documentElement.scrollHeight - 5; })()')
                await page.wait_for_timeout(100)
                if end:
                    break
    await browser.close()
    return {url.split('/banners/')[1].split('?')[0] for url in seen if '/banners/' in url}


async def main() -> None:
    base = serve()
    async with async_playwright() as playwright:
        found = await asyncio.gather(*(pictures(playwright, base, *screen) for screen in SCREENS))
    names = sorted(set().union(*found))
    out = ROOT / 'mobile/.build/banners.json'
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(names, indent=1), 'utf8')
    size = sum((ROOT / 'lobby/banners' / name).stat().st_size for name in names)
    print(f'{len(names)} pictures of the lobby for phones, {size / 1e6:.1f} MB')


asyncio.run(main())
