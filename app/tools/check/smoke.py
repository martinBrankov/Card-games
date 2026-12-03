"""
Opens every page the way a phone would and fails on any page error:
the three games (default pack and a plain pack), the docs site (several routes, guide included)
and the showcase. Screenshots go to tools/check/.shots/smoke-*.png – look at them.

    python3 tools/check/smoke.py            (after `node tools/check/build.mjs`)
"""
import asyncio
import sys

from playwright.async_api import async_playwright

from browser import open_phone, serve, shot_path

PAGES = [
    ('belot', 'play.html?game=belot', 4500),
    ('santase', 'play.html?game=santase', 4500),
    ('358', 'play.html?game=358', 4500),
    ('chess', 'play.html?game=chess', 4000),
    ('dama', 'play.html?game=dama', 4000),
    ('morris', 'play.html?game=morris', 4000),
    ('battleship', 'play.html?game=battleship', 4000),
    ('mahjong', 'play.html?game=mahjong', 4000),
    ('ludo', 'play.html?game=ludo', 4000),
    ('tabla', 'play.html?game=tabla', 4000),
    ('blackjack', 'play.html?game=blackjack', 4500),
    ('black-peter', 'play.html?game=black-peter', 4500),
    ('poker', 'play.html?game=poker', 4500),
    ('santase-plain', 'play.html?game=santase&pack=blue-night', 3500),
    ('blackjack-plain', 'play.html?game=blackjack&pack=green-classic', 3500),
    ('docs', 'index.html#/', 2000),
    ('docs-packages', 'index.html#/packages/components/Hand', 3000),
    ('docs-games', 'index.html#/games', 2500),
    ('docs-assets', 'index.html#/assets/gold', 2500),
    ('docs-guide', 'index.html#/guide/architecture', 2000),
    ('showcase', 'showcase.html', 3000),
]


async def main() -> int:
    base = serve()
    failed = 0
    async with async_playwright() as playwright:
        browser, page, errors = await open_phone(playwright)
        for name, url, wait in PAGES:
            errors.clear()
            await page.goto(base + url)
            await page.wait_for_timeout(wait)
            await page.screenshot(path=str(shot_path(f'smoke-{name}')))
            if errors:
                failed += 1
                print(f'✗ {name}: ' + '; '.join(errors[:3]))
            else:
                print(f'✓ {name}')
        await browser.close()
    print(f'{"✗" if failed else "✓"} smoke: {len(PAGES) - failed}/{len(PAGES)} pages without errors · screenshots in tools/check/.shots')
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(asyncio.run(main()))
