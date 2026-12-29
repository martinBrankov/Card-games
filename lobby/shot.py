"""
Screenshots of the lobby at phone size (or --wide for a desktop window), after optional steps.

    python3 lobby/shot.py [--wide] [--name N] [--tab <kind id>]... [--js "<code>"]...
    (after `node lobby/check.mjs`; pictures in lobby/.shots/<name>-N.png – look at them)

A screenshot is taken after loading and after every step (`--tab cards` taps that tab): the whole page
on „Всички“, the screen only on the other tabs (Chrome's full-page capture draws a horizontal
scroller at its start, so the other pages would look half-way – see docs/agents/pitfalls.md).
Fails (exit 1) on page errors, when a game has no banner tile, or when a grid has holes.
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

LOBBY = Path(__file__).resolve().parent
SITE = LOBBY / '.site'
SHOTS = LOBBY / '.shots'

# every tile drawn, every grid without holes, one tile per game
CHECK = """() => {
  const tiles = document.querySelectorAll('.page[data-page="all"] .tile').length;
  const games = lobby.categories.reduce((n, c) => n + c.games.length, 0);
  const holes = Object.entries(lobby.packed()).filter(([, p]) => p && p.holes > 0).map(([id]) => id);
  return { tiles, games, holes, tab: lobby.page.tab };
}"""


async def scroll_through(page):
    height = await page.evaluate('document.documentElement.scrollHeight')
    view = await page.evaluate('innerHeight')
    for y in range(0, height, max(200, view // 2)):
        await page.evaluate(f'scrollTo(0, {y})')
        await page.wait_for_timeout(120)
    await page.evaluate('scrollTo(0, 0)')
    await page.wait_for_timeout(1000)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128  # a lobby asks for many pictures at once; with the default 5 Windows refuses some files

    def handle_error(self, request, client_address):
        """The browser drops a download when the page is left: nothing to report."""
        if not isinstance(sys.exc_info()[1], ConnectionError):
            super().handle_error(request, client_address)


def serve() -> str:
    if not (SITE / 'index.html').exists():
        raise SystemExit('No site: run `node lobby/check.mjs` (or `node lobby/build.mjs`) first.')
    server = Server(('127.0.0.1', 0), functools.partial(Quiet, directory=str(SITE)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return f'http://127.0.0.1:{server.server_address[1]}/'


class Step(argparse.Action):
    def __call__(self, parser, namespace, values, option_string=None):
        namespace.steps.append((option_string.lstrip('-'), values))


async def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument('--name', default='lobby')
    parser.add_argument('--wide', action='store_true')
    parser.add_argument('--wait', type=int, default=900, help='ms after each step')
    parser.add_argument('--tab', action=Step, dest='steps', default=[])
    parser.add_argument('--js', action=Step, dest='steps')
    args = parser.parse_args()
    SHOTS.mkdir(exist_ok=True)
    base = serve()
    async with async_playwright() as playwright:
        size = {'width': 1280, 'height': 800} if args.wide else {'width': 390, 'height': 844}
        browser, page, errors = await open_phone(playwright, size=size, scale=1 if args.wide else 2)
        await page.goto(base + 'index.html', wait_until='networkidle')
        await page.wait_for_timeout(args.wait)
        # the banners are lazy and enter as they scroll into view: scroll the page once, like a person
        await page.evaluate("document.querySelectorAll('img').forEach((img) => { img.loading = 'eager'; })")
        await page.wait_for_function("[...document.querySelectorAll('img')].every((img) => img.complete)", timeout=20000)
        await scroll_through(page)
        await page.wait_for_timeout(args.wait)
        shots = []

        async def shot():
            path = SHOTS / f'{args.name}-{len(shots)}.png'
            full = await page.evaluate('lobby.page.tab') == 'all'
            await page.screenshot(path=str(path), full_page=full)
            shots.append(path)

        await shot()
        for kind, value in args.steps:
            if kind == 'tab':
                await page.tap(f'.tab[data-tab="{value}"]') if not args.wide else await page.click(f'.tab[data-tab="{value}"]')
            else:
                await page.evaluate(value)
            await page.wait_for_timeout(args.wait)
            await scroll_through(page)
            await shot()
        state = await page.evaluate(CHECK)
        await browser.close()
    for path in shots:
        print(f'  {path}')
    problems = list(errors)
    if state['tiles'] != state['games']:
        problems.append(f"{state['tiles']} tiles for {state['games']} games")
    if state['holes']:
        problems.append(f"holes in: {', '.join(state['holes'])}")
    if problems:
        print('✗ lobby shot:\n  ' + '\n  '.join(problems))
        return 1
    print(f"✓ lobby shot: {state['games']} games, no holes, on tab {state['tab']}")
    return 0


if __name__ == '__main__':
    sys.exit(asyncio.run(main()))
