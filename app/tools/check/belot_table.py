"""Check the Emerald table through bidding and play. Pass a local Vite URL or serve the check build."""
import asyncio
import sys

from playwright.async_api import async_playwright

from browser import open_phone, serve

WATCH = """rail => {
    const find = selector => rail.getRootNode().querySelector(selector);
    const face = find('.p0 .face');
    const bounds = () => JSON.stringify([rail, find('.crest')].map(e => e.getBoundingClientRect()));
    const initial = bounds();
    const check = window.belotCheck = { frames: 0, moved: 0, blinked: 0, doubleRim: 0, underClock: 0, plays: 0 };
    function sample() {
        check.frames++;
        const active = find('.seat.active .portrait');
        if (active && getComputedStyle(active, '::after').borderTopWidth !== '0px') check.doubleRim++;
        const dealer = find('.dealer');  // over the countdown, which is added after it
        if (dealer && !(getComputedStyle(dealer).zIndex > 0)) check.underClock++;
        if (bounds() !== initial) check.moved++;
        if (!find('main').classList.contains('bidding') &&
            (find('.p0 .face') !== face || !face.offsetWidth || getComputedStyle(find('.p0')).opacity !== '1')) {
            check.blinked++;
        }
        requestAnimationFrame(sample);
    }
    sample();
    const autoplay = setInterval(() => {
        if (check.plays >= 8) return clearInterval(autoplay);
        const bid = find('[data-bid=AT]:enabled') || find('[data-bid=PASS]:enabled');
        if (bid) return bid.click();
        const card = find('.mine:enabled:not(.unavailable)');
        if (card) {
            card.click();
            check.plays++;
        }
    }, 200);
}"""


async def main():
    base = sys.argv[1] if len(sys.argv) > 1 else serve()
    async with async_playwright() as pw:
        browser, page, errors = await open_phone(pw, scale=1)
        for height in (703, 620):
            await page.set_viewport_size({'width': 390, 'height': height})
            await page.goto(base + 'play.html?game=belot&skin=emerald', wait_until='domcontentloaded')
            await page.locator('main.bidding .rail').evaluate(WATCH)
            await page.wait_for_function('window.belotCheck.plays >= 3', timeout=45000)
            panel = page.locator('#modal[open] #panel')
            await panel.get_by_text('Край на раздаването', exact=True).wait_for(timeout=60000)
            assert not await panel.get_by_text('Следващо раздаване').count()
            if height == 620:
                await panel.get_by_role('button', name='Взятки').click()
                await panel.get_by_role('button', name='Резултати').click()
                await page.keyboard.press('Escape')
            else:
                await panel.locator('.close').click()
            await page.locator('main.bidding #hand .mine').first.wait_for(timeout=10000)
            assert not await panel.count()
            result = await page.evaluate('window.belotCheck')
            print(height, result)
            assert result['moved'] == result['blinked'] == result['doubleRim'] == result['underClock'] == 0, result
        await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
