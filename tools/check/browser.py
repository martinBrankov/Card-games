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
import threading
from pathlib import Path

CHECK = Path(__file__).resolve().parent
SITE = CHECK / '.site'
SHOTS = CHECK / '.shots'
PHONE = {'width': 390, 'height': 844}


class _Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def serve(port: int = 0) -> str:
    """Serves .site in the background; returns its base URL."""
    if not (SITE / 'index.html').exists():
        raise SystemExit('No site: run `node tools/check/build.mjs` first.')
    server = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(_Quiet, directory=str(SITE)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return f'http://127.0.0.1:{server.server_address[1]}/'


def chrome_path() -> str | None:
    for path in (os.environ.get('CHROME'), '/usr/bin/google-chrome', shutil.which('google-chrome'), shutil.which('chromium'), shutil.which('chromium-browser')):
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


def shot_path(name: str) -> Path:
    SHOTS.mkdir(exist_ok=True)
    return SHOTS / f'{name}.png'
