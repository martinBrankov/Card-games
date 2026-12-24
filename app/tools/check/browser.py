"""
Shared helpers for the browser checks: serves tools/check/.site and opens it in headless Chrome
the size of a phone, collecting page errors.

Needs Python Playwright and a Chrome / Chromium (the Claude cloud session has both:
/usr/bin/google-chrome). WebGL runs in software (SwiftShader).
"""
import functools
import http.server
import os
import shutil
import sys
import threading
from pathlib import Path

CHECK = Path(__file__).resolve().parent
# CHECK_SITE=<folder> serves another build, e.g. a Vite `dist` made with `--mode development` (no lobby sign-in).
SITE = Path(os.environ['CHECK_SITE']) if os.environ.get('CHECK_SITE') else CHECK / '.site'
SHOTS = CHECK / '.shots'
PHONE = {'width': 390, 'height': 844}


class _Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class _Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128  # a game asks for many files at once; with the default 5 a busy machine refuses some

    def handle_error(self, request, client_address):
        """The browser drops a download when the page is left: nothing to report."""
        if not isinstance(sys.exc_info()[1], ConnectionError):
            super().handle_error(request, client_address)


def serve(port: int = 0) -> str:
    """Serves .site in the background; returns its base URL."""
    if not (SITE / 'index.html').exists():
        raise SystemExit('No site: run `node tools/check/build.mjs` first.')
    server = _Server(('127.0.0.1', port), functools.partial(_Quiet, directory=str(SITE)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return f'http://127.0.0.1:{server.server_address[1]}/'


def chrome_path() -> str | None:
    windows = 'C:/Program Files/Google/Chrome/Application/chrome.exe'  # a Windows desktop with Chrome installed
    for path in (os.environ.get('CHROME'), '/usr/bin/google-chrome', shutil.which('google-chrome'), shutil.which('chromium'), shutil.which('chromium-browser'), windows):
        if path and Path(path).exists():
            return path
    return None  # Playwright's own Chromium, if installed


async def open_phone(playwright, size=PHONE, scale=2):
    """A phone-sized page; `errors` collects page errors and console errors."""
    browser = await playwright.chromium.launch(executable_path=chrome_path(), args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
    context = await browser.new_context(viewport=size, device_scale_factor=scale, is_mobile=True, has_touch=True)
    page = await context.new_page()
    errors: list[str] = []
    page.on('pageerror', lambda e: errors.append(f'pageerror: {e}'))
    page.on('console', lambda m: errors.append(f'console.{m.type}: {m.text}') if m.type == 'error' else None)
    return browser, page, errors


# Finds a visible display object by its text ("text:ПАС") or label prefix ("label:Hand"; labels are
# "<Kind>:<id>", e.g. "Button:play") through globalThis.__PIXI_APP__ (set by core/Stage.ts) and
# returns the CSS-pixel center of its bounds.
_FIND = """([kind, query]) => {
  const app = globalThis.__PIXI_APP__;
  if (!app) return null;
  const hit = (c) => kind === 'text' ? typeof c.text === 'string' && c.text.trim() === query : typeof c.label === 'string' && c.label.startsWith(query);
  const walk = (c) => {
    if (!c.visible || c.alpha === 0) return null;
    if (hit(c)) return c;
    for (const child of c.children ?? []) { const found = walk(child); if (found) return found; }
    return null;
  };
  const found = walk(app.stage);
  if (!found) return null;
  const b = found.getBounds();
  const r = app.canvas.getBoundingClientRect();
  return { x: r.left + b.x + b.width / 2, y: r.top + b.y + b.height / 2 };
}"""


async def locate(page, spec: str):
    """`x,y` → those CSS pixels; `text:<text>` / `label:<prefix>` → the center of that Pixi object (or None)."""
    kind, _, query = spec.partition(':')
    if kind in ('text', 'label') and query:
        point = await page.evaluate(_FIND, [kind, query])
        return (point['x'], point['y']) if point else None
    x, y = (float(v) for v in spec.split(','))
    return x, y


async def tap(page, spec: str) -> bool:
    """Taps a point or a Pixi object (see `locate`). False if the object isn't on screen."""
    point = await locate(page, spec)
    if point is None:
        return False
    await page.touchscreen.tap(*point)
    return True


def shot_path(name: str) -> Path:
    SHOTS.mkdir(exist_ok=True)
    return SHOTS / f'{name}.png'
