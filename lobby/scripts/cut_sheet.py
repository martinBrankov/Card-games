"""
Cuts a sheet of banners (GPT sometimes draws several banners in one picture) into one file per game.

    python3 -I lobby/scripts/cut_sheet.py <sheet.png> [--kind wide] [--ids belot,bridge,...] [--scale 2]

The cells are found by the light separator lines between them (rows / columns much brighter than the
pictures); `--grid 7x3` forces equal cells instead. Cells are read left to right, top to bottom and
named by `--ids` – by default the order of the list in lobby/banners/PROMPT.md (1. belot, 2. bridge…).
Each cell loses `--inset` px at its edges (the separator's soft edge), is enlarged `--scale` times
(Lanczos + a light sharpening; the browser's own enlarging is softer) and saved as
lobby/banners/<id>-<kind>.webp.
"""
import argparse
import re
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

LOBBY = Path(__file__).resolve().parent.parent
BANNERS = LOBBY / 'banners'
LIGHT = 150  # mean brightness of a separator row / column (pictures are much darker on average)


def prompt_ids() -> list[str]:
    """The game ids in the order of the numbered list in PROMPT.md."""
    text = (BANNERS / 'PROMPT.md').read_text(encoding='utf-8')
    return re.findall(r'^\d+\. ([a-z0-9-]+) - ', text, flags=re.M)


def spans(light: np.ndarray, size: int) -> list[tuple[int, int]]:
    """[start, end) of the stretches between light lines (longer than 20 px)."""
    edges, start = [], 0
    for i in range(size):
        if light[i]:
            if i > start:
                edges.append((start, i))
            start = i + 1
    if start < size:
        edges.append((start, size))
    return [(a, b) for a, b in edges if b - a > 20]


def cells(image: Image.Image, grid: str | None) -> list[tuple[int, int, int, int]]:
    w, h = image.size
    if grid:
        rows, cols = (int(v) for v in grid.lower().split('x'))
        ys = [(round(r * h / rows), round((r + 1) * h / rows)) for r in range(rows)]
        xs = [(round(c * w / cols), round((c + 1) * w / cols)) for c in range(cols)]
    else:
        grey = np.asarray(image.convert('L'), dtype=float)
        ys = spans(grey.mean(axis=1) > LIGHT, h)
        xs = spans(grey.mean(axis=0) > LIGHT, w)
    return [(x0, y0, x1, y1) for y0, y1 in ys for x0, x1 in xs]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument('sheet')
    parser.add_argument('--kind', default='wide', choices=['wide', 'tall', 'square'])
    parser.add_argument('--ids', help='comma-separated game ids, in reading order (default: PROMPT.md)')
    parser.add_argument('--grid', help='rows x columns of equal cells, e.g. 7x3 (default: find the separators)')
    parser.add_argument('--inset', type=int, default=2)
    parser.add_argument('--scale', type=float, default=2)
    parser.add_argument('--quality', type=int, default=86)
    args = parser.parse_args()

    image = Image.open(args.sheet).convert('RGB')
    ids = args.ids.split(',') if args.ids else prompt_ids()
    boxes = cells(image, args.grid)
    if len(boxes) != len(ids):
        raise SystemExit(f'{len(boxes)} cells found, {len(ids)} ids – pass --grid RxC or --ids')
    for game, (x0, y0, x1, y1) in zip(ids, boxes):
        i = args.inset
        cell = image.crop((x0 + i, y0 + i, x1 - i, y1 - i))
        if args.scale != 1:
            cell = cell.resize((round(cell.width * args.scale), round(cell.height * args.scale)), Image.LANCZOS)
            cell = cell.filter(ImageFilter.UnsharpMask(radius=1.2, percent=60, threshold=2))
        out = BANNERS / f'{game}-{args.kind}.webp'
        cell.save(out, 'WEBP', quality=args.quality, method=6)
        print(f'  {out.name}: {cell.width} x {cell.height}  (from {x0},{y0} {x1 - x0} x {y1 - y0})')


if __name__ == '__main__':
    main()
