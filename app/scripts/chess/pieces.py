"""Chess pieces to the pack: each cleaned cutout trimmed and placed on a square canvas, all at the
same scale, centred and standing on the same line. usage: python3 -I pieces.py <clean dir> <out dir> <canvas px>"""
import sys
import numpy as np
from PIL import Image
src, dst, size = sys.argv[1], sys.argv[2], int(sys.argv[3])
NAMES = {'white_king': 'wK', 'white_queen': 'wQ', 'white_rook': 'wR', 'white_bishop': 'wB', 'white_knight': 'wN', 'white_pawn': 'wP',
         'black_king': 'bK', 'black_queen': 'bQ', 'black_rook': 'bR', 'black_bishop': 'bB', 'black_knight': 'bN', 'black_pawn': 'bP'}
crops = {}
for name in NAMES:
    a = Image.open(f'{src}/{name}.png').convert('RGBA')
    al = np.array(a)[..., 3]
    ys, xs = np.where(al > 25)
    crops[name] = a.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
tallest = max(c.height for c in crops.values())
scale = (size * 0.86) / tallest          # the king fills 86 % of the square
base = round(size * 0.94)                # every piece stands on this line
for name, crop in crops.items():
    c = crop.resize((round(crop.width * scale), round(crop.height * scale)), Image.LANCZOS)
    canvas = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    canvas.alpha_composite(c, ((size - c.width) // 2, base - c.height))
    canvas.save(f'{dst}/{NAMES[name]}@2x.webp', 'WEBP', quality=92)
    print(NAMES[name], crop.size, '→', c.size)
