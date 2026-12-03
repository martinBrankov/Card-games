"""
The reference picture of the mahjong pack: the real game at 390 × 844 (@2x = 780 × 1688 px) after a few pairs
were taken (with the game's own hints), saved as extras/screen-reference@2x.png.

    python3 app/scripts/mahjong/reference.py [pairs] [out.png]
"""
import asyncio
import sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools' / 'check'))
from playwright.async_api import async_playwright
from browser import open_phone, serve, tap

HINT = """() => {
  const app = globalThis.__PIXI_APP__;
  const r = app.canvas.getBoundingClientRect();
  const find = (c) => { if (c.hinted && c.views) return c; for (const k of c.children ?? []) { const f = find(k); if (f) return f; } return null; };
  const board = find(app.stage);
  if (!board) return null;
  return board.hinted.map((id) => { const b = board.views.get(id).face.getBounds(); return [r.left + b.x + b.width / 2, r.top + b.y + b.height / 2, 0]; });
}"""

async def main(moves, out):
    base = serve()
    async with async_playwright() as p:
        browser, page, errors = await open_phone(p)
        await page.goto(base + 'play.html?game=mahjong')
        await page.wait_for_timeout(3500)
        done = 0
        for _ in range(moves * 2):
            await tap(page, 'text:ПОДСКАЗКА')
            await page.wait_for_timeout(400)
            bs = await page.evaluate(HINT)
            if not bs or len(bs) < 2:
                continue
            for x, y, _ in bs[:2]:
                await page.touchscreen.tap(x, y)
                await page.wait_for_timeout(500)
            done += 1
            await page.wait_for_timeout(700)
            if done >= moves:
                break
        await page.wait_for_timeout(1500)
        await page.screenshot(path=out)
        print('pairs', done, 'errors', errors)
        await browser.close()

if __name__ == '__main__':
    moves = int(sys.argv[1]) if len(sys.argv) > 1 else 9
    out = sys.argv[2] if len(sys.argv) > 2 else str(ROOT / 'public' / 'asset-packs' / 'mahjong' / 'extras' / 'screen-reference@2x.png')
    asyncio.run(main(moves, out))
