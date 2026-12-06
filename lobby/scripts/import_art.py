"""
Brings Martin's pictures into the lobby: banners and game logos from GPT, as WebP in lobby/banners/.

    python3 -I lobby/scripts/import_art.py banner <picture> <game id> <wide|tall|square>
    python3 -I lobby/scripts/import_art.py logo   <picture> <game id>

banner – full size (GPT: 1536 × 1024 or 1024 × 1536), RGB, quality 84 → <game>-<kind>.webp; warns when the
         picture's shape does not fit the kind (3:2, 2:3, 1:1).
logo   – a picture with real transparency (a crest with the name); cut to what is visible (alpha > 6,
         plus a few px for the glow), at most 960 px wide, transparency kept → <game>-logo.webp.
The build finds them by name (lobby/build.mjs). Run with `python3 -I` on files from outside.
"""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image

BANNERS = Path(__file__).resolve().parent.parent / 'banners'
ASPECT = {'wide': 3 / 2, 'tall': 2 / 3, 'square': 1}
LOGO_MAX_WIDTH = 960
LOGO_MARGIN = 8


def banner(src: Path, game: str, kind: str) -> Path:
    image = Image.open(src).convert('RGB')
    aspect = image.width / image.height
    if abs(aspect / ASPECT[kind] - 1) > 0.12:
        print(f'  ! {src.name}: {image.width} x {image.height} is not {kind} ({ASPECT[kind]:.2f})')
    out = BANNERS / f'{game}-{kind}.webp'
    image.save(out, 'WEBP', quality=84, method=6)
    return out


def logo(src: Path, game: str) -> Path:
    image = Image.open(src).convert('RGBA')
    alpha = np.asarray(image)[:, :, 3]
    ys, xs = np.nonzero(alpha > 6)
    if not len(xs):
        raise SystemExit(f'{src.name}: no visible pixels (no transparency?)')
    box = (max(0, xs.min() - LOGO_MARGIN), max(0, ys.min() - LOGO_MARGIN), min(image.width, xs.max() + 1 + LOGO_MARGIN), min(image.height, ys.max() + 1 + LOGO_MARGIN))
    image = image.crop(box)
    if image.width > LOGO_MAX_WIDTH:
        image = image.resize((LOGO_MAX_WIDTH, round(image.height * LOGO_MAX_WIDTH / image.width)), Image.LANCZOS)
    out = BANNERS / f'{game}-logo.webp'
    image.save(out, 'WEBP', quality=88, method=6)
    return out


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument('what', choices=['banner', 'logo'])
    parser.add_argument('picture', type=Path)
    parser.add_argument('game')
    parser.add_argument('kind', nargs='?', choices=list(ASPECT))
    args = parser.parse_args()
    if args.what == 'banner':
        if not args.kind:
            raise SystemExit('banner needs a kind: wide, tall or square')
        out = banner(args.picture, args.game, args.kind)
    else:
        out = logo(args.picture, args.game)
    with Image.open(out) as done:
        print(f'  {out.name}: {done.width} x {done.height}, {out.stat().st_size // 1024} KB')


if __name__ == '__main__':
    main()
