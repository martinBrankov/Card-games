"""
Opens every page the way a phone would and fails on any page error:
every game (found from src/game/*/game.json; a plain pack for two), the docs site (several routes, guide included)
and the showcase. Screenshots go to tools/check/.shots/smoke-*.png – look at them.

    python3 tools/check/smoke.py            (after `node tools/check/build.mjs`)
"""
import asyncio
import json
import sys
from pathlib import Path

from playwright.async_api import async_playwright

from browser import open_phone, serve, shot_path


def game_pages():
    """Every game folder with a game.json (the same list the app's registry is generated from)."""
    root = Path(__file__).resolve().parents[2] / 'src' / 'game'
    games = []
    for file in root.glob('*/game.json'):
        data = json.loads(file.read_text(encoding='utf-8'))
        games.append((data.get('order', 1000), data['id']))
    return [(gid, f'play.html?game={gid}', 4500) for _, gid in sorted(games)]


PAGES = game_pages() + [
    ('santase-plain', 'play.html?game=santase&pack=blue-night', 3500),
    ('blackjack-plain', 'play.html?game=blackjack&pack=green-classic', 3500),
    ('docs', 'index.html#/', 2000),
    ('docs-packages', 'index.html#/packages/components/Hand', 3000),
    ('docs-games', 'index.html#/games', 2500),
    ('docs-assets', 'index.html#/assets/gold', 2500),
    ('docs-guide', 'index.html#/guide/architecture', 2000),
    ('showcase', 'showcase.html', 3000),
]


# Pixi's words when the browser took its graphics away
LOST = 'WebGL context may be lost'


async def main() -> int:
    base = serve()
    failed = 0
    async with async_playwright() as playwright:
        browser, page, errors = await open_phone(playwright)
        for name, url, wait in PAGES:
            for again in (True, False):
                errors.clear()
                await page.goto(base + url)
                await page.wait_for_timeout(wait)
                # the software graphics of a busy machine crashed, not the page: once more; a page that does it itself fails again
                if not (again and any(LOST in error for error in errors)):
                    break
                print(f'… {name}: the WebGL context was lost, once more')
                await page.goto('about:blank')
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
