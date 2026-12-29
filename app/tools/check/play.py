"""
Plays every game in a real browser, with the finger of a phone: opens it, opens and closes its menu, taps and swipes
what listens for a finger, looks that the picture is not empty and no text is cut, turns the phone sideways and back.
A game fails when the page reports an error, the menu does not open or close, nothing it does changes the game, a text
is drawn wider than its room or the picture is empty.

    python3 tools/check/play.py                 every game (an hour or two on one computer; after `node tools/check/build.mjs`)
    python3 tools/check/play.py chess belot     these games
    python3 tools/check/play.py --shard 2/6     every sixth game, for jobs side by side (play.yml)

The taps are chosen by a seed (the game's name), so a failure repeats. A game that fails is tried once more: Chrome
draws in software here and a slow machine may miss a frame. Screenshots: tools/check/.shots/play-<game>.png (after the
taps) – look at them. The rules of the games are checked in logic/, a whole scene without a browser in unit/games.ts.
"""
import argparse
import asyncio
import base64
import random
import sys
import time

from playwright.async_api import async_playwright

from browser import PHONE, open_phone, serve, shot_path
from smoke import game_pages

START_MS = 90_000
TAPS = 14
SWIPES = 4
# Games where only a swipe that starts on one thing counts: the label of that thing.
SWIPE_FROM = {'penalties': 'ball'}
MIN_COLOURS = 24
# Where the button that leaves the menu is.
BACK = '() => __play.text(["Назад", "Продължи"])'

# What the page is asked. `targets`: the middle of every part that listens for a finger and is on the screen, the open
# dialog alone when there is one; buttons of the page's own HTML (Belot's table) too. `heard`: since `listen` the logic of
# the game is in another state, or one of its parts said something (a piece was picked up, a button was pressed).
HELPERS = """() => {
  // the page's own buttons over the scene and the way out to the lobby
  const LEAVES = /^(game-menu|menu|mute|sound|fullscreen|full|back|adventure-pause)\\b|лобито/i;
  const EVENTS = ['pointerdown', 'pointertap', 'pointerup', 'click', 'tap', 'touchstart'];
  const shown = (c) => c.visible && c.alpha > 0.05 && !c.destroyed;
  const find = (root, test, out = []) => {
    if (!shown(root)) return out;
    if (test(root)) out.push(root);
    for (const child of root.children ?? []) find(child, test, out);
    return out;
  };
  const dom = (test, selector = 'button') => {
    const out = [];
    const visit = (root) => root.querySelectorAll('*').forEach((el) => {
      if (el.shadowRoot) visit(el.shadowRoot);
      if (el.matches(selector) && !el.disabled && !el.closest('#play-controls') && el.getClientRects().length && el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && test(el)) out.push(el);
    });
    visit(document);
    return out;
  };
  const center = (box) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2, w: box.width, h: box.height });
  const boxOf = (c) => {
    const area = c.hitArea;
    if (area && typeof area.width === 'number' && typeof area.x === 'number') {
      const a = c.toGlobal({ x: area.x, y: area.y }), b = c.toGlobal({ x: area.x + area.width, y: area.y + area.height });
      return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) };
    }
    return c.getBounds();
  };
  const inside = (p) => p.x > 2 && p.y > 2 && p.x < innerWidth - 2 && p.y < innerHeight - 2;
  const stage = () => globalThis.__PIXI_APP__.stage;
  const isDialog = (c) => /^(Modal|AdventureDialog)\\b/.test(String(c.label));
  globalThis.__play = {
    targets() {
      const root = find(stage(), isDialog).at(-1) ?? stage();
      const listens = (c) => (c.eventMode === 'static' || c.eventMode === 'dynamic') && EVENTS.some((e) => c.listenerCount(e) > 0);
      const words = (c) => [c.text, ...(c.children ?? []).map(words)].filter(Boolean).join(' ');
      const parts = find(root, listens).map((c) => ({ ...center(boxOf(c)), name: `${c.label ?? ''} ${words(c)}` }));
      const buttons = dom(() => true).map((el) => ({ ...center(el.getBoundingClientRect()), name: `${el.id} ${el.textContent.trim()}` }));
      return [...parts, ...buttons].filter((p) => inside(p) && p.w > 3 && p.h > 3 && !LEAVES.test(p.name));
    },
    menu() {
      const button = dom(() => true, '#menu')[0] ?? document.querySelector('#game-menu'); // the scene draws the picture of the second one
      return button?.getClientRects().length ? center(button.getBoundingClientRect()) : null;
    },
    labelled(name) {
      const part = find(stage(), (c) => c.label === name).at(-1);
      return part ? center(part.getBounds()) : null;
    },
    text(words) {
      const part = find(stage(), (c) => typeof c.text === 'string' && words.includes(c.text.trim())).at(-1);
      if (part) return center(part.getBounds());
      const el = dom((b) => words.includes(b.textContent.trim())).at(-1) ;
      return el ? center(el.getBoundingClientRect()) : null;
    },
    listen() {
      this.before = this.state();
      this.signals = 0;
      const hear = (out) => out.signals$.subscribe(({ type }) => { if (!['stateChange', 'tick', 'visibility'].includes(type)) this.signals++; });
      hear(globalThis.game.output);
      find(stage(), (c) => c.output?.signals$).forEach((c) => hear(c.output));
    },
    // Texts measured narrower than they are drawn: their last letter is missing.
    cut() {
      const g = document.createElement('canvas').getContext('2d');
      return find(stage(), (c) => typeof c.text === 'string' && c.text && c.style && !c.style.wordWrap).flatMap((c) => {
        const s = c.style;
        g.font = `${s.fontStyle} ${s.fontVariant} ${s.fontWeight} ${s.fontSize}px ${[].concat(s.fontFamily).join(',')}`;
        g.letterSpacing = `${s.letterSpacing}px`;
        const drawn = Math.max(...c.text.split('\\n').map((line) => g.measureText(line).width)) - s.letterSpacing;
        const room = c.getLocalBounds().width;
        return drawn > room + 1 ? [`„${c.text}“ needs ${drawn.toFixed(0)} px, has ${room.toFixed(0)}`] : [];
      });
    },
    heard() {
      return this.signals > 0 || this.state() !== this.before;
    },
    state() {
      const seen = new WeakSet();
      const s = globalThis.game?.logic?.snapshot;
      return s ? JSON.stringify([s.value, s.context], (_k, v) => {
        if (typeof v !== 'object' || v === null) return typeof v === 'function' ? undefined : v;
        if (seen.has(v)) return undefined;
        seen.add(v);
        return v instanceof Map || v instanceof Set ? [...v] : v;
      }) : null;
    },
  };
}"""

# How many different colours a small copy of a screenshot has: an empty or a one-colour picture has a few.
COLOURS = """async (png) => {
  const image = new Image();
  image.src = 'data:image/png;base64,' + png;
  await image.decode();
  const canvas = new OffscreenCanvas(78, 160);
  const g = canvas.getContext('2d');
  g.drawImage(image, 0, 0, 78, 160);
  const { data } = g.getImageData(0, 12, 78, 148);
  const seen = new Set();
  for (let i = 0; i < data.length; i += 4) seen.add((data[i] >> 3) << 10 | (data[i + 1] >> 3) << 5 | data[i + 2] >> 3);
  return seen.size;
}"""


async def check_header(page, game: str) -> list[str]:
    """The button centres line up with the lettering, excluding the crest."""
    return await page.evaluate("""game => {
      const table = [...document.querySelectorAll('#play > div')].find(el => el.shadowRoot?.querySelector('header'))?.shadowRoot;
      if (table) {
        const heading = table.querySelector('h1').getBoundingClientRect();
        const buttons = ['#menu', '#sound'].map(id => table.querySelector(id).getBoundingClientRect());
        return buttons.some(b => Math.abs(b.top + b.height / 2 - heading.top - heading.height / 2) > 2)
          ? ['Belot title and buttons are not aligned'] : [];
      }
      if (!document.querySelector('#play-controls.adventure')) return [];
      const layer = __PIXI_APP__.stage.getChildByLabel('play-controls', true);
      const logo = layer.getChildByLabel('game-logo', true).getBounds();
      const textY = logo.top + logo.height * (game === 'pinball' ? .654 : .72);
      const errors = [];
      for (const id of ['game-menu', 'mute', 'adventure-pause']) {
        const button = layer.getChildByLabel(id, true);
        if (!button?.visible) continue;
        const b = button.getBounds();
        if (Math.abs(b.top + b.height / 2 - textY) > 2) errors.push(id + ' not aligned with title');
        if (b.left < logo.right && b.right > logo.left) errors.push(id + ' overlaps title');
      }
      return errors;
    }""", game)


async def play(page, errors: list[str], base: str, game: str) -> list[str]:
    """What is wrong with the game (an empty list when nothing is)."""
    rng = random.Random(game)
    problems: list[str] = []
    errors.clear()
    await page.set_viewport_size(PHONE)
    await page.goto(f'{base}play.html?game={game}', wait_until='commit')  # the game says itself when it is ready
    if game == 'tabla':
        await page.get_by_role('button', name='Табла', exact=True).click(timeout=START_MS)
    await page.wait_for_function('() => globalThis.game?.isRunning && !document.body.classList.contains("game-loading")', timeout=START_MS)
    await page.evaluate(HELPERS)
    await page.wait_for_timeout(800)

    problems += await check_header(page, game)
    problems += await open_menu(page)

    tapped = 0
    await page.evaluate('() => __play.listen()')
    for _ in range(TAPS):
        targets = await page.evaluate('() => __play.targets()')
        if targets:
            # a board is one big part, a button a small one: the bigger, the more often
            box = rng.choices(targets, [(t['w'] * t['h']) ** 0.5 for t in targets])[0]
            await page.touchscreen.tap(box['x'] + rng.uniform(-0.4, 0.4) * box['w'], box['y'] + rng.uniform(-0.4, 0.4) * box['h'])
            tapped += 1
        await page.wait_for_timeout(250)
    for _ in range(SWIPES):  # a kick, a throw, a dragged piece
        only = SWIPE_FROM.get(game)
        targets = [await page.evaluate('(name) => __play.labelled(name)', only)] if only else await page.evaluate('() => __play.targets()')
        if targets and targets[0]:
            await swipe(page, rng, rng.choices(targets, [(t['w'] * t['h']) ** 0.5 for t in targets])[0])
    if not tapped:
        problems.append('nothing to tap')
    elif not await page.evaluate('() => __play.heard()'):
        problems.append(f'{tapped} taps and the swipes changed nothing')

    problems += [f'cut text: {text}' for text in (await page.evaluate('() => __play.cut()'))[:3]]

    picture = await page.screenshot(path=str(shot_path(f'play-{game}')))
    colours = await page.evaluate(COLOURS, base64.b64encode(picture).decode())
    if colours < MIN_COLOURS:
        problems.append(f'an empty picture ({colours} colours)')

    await page.set_viewport_size({'width': PHONE['height'], 'height': PHONE['width']})
    await page.wait_for_timeout(400)
    await page.set_viewport_size(PHONE)
    await page.wait_for_timeout(200)
    if not await page.evaluate('() => globalThis.game?.isRunning'):
        problems.append('the game stopped')
    return problems + errors[:3]


async def swipe(page, rng: random.Random, box: dict) -> None:
    """Draws a finger over the part, mostly upwards, a third of a screen long."""
    x, y = box['x'] + rng.uniform(-0.3, 0.3) * box['w'], box['y'] + rng.uniform(0, 0.4) * box['h']
    to_x, to_y = x + rng.uniform(-120, 120), y - rng.uniform(40, 280)
    await page.mouse.move(x, y)
    await page.mouse.down()
    for step in range(1, 6):
        await page.mouse.move(x + (to_x - x) * step / 5, y + (to_y - y) * step / 5)
        await page.wait_for_timeout(16)
    await page.mouse.up()
    await page.wait_for_timeout(300)


async def open_menu(page) -> list[str]:
    """Opens the menu with the page's button and closes it with its own."""
    button = await page.evaluate('() => __play.menu()')
    if not button:
        return ['no menu button']
    await page.touchscreen.tap(button['x'], button['y'])
    back = await until(page, True)
    if not back:
        return ['the menu did not open']
    await page.wait_for_timeout(400)  # it slides in
    # Belot's own table is HTML: its menu gets the page's items separately from the menus of the scene.
    panel = page.locator('main.bidding ~ dialog #panel, #modal[open] #panel')
    if await panel.count() and not await panel.get_by_text('Сподели за гледане').count():
        return ['„Сподели за гледане“ is missing in the menu']
    back = await page.evaluate(BACK) or back
    await page.touchscreen.tap(back['x'], back['y'])
    return ['the menu did not close'] if await until(page, False) else []


async def until(page, shown: bool):
    """Waits up to 6 seconds for the menu's last button to show (or to go); gives where it is, or None."""
    back = None
    for _ in range(40):
        back = await page.evaluate(BACK)
        if bool(back) == shown:
            break
        await page.wait_for_timeout(150)
    return back


async def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument('games', nargs='*')
    parser.add_argument('--shard', default='1/1')
    args = parser.parse_args()
    number, of = (int(v) for v in args.shard.split('/'))
    known = [gid for gid, _, _ in game_pages()]
    unknown = [g for g in args.games if g not in known]
    if unknown:
        raise SystemExit(f'✗ no such game: {", ".join(unknown)}')
    games = args.games or known[number - 1::of]
    base = serve()
    failed = 0
    async with async_playwright() as playwright:
        browser, page, errors = await open_phone(playwright, scale=1)
        for game in games:
            started = time.monotonic()
            problems: list[str] = []
            for attempt in (1, 2):
                try:
                    problems = await play(page, errors, base, game)
                except Exception as error:  # noqa: BLE001 – a game that does not start is a result, not the end of the test
                    problems = [f'{type(error).__name__}: {str(error).splitlines()[0]}', *errors[:3]]
                if not problems:
                    break
                await browser.close()
                browser, page, errors = await open_phone(playwright, scale=1)
            took = f'{time.monotonic() - started:.0f} s'
            if problems:
                failed += 1
                print(f'✗ {game} ({took}): ' + '; '.join(problems), flush=True)
            else:
                print(f'✓ {game} ({took}{", second try" if attempt == 2 else ""})', flush=True)
        await browser.close()
    print(f'{"✗" if failed else "✓"} play: {len(games) - failed}/{len(games)} games · screenshots in tools/check/.shots')
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(asyncio.run(main()))
