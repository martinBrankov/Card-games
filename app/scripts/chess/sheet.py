"""Chess pieces from Martin's sheet (two rows: white K Q R B N P, black K Q R B N P, transparent
background with red / yellow speckles left by the cut-out). Each piece = one big solid blob; the
speckles around are dropped, then every piece goes on the same square canvas, same scale,
standing on one line.
usage: python3 -I sheet.py <sheet.png> <out dir> <canvas px>"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage

src, dst, size = sys.argv[1], sys.argv[2], int(sys.argv[3])
a = np.array(Image.open(src).convert('RGBA'))
rgb = a[..., :3].astype(int)
alpha = a[..., 3]
# speckles: saturated red / orange / yellow – the pieces are cream, black or dark grey
r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
speck = ((r - b > 90) & ((r - g > 60) | (g - b > 80)))
solid = (alpha > 128) & ~speck
solid = ndimage.binary_opening(solid, iterations=2)
labels, n = ndimage.label(solid)
sizes = ndimage.sum(solid, labels, range(1, n + 1))
pieces = sorted(range(1, n + 1), key=lambda i: -sizes[i - 1])[:12]
boxes = {i: ndimage.find_objects((labels == i).astype(int))[0] for i in pieces}
# two rows, left to right
rows = sorted(pieces, key=lambda i: boxes[i][0].start)
top, bottom = sorted(rows[:6], key=lambda i: boxes[i][1].start), sorted(rows[6:], key=lambda i: boxes[i][1].start)
names = [f'{c}{p}' for c in 'wb' for p in 'KQRBNP']
crops = {}
for name, i in zip(names, top + bottom):
    mask = ndimage.binary_fill_holes(ndimage.binary_dilation(labels == i, iterations=2))
    piece = a.copy()
    piece[..., 3] = np.where(mask & ~speck, alpha, 0)
    ys, xs = boxes[i]
    crops[name] = Image.fromarray(piece).crop((xs.start - 3, ys.start - 3, xs.stop + 3, ys.stop + 3))
tallest = max(c.height for c in crops.values())
scale = (size * 0.88) / tallest
base = round(size * 0.95)
for name, crop in crops.items():
    c = crop.resize((round(crop.width * scale), round(crop.height * scale)), Image.LANCZOS)
    if c.width > size * 0.96:  # wide pieces (the knight) keep their proportions inside the square
        k = size * 0.96 / c.width
        c = c.resize((round(c.width * k), round(c.height * k)), Image.LANCZOS)
    canvas = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    canvas.alpha_composite(c, ((size - c.width) // 2, base - c.height))
    canvas.save(f'{dst}/{name}@2x.webp', 'WEBP', quality=92)
    print(name, crop.size)
