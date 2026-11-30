"""
Screenshots of the design tool at phone size (or --wide for a desktop window), after optional steps.

    python3 design/shot.py [--wide] [--name N] [--wait ms] [--js "<code>"]... [--tap x,y]...
    (after `node design/build.mjs`; pictures in design/.shots/<name>-N.png – look at them)

Steps run in order; a screenshot is taken after loading and after every step.
`--js` runs code in the page (e.g. "workspace.focusFrame(workspace.frame('games/belot'))").
Fails (exit 1) on page errors or when a frame did not build.
"""
import argparse
import asyncio
import functools
import http.server
import sys
import threading
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'app/tools/check'))
from browser import open_phone  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402

DESIGN = Path(__file__).resolve().parent
SITE = DESIGN / '.site'
SHOTS = DESIGN / '.shots'


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def serve() -> str:
    if not (SITE / 'index.html').exists():
        raise SystemExit('No site: run `node design/build.mjs` first.')
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(SITE)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return f'http://127.0.0.1:{server.server_address[1]}/'


class Step(argparse.Action):
    def __call__(self, parser, namespace, values, option_string=None):
        namespace.steps.append((option_string.lstrip('-'), values))


async def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument('--name', default='design')
    parser.add_argument('--query', default='')
    parser.add_argument('--wide', action='store_true')
    parser.add_argument('--wait', type=int, default=1200, help='ms after each step')
    parser.add_argument('--load', type=int, default=90000, help='max ms to wait for every frame')
    parser.add_argument('--js', action=Step, dest='steps', default=[])
    parser.add_argument('--tap', action=Step, dest='steps')
    args = parser.parse_args()
    SHOTS.mkdir(exist_ok=True)
    base = serve()
    async with async_playwright() as playwright:
        size = {'width': 1280, 'height': 800} if args.wide else {'width': 390, 'height': 844}
        browser, page, errors = await open_phone(playwright, size=size, scale=1)
        await page.goto(base + 'index.html' + args.query)
        try:
            await page.wait_for_function("window.workspace && !/Зареждам/.test(document.querySelector('.status').textContent)", timeout=args.load)
        except Exception:
            errors.append('frames did not finish loading')
        failed = await page.evaluate("window.workspace ? workspace.frames.filter(f => f.state === 'error').map(f => f.entry.id + ': ' + f.error) : []")
        errors.extend(f'frame {f}' for f in failed)
        await page.wait_for_timeout(800)
        n = 0
        await page.screenshot(path=str(SHOTS / f'{args.name}-{n}.png'))
        for kind, value in args.steps:
            n += 1
            if kind == 'js':
                result = await page.evaluate(f'(async () => {{ {value} }})()')
                if result is not None:
                    print(f'js → {result}')
            else:
                x, y = (float(v) for v in value.split(','))
                await page.touchscreen.tap(x, y)
            await page.wait_for_timeout(args.wait)
            await page.screenshot(path=str(SHOTS / f'{args.name}-{n}.png'))
        await browser.close()
    for e in errors:
        print('✗', e)
    print(f'{"✗" if errors else "✓"} {n + 1} screenshot(s) in {SHOTS}')
    return 1 if errors else 0


if __name__ == '__main__':
    sys.exit(asyncio.run(main()))
