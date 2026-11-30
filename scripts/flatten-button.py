"""
Makes the inside of a framed button picture even from left to right, so it 9-slices cleanly.

The GPT buttons are lit unevenly near their ends (and the words that were on them were
painted over), which shows as light / dark bands when the middle is stretched. This keeps
the frame and gives every row of the inside the colour of the button's centre, so only the
top-to-bottom shading stays.

Usage:  python3 scripts/flatten-button.py <picture.webp> [inset px] [corner radius px]
        (the picture is rewritten in place)
"""
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter


def flatten(path: str, inset: int = 24, radius: int = 32) -> None:
    img = Image.open(path).convert('RGBA')
    a = np.array(img).astype(float)
    h, w = a.shape[:2]
    alpha = a[..., 3]
    rows = np.where(alpha.max(1) > 20)[0]
    top, bottom = rows.min(), rows.max()
    # inside of the frame: a rounded rectangle a little inside the inner edge, soft at its border
    mask = Image.new('L', (w, h), 0)
    ImageDraw.Draw(mask).rounded_rectangle((inset, top + inset - 8, w - 1 - inset, bottom - inset + 6), radius, fill=255)
    m = np.array(mask.filter(ImageFilter.GaussianBlur(1.2))).astype(float)[..., None] / 255
    centre = a[:, w // 2 - 30:w // 2 + 30, :3]
    row_colour = np.median(centre, axis=1)[:, None, :]
    a[..., :3] = a[..., :3] * (1 - m) + row_colour * m
    Image.fromarray(a.clip(0, 255).astype('uint8'), 'RGBA').save(path, 'WEBP', quality=92, method=6)


if __name__ == '__main__':
    flatten(sys.argv[1], *(int(v) for v in sys.argv[2:4]))
