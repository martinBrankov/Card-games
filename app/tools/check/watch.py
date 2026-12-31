"""
Watches online games in a real browser like somebody who opened a link „Гледай на живо“: simulated people play on a
server of the check (logic/watch-server.ts) and the page connects to it without a seat.

    python3 tools/check/watch.py                 every online game (after `node tools/check/build.mjs`)
    python3 tools/check/watch.py chess belot     these games
    python3 tools/check/watch.py --shard 1/4     every fourth game

    python3 tools/check/watch.py --sides          the same table from the first two seats, side by side: whose colour is whose
                                                  (.shots/sides-<game>.png)
    python3 tools/check/watch.py --share          a player's page shares its table and another page opens that link

Checked: the game shows and changes, there is nothing to press in it, a touch sends nothing, the page reports no error,
the loader stays until the game is there (no empty table).
Screenshots: tools/check/.shots/watch-<game>.png – look at them.
"""
import argparse
import asyncio
import json
import subprocess
import sys
from io import BytesIO
from urllib.request import urlopen

from playwright.async_api import async_playwright

from browser import CHECK, open_phone, serve, shot_path, tap

WATCH_MS = 11_000
# more pages at once and Chrome, which draws in software here, is too slow for a screenshot
AT_ONCE = 2
# Buttons and the like that the viewer still sees.
CONTROLS = """() => {
  const out = [];
  const walk = (c) => {
    if (!c.visible || !c.renderable || c.alpha === 0) return;
    if (/^(Button|ActionBar|Stepper|SpinPicker|PowerMeter)\\b/.test(String(c.label))) out.push(c.label);
    for (const child of c.children ?? []) walk(child);
  };
  walk(globalThis.__PIXI_APP__.stage);
  return out;
}"""

# Notes whether the page was ever seen without its loader before the game was there (an empty table).
EMPTY = """setInterval(() => {
  if (document.body && !document.body.classList.contains('game-loading') && !globalThis.game?.isRunning) globalThis.__empty = true;
}, 20)"""


async def watch(browser, base: str, server: str, game: str) -> list[str]:
    context = await browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=1, is_mobile=True, has_touch=True)
    page = await context.new_page()
    await page.add_init_script(EMPTY)
    problems, got, sent = [], [], []
    page.on('pageerror', lambda e: problems.append(f'pageerror: {e}'))
    page.on('console', lambda m: problems.append(f'console: {m.text}') if m.type == 'error' and 'audio device' not in m.text else None)

    def socket(ws):
        if '/games/' not in ws.url:
            return
        ws.on('framereceived', lambda f: got.append(json.loads(f)))
        ws.on('framesent', lambda f: sent.append(f))
    page.on('websocket', socket)
    try:
        await page.goto(f'{base}play.html?game={game}&server={server}{game}#watch=11111111-2222-4333-8444-555555555555')
        for _ in range(150):
            if any(f['type'].endswith(':view') for f in got):
                break
            await page.wait_for_timeout(200)
        await page.wait_for_function('() => !document.body.classList.contains("game-loading")', timeout=60_000)
        await page.wait_for_timeout(WATCH_MS)
        for x, y in ((195, 700), (195, 422), (100, 760), (300, 760)):
            await page.touchscreen.tap(x, y)
        await page.wait_for_timeout(300)
        await page.screenshot(path=str(shot_path(f'watch-{game}')))
        views = sum(f['type'].endswith(':view') for f in got)
        if await page.evaluate('() => globalThis.__empty'):
            problems.append('an empty table was seen before the game')
        if views < 2:
            problems.append(f'only {views} changes came')
        if len(sent) != 1:
            problems.append(f'the viewer sent {sent}')
        if not await page.locator('.watch-live').count():
            problems.append('it does not say that it is live')
        emerald = game == 'belot' and await page.locator('#play.emerald-active').count()
        badge = await page.locator('.watch-live').bounding_box()
        header = await page.locator('#game header' if emerald else '#play-controls').bounding_box()
        if badge['y'] + badge['height'] > header['y']:
            problems.append('the live badge overlaps the game header')
        if emerald:
            if await page.locator('#hand button').count() or not await page.locator('.p0 .name').is_visible():
                problems.append('the viewer still has a player hand or lacks the host name')
            if not await page.locator('.p0 .fan').is_visible():
                problems.append('no host fan')
        else:
            issue = await page.evaluate("""id => {
                const logo = __PIXI_APP__.stage.getChildByLabel('game-logo', true);
                if (!logo || !(logo.scale.x > 0)) return 'missing spectator title';
                const p = game.parts ?? game.p;
                if (['bridge','358','black-peter','runes','canasta','macao','hearts','spades'].includes(id)
                    && p.hand.renderable) return 'large hand at host seat';
                if (id === 'dominoes' && p.hand.visible || id === 'word-board' && p.rack.visible)
                    return 'private rack still visible';
                const pair = {
                    santase: ['playerHand', 'botHand'], rummy: ['hand', 'georgiHand'],
                    svara: ['playerHand', 'opponentHands'], poker: ['playerHand', 'opponentHands']
                }[id];
                const hands = pair ? [p[pair[0]], p[pair[1]].georgi ?? p[pair[1]]] :
                    ['holdem','omaha'].includes(id) ? p.holes : null;
                if (hands && hands[0].layoutWidth !== hands[1].layoutWidth) return 'unequal fans';
            }""", game)
            if issue:
                problems.append(issue)
        if seen := await page.evaluate(CONTROLS):
            problems.append(f'controls: {seen}')
    except Exception as error:  # noqa: BLE001 – one game must not stop the others
        problems.append(repr(error)[:300])
    await context.close()
    return problems


async def sides(browser, base: str, server: str, game: str) -> list[str]:
    """Two people of one table: each must have their own colour, at their own end of the board."""
    problems, taken = [], []

    async def look(seat: int) -> bytes:
        context = await browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
        page = await context.new_page()
        page.on('pageerror', lambda e: problems.append(f'pageerror: {e}'))

        def heard(frame):
            view = json.loads(frame)
            if view['type'] == 'table:view' and 'side' in view['payload']:
                taken.append((seat, view['payload']['side']))
        page.on('websocket', lambda ws: ws.on('framereceived', heard))
        await page.goto(f'{base}play.html?game={game}&server={server}{game}#watch=11111111-2222-4333-8444-55555555555{5 + seat}', timeout=60_000)
        await page.locator('.watch-live').wait_for(timeout=60_000)
        await page.wait_for_function('() => !document.body.classList.contains("game-loading")', timeout=60_000)
        await page.wait_for_timeout(WATCH_MS)
        shot = await page.screenshot()
        await context.close()
        return shot
    try:
        from PIL import Image  # only here: CI, which does not run --sides, has no Pillow
        shots = [Image.open(BytesIO(shot)) for shot in await asyncio.gather(look(0), look(1))]
        both = Image.new('RGB', (sum(s.width for s in shots) + 10, shots[0].height))
        both.paste(shots[0], (0, 0))
        both.paste(shots[1], (shots[0].width + 10, 0))
        both.save(shot_path(f'sides-{game}'))
        if game not in ('chess', 'belot') and {side for seat, side in taken if seat == 0} & {side for seat, side in taken if seat == 1}:
            problems.append(f'the same side for both: {sorted(set(taken))}')
    except Exception as error:  # noqa: BLE001
        problems.append(repr(error)[:300])
    return problems


async def share(browser, base: str, server: str, game: str) -> list[str]:
    """The way of a player: found opponents, the menu, the link; and of whoever opens the link."""
    problems = []
    context = await browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    try:
        page = await context.new_page()
        await page.add_init_script(EMPTY)
        page.on('pageerror', lambda e: problems.append(f'pageerror: {e}'))
        await page.goto(f'{base}play.html?game={game}&server={server}{game}')
        if game in ('belot', 'chess'):  # the common tables of the check are private: nobody has to accept
            await page.get_by_role('button', name='Приемам').click(timeout=60_000)
        await page.wait_for_function('() => !document.body.classList.contains("game-loading")', timeout=60_000)
        await page.wait_for_timeout(4000)
        if await page.evaluate('() => globalThis.__empty'):
            problems.append('an empty table was seen before the game')
        if game == 'belot':
            # the table has its own clock: the bar over the bids or the ring round a portrait, never the plate as well
            await page.locator('#bids .time, .portrait .clock').first.wait_for(state='attached', timeout=60_000)
            if await page.locator('.turn-seats').count():
                problems.append('two clocks at the Emerald table')
            if await page.locator('#hint:visible, #history:visible').count():
                problems.append('advice or the tricks taken against people')
            await page.screenshot(path=str(shot_path('clock-belot')))
            await page.locator('#menu').click()
            await page.get_by_text('Сподели за гледане').click()
        else:
            box = await page.locator('#game-menu').bounding_box()
            await page.touchscreen.tap(box['x'] + box['width'] / 2, box['y'] + box['height'] / 2)
            await page.wait_for_timeout(1200)
            if not await tap(page, 'text:Сподели за гледане'):
                return problems + ['„Сподели за гледане“ is missing in the menu']
        link = await page.get_by_label('Линк за гледане').input_value(timeout=10_000)
        await page.screenshot(path=str(shot_path(f'share-{game}')))
        address, code = link.split('#')
        viewer = await context.new_page()
        viewer.on('pageerror', lambda e: problems.append(f'viewer: {e}'))
        await viewer.goto(f'{address}&server={server}{game}#{code}')
        await viewer.locator('.watch-live').wait_for(timeout=60_000)
        await viewer.wait_for_timeout(6000)
        if game == 'belot' and await viewer.locator('#bids').is_visible():
            problems.append('the viewer sees the bids')
        await viewer.screenshot(path=str(shot_path(f'shared-{game}')))
        await page.bring_to_front()
        badge = await page.locator('.watch-live').text_content(timeout=10_000)
        if badge != '● На живо · 1':
            problems.append(f'the player reads {badge}')
        await page.get_by_role('button', name='Спри споделянето').click()
        await viewer.get_by_text('Край на гледането').wait_for(timeout=10_000)
    except Exception as error:  # noqa: BLE001
        problems.append(repr(error)[:400])
    await context.close()
    return problems


async def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument('games', nargs='*')
    parser.add_argument('--shard', default='1/1')
    parser.add_argument('--share', action='store_true')
    parser.add_argument('--sides', action='store_true')
    args = parser.parse_args()
    process = subprocess.Popen(['node', str(CHECK / 'watch-server.mjs')], stdout=subprocess.PIPE, text=True)
    try:
        port = process.stdout.readline().split()[-1]
        part, parts = (int(n) for n in args.shard.split('/'))
        games = args.games or (['belot', 'chess', 'santase'] if args.share else None) or json.load(urlopen(f'http://127.0.0.1:{port}/'))[part - 1::parts]
        base, failed, places = serve(), 0, asyncio.Semaphore(1 if args.sides else AT_ONCE)
        async with async_playwright() as playwright:
            browser, _, _ = await open_phone(playwright)

            async def check(game: str) -> None:
                nonlocal failed
                async with places:
                    problems = await (share if args.share else sides if args.sides else watch)(browser, base, f'ws://127.0.0.1:{port}/games/', game)
                failed += bool(problems)
                print(('✗ ' if problems else '✓ ') + game + ''.join('\n    ' + p for p in problems), flush=True)
            await asyncio.gather(*(check(game) for game in games))
            await browser.close()
    finally:
        process.kill()
    print(f'{"✗" if failed else "✓"} {len(games) - failed}/{len(games)} online games can be watched')
    return 1 if failed else 0


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    sys.exit(asyncio.run(main()))
