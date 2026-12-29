"""
The backs of the banners: description, rules and history of the games.

    python3 lobby/test_info.py      (after `node lobby/check.mjs`; pictures lobby/.shots/info-*.png)

The texts are in index.html without scripts, stay in the page while a banner shows its face, and „i“ turns the banner
over (also on the tab of its kind); ✕, Esc and a tap beside it turn it back.
"""
import asyncio
import sys

from playwright.async_api import async_playwright
from shot import SHOTS, SITE, open_phone, serve


async def main() -> int:
    raw = (SITE / 'index.html').read_text('utf8')
    problems = []

    def check(ok, message):
        print(('  ✓ ' if ok else '  ✗ ') + message)
        if not ok:
            problems.append(message)

    check(raw.count('data-about="') > 100 and raw.count('<h4>История</h4>') > 100, 'the texts are in the HTML without scripts')
    SHOTS.mkdir(exist_ok=True)
    base = serve()
    async with async_playwright() as playwright:
        for name, size in (('phone', {'width': 390, 'height': 844}), ('desktop', {'width': 1280, 'height': 800})):
            browser, page, errors = await open_phone(playwright, size=size, scale=1)
            page.set_default_timeout(10000)
            await page.goto(base + 'index.html')
            await page.wait_for_selector('html.ready')
            state = await page.evaluate("""() => {
                const tiles = [...document.querySelectorAll('[data-page="all"] .tile-box')];
                const casino = (box) => box.closest('[data-kind]').dataset.kind === 'casino';
                return { without: tiles.filter((b) => !casino(b) && !b.querySelector('.tile-info + [data-about]')).map((b) => b.querySelector('.tile').dataset.game),
                         left: !!document.getElementById('game-about'), overflow: document.documentElement.scrollWidth - innerWidth };
            }""")
            check(not state['without'] and not state['left'], f"{name}: every banner has its text on its back {state['without']}")
            check(state['overflow'] <= 0, f'{name}: nothing wider than the screen')
            text = '[data-about="belot"]'
            closed = "document.querySelector('[data-page=\"all\"] .tile-box [data-about=\"belot\"]')?.hidden !== false && !document.querySelector('.flip')"
            button = page.locator('[data-page="all"] .tile-box:has([data-game="belot"]) .tile-info')
            check(await page.locator(text).get_attribute('hidden') == 'until-found' and 'Вандербилт' in await page.locator('[data-about="bridge"]').text_content(), f'{name}: the text is in the page behind the face')
            await button.scroll_into_view_if_needed()
            await page.wait_for_timeout(900)
            await page.screenshot(path=str(SHOTS / f'info-{name}-face.png'))
            if name == 'desktop':
                # the mouse on a corner of the banner tilts it: the button turns with it and stays inside
                r = await page.locator('[data-page="all"] .tile[data-game="belot"]').bounding_box()
                await page.mouse.move(r['x'] + 40, r['y'] + r['height'] - 40)
                await page.mouse.move(r['x'] + 12, r['y'] + r['height'] - 12)
                await page.wait_for_selector('.tile-box.tilting')
                await page.wait_for_function("[...document.querySelectorAll('.tilting img')].every((i) => i.complete)")
                await page.wait_for_timeout(500)
                inside = await page.evaluate("""() => {
                    const tile = document.querySelector('[data-page="all"] .tile[data-game="belot"]');
                    const t = tile.getBoundingClientRect(), i = tile.parentElement.querySelector('.tile-info span').getBoundingClientRect();
                    return !!tile.closest('.tilting') && i.left > t.left && i.right < t.right && i.top > t.top && t.right - i.right < 24;
                }""")
                check(inside, 'desktop: „i“ tilts together with its banner')
                await page.screenshot(path=str(SHOTS / 'info-desktop-tilt.png'))
            await button.click()
            await page.wait_for_timeout(180)
            await page.screenshot(path=str(SHOTS / f'info-{name}-turn.png'))
            await page.wait_for_selector('.flip.is-open')
            check(await page.locator(f'.flip {text} h4:has-text("История")').count() == 1, f'{name}: „i“ turns the banner over')
            await page.screenshot(path=str(SHOTS / f'info-{name}-back.png'))
            fits = await page.evaluate("(() => { const t = document.querySelector('.flip .about-body'); t.scrollTop = 1e6; return t.scrollWidth <= t.clientWidth && Math.abs(t.scrollHeight - t.clientHeight - t.scrollTop) < 2; })()")
            check(fits, f'{name}: the whole text can be read')
            apart = await page.evaluate("document.querySelector('.flip-close').getBoundingClientRect().bottom <= document.querySelector('.flip .about-body').getBoundingClientRect().top + 1")
            check(apart, f'{name}: the ✕ is above the text and its scrollbar')
            await page.keyboard.press('Escape')
            await page.wait_for_function(closed)
            await button.click()
            await page.wait_for_selector('.flip.is-open')
            await page.mouse.click(3, 3)
            await page.wait_for_function(closed)
            check(True, f'{name}: Esc and a tap beside the card turn it back')
            await page.click('.tab[data-tab="cards"]')
            # the pages slide: wait until the tab's page rests in the middle
            await page.wait_for_function("(() => { const x = document.querySelector('[data-page=\"cards\"]').getBoundingClientRect().left; const same = window.lastX === x && Math.abs(x) < 20; window.lastX = x; return same; })()", polling=250)
            # not locator.click(): its own scrolling moves the pager to another tab
            await page.eval_on_selector('[data-page="cards"] .tile-box:has([data-game="belot"]) .tile-info', 'b => b.click()')
            await page.wait_for_selector(f'.flip.is-open {text}')
            await page.click('.flip-close')
            await page.wait_for_function(closed)
            check(True, f'{name}: works on the tab of the kind, ✕ closes')
            check(not errors, f'{name}: no errors {errors}')
            await page.click('.tab[data-tab="all"]')
            await page.wait_for_timeout(700)
            await page.locator('#site-intro').scroll_into_view_if_needed()
            await page.wait_for_timeout(1200)
            await page.locator('#site-intro').scroll_into_view_if_needed()
            await page.screenshot(path=str(SHOTS / f'info-{name}-intro.png'))
            await browser.close()
    print('✗ test_info' if problems else '✓ test_info')
    return 1 if problems else 0


if __name__ == '__main__':
    sys.exit(asyncio.run(main()))
