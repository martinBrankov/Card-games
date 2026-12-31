"""
Which of the lobby's pictures a phone really shows: mobile/.build/banners.json, read by app.mjs (they go into the app;
the others, made for bigger screens, come from the site if they are ever asked for). The lobby itself chooses the size
that is sharp on the screen (lobby/src/model/banners.ts), so nothing is compressed again. Both arrangements are looked
at: the one built in and the live one of the backoffice, whose tiles may have other shapes.

    node lobby/build.mjs && python3 mobile/banners.py
"""
import asyncio
import json
import mimetypes
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'app/tools/check'))
from browser import chrome_path  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402

SCREENS = [(360, 740, 2), (393, 852, 3), (430, 932, 3)]
SITE = 'https://gamuko.com/lobby/'
LIVE = 'https://api.gamuko.com/site/lobby.json'
BUILT = ROOT / 'lobby/.site'
# every tile of every tab, whether it was on screen or not
SHOWN = """() => [...document.querySelectorAll('img')].map((i) => i.src)"""


async def pictures(playwright, slots, live, width, height, scale) -> set[str]:
    async with slots:
        return await look(playwright, live, width, height, scale)


async def look(playwright, live, width, height, scale) -> set[str]:
    browser = await playwright.chromium.launch(executable_path=chrome_path())
    context = await browser.new_context(viewport={'width': width, 'height': height}, device_scale_factor=scale, is_mobile=True, has_touch=True)
    page = await context.new_page()
    seen = set()
    page.on('request', lambda request: seen.add(request.url))
    answered = []

    async def route(r):
        url = r.request.url
        if url.startswith(SITE):
            file = BUILT / (url[len(SITE):].split('?')[0].split('#')[0] or 'index.html')
            if file.is_file():
                return await r.fulfill(body=file.read_bytes(), content_type=mimetypes.guess_type(file.name)[0] or 'application/octet-stream')
        elif live and url == LIVE:
            return await r.continue_()
        await r.abort()  # our server and the ads are not needed here

    page.on('response', lambda r: answered.append(r.status) if r.url == LIVE else None)
    await page.route('**/*', route)
    await page.goto(SITE, wait_until='domcontentloaded')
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
    if live and answered != [200]:
        raise SystemExit(f'No live lobby from our server: {answered}')
    return {url.split('/banners/')[1].split('?')[0] for url in seen if '/banners/' in url}


async def main() -> None:
    slots = asyncio.Semaphore(3)
    async with async_playwright() as playwright:
        found = await asyncio.gather(*(pictures(playwright, slots, live, *screen) for live in (False, True) for screen in SCREENS))
    names = sorted(set().union(*found))
    out = ROOT / 'mobile/.build/banners.json'
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(names, indent=1), 'utf8')
    size = sum((ROOT / 'lobby/banners' / name).stat().st_size for name in names)
    print(f'{len(names)} pictures of the lobby for phones, {size / 1e6:.1f} MB')


asyncio.run(main())
