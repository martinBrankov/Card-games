"""Google's ads in the lobby (view/Ads.ts) in a browser, with a stand-in for Google's script: nothing leaves the machine.

    python3 lobby/test_ads.py [phone|wide|live|kids|settings|blocked|none]...      (after `node lobby/check.mjs`; pictures in lobby/.shots/ads-*.png)
"""
import asyncio
import re
import sys
import time

from playwright.async_api import async_playwright, expect
from shot import SHOTS, SITE, open_phone, serve

# answers every unit: the foot has no ad, the others do
FAKE_GOOGLE = """(function () {
    window.units = [];
    function answer() {
        var unit = document.querySelector('ins.adsbygoogle:not([data-ad-status])');
        units.push(unit.dataset.adSlot);
        unit.dataset.adStatus = unit.dataset.adSlot === '333' ? 'unfilled' : 'filled';
    }
    (window.adsbygoogle || []).forEach(answer);
    window.adsbygoogle = { push: answer };
})();"""
NO_PROGRAM = "Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false })"


async def boxes(page, tab):
    return await page.evaluate("t => [...document.querySelectorAll(`.page[data-page=${t}] .ad`)].map(e => e.dataset.ad)", tab)


async def open_lobby(pw, base, query='', size=None, live=False, blocked=False, silent=False):
    browser, page, errors = await open_phone(pw, scale=1, **({'size': size} if size else {}))
    google = []

    async def answer(route):
        google.append(route.request.url)
        await (route.abort() if blocked else route.fulfill(content_type='text/javascript', headers={'Access-Control-Allow-Origin': '*'}, body='/* no response */' if silent else FAKE_GOOGLE))

    async def with_slots(route):
        code = (SITE / 'out/lobby.js').read_text(encoding='utf8')
        code, n = re.subn(r'slots:\s*\{\s*top:[^}]*\}', 'slots: { top: "111", between: "222", bottom: "333" }', code, count=1)
        assert n == 1, 'ads.json not found in the bundle'
        code, n = re.subn(r'googlePercent:\s*\d+', 'googlePercent: 100', code)  # minified in CI
        assert n, 'googlePercent not found in the bundle'
        await route.fulfill(content_type='text/javascript', body=code)

    await page.route('https://pagead2.googlesyndication.com/**', answer)
    if live:
        await page.add_init_script(NO_PROGRAM)
        await page.route('**/out/lobby.js*', with_slots)
    page.set_default_timeout(15000)
    await page.goto(base + 'index.html' + query)
    await page.wait_for_function("document.documentElement.classList.contains('ready')")
    return browser, page, errors, google


async def test_boxes(pw, base, name, size):
    browser, page, errors, google = await open_lobby(pw, base, '?ads=test', size)
    assert await boxes(page, 'all') == ['top', 'between', 'between', 'bottom']
    assert await boxes(page, 'cards') == ['top', 'bottom']
    assert await boxes(page, 'kids') == []
    await expect(page.locator('.ad-anchor-test')).to_be_visible()
    assert await page.evaluate("[...document.querySelectorAll('.page[data-page=all] .ad-test, .ad-anchor-test .ad-test')].every(e => e.getBoundingClientRect().width <= innerWidth) && document.documentElement.scrollWidth <= innerWidth"), 'an ad is wider than the screen'
    for i, place in enumerate(['top', 'between']):
        await page.evaluate("p => document.querySelector(`.page[data-page=all] .ad[data-ad=${p}]`).scrollIntoView({ block: 'center' })", place)
        await page.wait_for_timeout(1200)
        await page.screenshot(path=str(SHOTS / f'ads-{name}-{i}.png'))
    assert not google and not errors, (google, set(errors))
    await browser.close()


async def test_live(pw, base):
    browser, page, errors, google = await open_lobby(pw, base, live=True)
    await page.wait_for_function('window.units?.includes("111")')
    assert await page.evaluate('units') == ['111'], 'only the ad near the screen is asked for'
    script = page.locator('script[src*=googlesyndication]')
    assert await script.count() == 1 and await script.get_attribute('data-overlays') == 'bottom'
    foot = page.locator('.page[data-page=all] .ad[data-ad=bottom]')
    await page.evaluate("document.querySelector('.page[data-page=all] .lobby-foot').scrollIntoView()")
    await expect(foot.locator('a.promo-link')).to_have_attribute('href', re.compile(r'^https://www\.brami\.shop/produkti/[a-z-]+$'))
    await expect(foot.locator('ins')).to_have_count(0)
    await expect(page.locator('.page[data-page=all] .ad[data-ad=top] ins')).to_have_attribute('data-ad-status', 'filled')
    assert len(google) == 1 and not errors, (google, set(errors))
    await browser.close()


async def test_kids(pw, base):
    browser, page, errors, google = await open_lobby(pw, base, '#kids', live=True)
    await page.wait_for_timeout(800)
    assert not google, 'Google is asked on the kids tab'
    await page.evaluate("document.querySelector('.tab[data-tab=cards]').click()")
    await page.wait_for_function('window.units?.length > 0', timeout=8000)
    assert not errors, errors
    await browser.close()


# Google's consent message for a visitor from Europe (gdprApplies) or from elsewhere
CONSENT = """window.shown = 0;
window.__tcfapi = (command, version, answer) => answer({ gdprApplies: EUROPE }, true);
googlefc.showRevocationMessage = () => { shown++; };
googlefc.callbackQueue.forEach(entry => entry.CONSENT_API_READY?.());"""


async def test_settings(pw, base):
    """„Настройки за реклами“: the message again where there is one, else the privacy page."""
    for europe in (True, False):
        browser, page, errors, _ = await open_lobby(pw, base)
        await page.evaluate(CONSENT.replace('EUROPE', str(europe).lower()))
        link = page.locator('.page[data-page=all] a[data-ad-settings]')
        await link.scroll_into_view_if_needed()
        if europe:
            await page.wait_for_timeout(800)
            await page.screenshot(path=str(SHOTS / 'ads-settings.png'))
        await link.click()
        if europe:
            assert await page.evaluate('shown') == 1 and 'privacy' not in page.url
        else:
            await page.wait_for_url('**/privacy.html#ads')
        assert not errors, errors
        await browser.close()


async def test_blocked(pw, base):
    browser, page, _, google = await open_lobby(pw, base, live=True, blocked=True)
    await expect(page.locator('.page[data-page=all] .ad[data-ad=top] a.promo-link')).to_be_visible()
    assert len(google) == 1
    await browser.close()


async def test_timeout(pw, base):
    browser, page, errors, google = await open_lobby(pw, base, live=True, silent=True)
    top = page.locator('.page[data-page=all] .ad[data-ad=top]')
    await expect(top.locator('a.promo-link')).to_be_visible(timeout=12000)
    await expect(top.locator('ins')).to_have_count(0)
    assert len(google) == 1 and not errors
    await browser.close()


async def test_house(pw, base):
    browser, page, errors, google = await open_lobby(pw, base, '?ads=house', live=True)
    top = page.locator('.page[data-page=all] .ad[data-ad=top] a.promo-link')
    await expect(top).to_have_attribute('href', re.compile(r'^https://www\.brami\.shop/produkti/[a-z-]+$'))
    await expect(top).to_have_attribute('rel', 'sponsored noopener noreferrer')
    await expect(page.locator('.page[data-page=kids] .ad')).to_have_count(0)
    assert not google and not errors, (google, errors)
    await browser.close()


async def test_none(pw, base):
    """A browser driven by a program, and a visitor with ?ads=off."""
    for query, live in (('', False), ('?ads=off', True)):
        browser, page, errors, google = await open_lobby(pw, base, query, live=live)
        await page.wait_for_timeout(500)
        assert await page.locator('.ad, .ad-anchor-test').count() == 0 and not google and not errors
        await browser.close()


async def main():
    SHOTS.mkdir(exist_ok=True)
    base = serve()
    async with async_playwright() as pw:
        # one after the other: each lobby draws in software
        for name, test in {
            'phone': lambda: test_boxes(pw, base, 'phone', None),
            'wide': lambda: test_boxes(pw, base, 'wide', {'width': 1280, 'height': 800}),
            'timeout': lambda: test_timeout(pw, base),
            'house': lambda: test_house(pw, base),
            'live': lambda: test_live(pw, base),
            'kids': lambda: test_kids(pw, base),
            'settings': lambda: test_settings(pw, base),
            'blocked': lambda: test_blocked(pw, base),
            'none': lambda: test_none(pw, base),
        }.items():
            if len(sys.argv) > 1 and name not in sys.argv[1:]:
                continue
            start = time.monotonic()
            await test()
            print(f'  ✓ {name} ({time.monotonic() - start:.1f} s)', flush=True)
    print('✓ lobby ads: places, one request per place near the screen, house fallback, none for children and programs')


asyncio.run(main())
