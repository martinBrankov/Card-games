"""
Small copies of the lobby's pictures for the banners on a phone: lobby/banners/small/<same name>.

    python3 lobby/scripts/small.py        # writes the missing / older ones, removes copies whose original is gone

Every `<id>-<wide|tall|square|panorama|tower|logo|front>.webp` of lobby/banners gets a copy at half its width
and height (a quarter of the pixels: four times faster to decode, a quarter of the memory). The
section backgrounds (`section-…`) fill the whole screen and keep only their full size. The lobby picks
the small copy when it is sharp enough for the tile (`pictureUrl` in src/model/banners.ts).
Then the blurred previews (blur.py → lobby/data/blur.json).
"""
import sys
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))  # not there with `python3 -I`
import blur  # noqa: E402

BANNERS = Path(__file__).resolve().parent.parent / 'banners'
SMALL = BANNERS / 'small'
KINDS = ('wide', 'tall', 'square', 'panorama', 'tower', 'logo', 'front')
QUALITY = 80


def wanted(path: Path) -> bool:
    stem = path.stem
    return path.suffix.lower() == '.webp' and not stem.startswith('section-') and stem.rsplit('-', 1)[-1] in KINDS


def main() -> None:
    SMALL.mkdir(exist_ok=True)
    originals = {p.name: p for p in BANNERS.iterdir() if p.is_file() and wanted(p)}
    made = 0
    for name, original in sorted(originals.items()):
        copy = SMALL / name
        if copy.exists() and copy.stat().st_mtime >= original.stat().st_mtime:
            continue
        with Image.open(original) as image:
            image.load()
            small = image.resize((max(1, image.width // 2), max(1, image.height // 2)), Image.LANCZOS)
            small.save(copy, 'WEBP', quality=QUALITY, method=6, **({'exact': True} if small.mode == 'RGBA' else {}))
        made += 1
    gone = [p for p in SMALL.iterdir() if p.is_file() and p.name not in originals]
    for p in gone:
        p.unlink()
    print(f'small copies: {made} written, {len(gone)} removed, {len(originals)} in all')
    blur.main()


if __name__ == '__main__':
    main()
