"""
Makes the inside of a framed button / plate picture even from left to right, so it 9-slices cleanly.

The GPT buttons and plates are lit unevenly near their ends, and the plates came with words on them
(“НИЕ 72 : 58 ТЕ”, “Вие”). This keeps the frame and gives every row of the inside one colour, the
median of that row (words are thin, so they don't count), so only the top-to-bottom shading stays.

Usage:  python3 scripts/flatten-plate.py <picture> <inset px> <inner corner radius px> [output]
        (without an output the picture is rewritten in place; output is WebP)

The belot-gold pictures were made with:
    button-dark@2x.webp, button-gold@2x.webp     inset 24, radius 32 (in place)
    label@2x.webp       from extras/hud/player-label.webp        inset 26, radius 40
    scoreboard@2x.webp  from extras/hud/scoreboard-example.webp  inset 26, radius 26
"""
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter


def flatten(source: str, inset: int, radius: int, output: str) -> None:
    a = np.array(Image.open(source).convert('RGBA')).astype(float)
    h, w = a.shape[:2]
    alpha = a[..., 3]
    rows = np.where(alpha.max(1) > 20)[0]
    cols = np.where(alpha.max(0) > 20)[0]
    box = (cols.min() + inset, rows.min() + inset, cols.max() - inset, rows.max() - inset)
    # the inside of the frame, soft at its border
    mask = Image.new('L', (w, h), 0)
    ImageDraw.Draw(mask).rounded_rectangle(box, radius, fill=255)
    m = np.array(mask.filter(ImageFilter.GaussianBlur(1.2))).astype(float) / 255
    inside = m > 0.99
    row_colour = np.zeros((h, 1, 3))
    filled = [y for y in range(h) if inside[y].any()]
    for y in filled:
        row_colour[y, 0] = np.median(a[y, inside[y], :3], axis=0)
    # the soft edge of the mask reaches a row or two further: give those rows the nearest colour
    for y in range(h):
        if y < filled[0]:
            row_colour[y] = row_colour[filled[0]]
        elif y > filled[-1]:
            row_colour[y] = row_colour[filled[-1]]
    m = m[..., None]
    a[..., :3] = a[..., :3] * (1 - m) + row_colour * m
    Image.fromarray(a.clip(0, 255).astype('uint8'), 'RGBA').save(output, 'WEBP', quality=92, method=6)


if __name__ == '__main__':
    src, inset, radius = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
    flatten(src, inset, radius, sys.argv[4] if len(sys.argv) > 4 else src)
