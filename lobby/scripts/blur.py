"""
Blurred previews of the banners (blur-up): lobby/data/blur.json.

    python3 lobby/scripts/blur.py        # called by small.py too; only new / changed pictures are made again

Every `<game>-<wide|tall|square|panorama|tower>` picture of lobby/banners gets a copy of at most 16 px (≈ 90 bytes
of WebP). The build puts them in the page itself, so a tile shows the blurred picture at once and the
real one fades in over it. Format: file name → [first 12 characters of the picture's SHA-256, WebP as base64];
the build leaves out a preview whose picture has changed since, and `node lobby/check.mjs` reports it.
"""
import base64
import hashlib
import io
import json
import re
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

LOBBY = Path(__file__).resolve().parent.parent
BANNERS = LOBBY / 'banners'
OUT = LOBBY / 'data' / 'blur.json'
BANNER = re.compile(r'^(?!section-|header-|lobby-).+-(wide|tall|square|panorama|tower)\.(webp|png|jpe?g|avif)$', re.I)
SIDE = 16
QUALITY = 20
WORKERS = 4


def preview(path: Path) -> str:
    with Image.open(path) as image:
        tiny = image.convert('RGB')
    tiny.thumbnail((SIDE, SIDE), Image.LANCZOS)
    out = io.BytesIO()
    tiny.save(out, 'WEBP', quality=QUALITY, method=6)
    return base64.b64encode(out.getvalue()).decode()


def entry(path: Path, old: list | None) -> list:
    digest = hashlib.sha256(path.read_bytes()).hexdigest()[:12]
    return old if old and old[0] == digest else [digest, preview(path)]


def main() -> None:
    old = json.loads(OUT.read_text('utf-8')) if OUT.exists() else {}
    paths = sorted((p for p in BANNERS.iterdir() if p.is_file() and BANNER.match(p.name)), key=lambda p: p.name)
    with ThreadPoolExecutor(WORKERS) as pool:  # Pillow decodes outside Python's lock
        entries = pool.map(lambda p: entry(p, old.get(p.name)), paths)
        new = {p.name: e for p, e in zip(paths, entries)}
    made = sum(old.get(name) != e for name, e in new.items())
    # one picture per line: readable diffs, few merge conflicts
    lines = ',\n'.join(f'{json.dumps(name)}: {json.dumps(e)}' for name, e in new.items())
    OUT.write_text(f'{{\n{lines}\n}}\n', 'utf-8', newline='\n')
    print(f'blurred previews: {made} written, {len(old.keys() - new.keys())} removed, {len(new)} in all')


if __name__ == '__main__':
    main()
