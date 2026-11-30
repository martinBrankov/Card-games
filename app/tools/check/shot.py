"""
Screenshots of one page at phone size, with taps in between – for checking a fix by eye.

    python3 tools/check/shot.py "play.html?game=belot"
    python3 tools/check/shot.py "play.html?game=blackjack" --tap "text:Раздай" --tap "text:Стоп" --name bj
    python3 tools/check/shot.py "play.html?game=belot" --tap 31,108 --wait 1500 --name menu
    python3 tools/check/shot.py "index.html#/assets/gold" --size 390x844 --full

A tap is `x,y` (CSS pixels of the 390 × 844 page; the game sits under the 48 px top bar),
`text:<exact text>` (e.g. a button label) or `label:<prefix>` (Pixi labels are "<Kind>:<id>").
Writes tools/check/.shots/<name>-0.png (after loading), <name>-1.png (after the first tap)…
and prints page errors.
"""
import argparse
import asyncio
import sys

from playwright.async_api import async_playwright

from browser import open_phone, serve, shot_path, tap


async def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument('url', help='page inside the site, e.g. "play.html?game=belot"')
    parser.add_argument('--tap', action='append', default=[], help='x,y | text:<text> | label:<prefix> (repeatable)')
    parser.add_argument('--wait', type=int, default=3500, help='ms to wait after loading and after each tap')
    parser.add_argument('--size', default='390x844')
    parser.add_argument('--name', default='shot')
    parser.add_argument('--full', action='store_true', help='whole page, not just the screen')
    args = parser.parse_args()

    width, height = (int(v) for v in args.size.split('x'))
    base = serve()
    async with async_playwright() as playwright:
        browser, page, errors = await open_phone(playwright, {'width': width, 'height': height})
        await page.goto(base + args.url)
        await page.wait_for_timeout(args.wait)
        shots = [shot_path(f'{args.name}-0')]
        await page.screenshot(path=str(shots[0]), full_page=args.full)
        for i, spec in enumerate(args.tap, start=1):
            if not await tap(page, spec):
                errors.append(f'tap {spec!r}: not on screen')
            await page.wait_for_timeout(args.wait)
            shots.append(shot_path(f'{args.name}-{i}'))
            await page.screenshot(path=str(shots[-1]), full_page=args.full)
        await browser.close()
    for shot in shots:
        print(shot)
    print('errors: ' + ('; '.join(errors) if errors else 'none'))
    return 1 if errors else 0


if __name__ == '__main__':
    sys.exit(asyncio.run(main()))
