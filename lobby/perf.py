"""
Scroll speed of the built lobby (lobby/.site, `node lobby/check.mjs` first): opens it as a phone
(390 x 844, 3x), slows the CPU down 4x (≈ a mid-range phone), scrolls „Всички“ from the top to 80 %
of its height in 5 s and prints the frame times and the main thread's time.

    python3 lobby/perf.py                      # as it is
    python3 lobby/perf.py base nocanvas        # several runs: base + switched-off parts, to compare
    python3 lobby/perf.py --finger             # five drags with a finger (touch events), as on a phone

Variants switch parts off with CSS: nocanvas (gold dust), noscenes (kind backgrounds), noheader (the
header's scenes), pauseall (every animation). A good result on a PC: average ≈ 25–30 ms, few frames over 50 ms; with --finger ≈ 30–35 ms
(the press, the browser's hit tests and the start / end of each drag cost more; `pauseall` ≈ 22 ms is
the floor). The finger run is the one that showed a stutter at the start and the end of every drag.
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
    'noheader': '.mh-stage{display:none!important}',
}
START = """() => { window.__frames = []; let last = performance.now(); const tick = (now) => { window.__frames.push(now - last); last = now; if (!window.__stop) requestAnimationFrame(tick); }; requestAnimationFrame(tick); }"""
STOP = """() => { window.__stop = true; const f = window.__frames.slice(1).sort((a, b) => a - b); const avg = f.reduce((a, b) => a + b, 0) / f.length;
  return { frames: f.length, avg: +avg.toFixed(1), p95: +f[Math.floor(f.length * 0.95)].toFixed(1), long: f.filter((x) => x > 50).length }; }"""
MEASURE = """async (ms) => {
  const total = document.documentElement.scrollHeight - innerHeight;
  const frames = []; let last = performance.now(); const start = last;
  await new Promise((done) => { const tick = (now) => { frames.push(now - last); last = now; const k = (now - start) / ms; scrollTo(0, Math.min(1, k) * total * 0.8); if (k < 1) requestAnimationFrame(tick); else done(); }; requestAnimationFrame(tick); });
  frames.shift(); frames.sort((a, b) => a - b);
  const avg = frames.reduce((a, b) => a + b, 0) / frames.length;
  return { frames: frames.length, avg: +avg.toFixed(1), p95: +frames[Math.floor(frames.length * 0.95)].toFixed(1), long: frames.filter((f) => f > 50).length };
}"""


async def drag(cdp, page) -> None:
    """Five upward drags of 540 px from the lower part of the screen (on banners), half a second apart."""
    for _ in range(5):
        await cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': 200, 'y': 700}]})
        for i in range(1, 19):
            await cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': 200, 'y': 700 - i * 30}]})
            await page.wait_for_timeout(16)
        await cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        await page.wait_for_timeout(500)


async def run(playwright, base: str, variant: str, finger: bool) -> None:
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
    if finger:
        await page.evaluate(START)
        await drag(cdp, page)
        r = await page.evaluate(STOP)
    else:
        r = await page.evaluate(MEASURE, 5000)
    after = metrics(await cdp.send('Performance.getMetrics'))
    ms = {k: round((after[k] - before[k]) * 1000) for k in ('TaskDuration', 'RecalcStyleDuration', 'LayoutDuration')}
    print(f'{variant:22s} frames {r["frames"]:4d}  avg {r["avg"]:5.1f} ms  p95 {r["p95"]:5.1f} ms  >50 ms {r["long"]:3d}'
          f'  | main thread {ms["TaskDuration"]} ms (style {ms["RecalcStyleDuration"]}, layout {ms["LayoutDuration"]})', flush=True)
    await browser.close()


async def main() -> None:
    base = shot.serve()
    async with async_playwright() as playwright:
        finger = '--finger' in sys.argv
        for variant in [a for a in sys.argv[1:] if a != '--finger'] or ['base']:
            await run(playwright, base, variant, finger)


if __name__ == '__main__':
    asyncio.run(main())
