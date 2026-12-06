"""
Scroll speed of the built lobby (lobby/.site, `node lobby/check.mjs` first): opens it as a phone
(390 x 844, 3x), slows the CPU down 4x (≈ a mid-range phone), scrolls „Всички“ from the top to 80 %
of its height in 5 s and prints the frame times and the main thread's time.

    python3 lobby/perf.py                      # as it is
    python3 lobby/perf.py base nocanvas        # several runs: base + switched-off parts, to compare

Variants switch parts off with CSS: nocanvas (gold dust), noscenes (kind backgrounds), pauseall (every
animation). A good result on a PC: average ≈ 25 ms, almost no frames over 50 ms.
"""
import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import shot  # noqa: E402  (serves lobby/.site, adds app/tools/check to the path)
from browser import chrome_path  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402

CSS = {
    'nocanvas': '.backdrop{display:none!important}',
    'noscenes': '.kind-backdrop{display:none!important}',
    'pauseall': '*,*::before,*::after{animation-play-state:paused!important}',
}
MEASURE = """async (ms) => {
  const total = document.documentElement.scrollHeight - innerHeight;
  const frames = []; let last = performance.now(); const start = last;
  await new Promise((done) => { const tick = (now) => { frames.push(now - last); last = now; const k = (now - start) / ms; scrollTo(0, Math.min(1, k) * total * 0.8); if (k < 1) requestAnimationFrame(tick); else done(); }; requestAnimationFrame(tick); });
  frames.shift(); frames.sort((a, b) => a - b);
  const avg = frames.reduce((a, b) => a + b, 0) / frames.length;
  return { frames: frames.length, avg: +avg.toFixed(1), p95: +frames[Math.floor(frames.length * 0.95)].toFixed(1), long: frames.filter((f) => f > 50).length };
}"""


async def run(playwright, base: str, variant: str) -> None:
    browser = await playwright.chromium.launch(executable_path=chrome_path(), args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
    context = await browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=3, is_mobile=True, has_touch=True)
    page = await context.new_page()
    cdp = await context.new_cdp_session(page)
    await page.goto(base + 'index.html', wait_until='networkidle')
    for part in variant.split('+'):
        if part in CSS:
            await page.add_style_tag(content=CSS[part])
    await page.wait_for_timeout(2500)
    await cdp.send('Performance.enable')
    await cdp.send('Emulation.setCPUThrottlingRate', {'rate': 4})
    metrics = lambda result: {m['name']: m['value'] for m in result['metrics']}  # noqa: E731
    before = metrics(await cdp.send('Performance.getMetrics'))
    r = await page.evaluate(MEASURE, 5000)
    after = metrics(await cdp.send('Performance.getMetrics'))
    ms = {k: round((after[k] - before[k]) * 1000) for k in ('TaskDuration', 'RecalcStyleDuration', 'LayoutDuration')}
    print(f'{variant:22s} frames {r["frames"]:4d}  avg {r["avg"]:5.1f} ms  p95 {r["p95"]:5.1f} ms  >50 ms {r["long"]:3d}'
          f'  | main thread {ms["TaskDuration"]} ms (style {ms["RecalcStyleDuration"]}, layout {ms["LayoutDuration"]})', flush=True)
    await browser.close()


async def main() -> None:
    base = shot.serve()
    async with async_playwright() as playwright:
        for variant in sys.argv[1:] or ['base']:
            await run(playwright, base, variant)


if __name__ == '__main__':
    asyncio.run(main())
