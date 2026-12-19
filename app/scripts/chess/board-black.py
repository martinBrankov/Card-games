"""The chess board as the player with the black pieces sees it (online chess: black at the bottom).

The squares need no change: the corner square at the bottom left is dark from both sides (a1 for white, h8 for
black). Only the coordinates on the frame are read the other way: the files h … a from the left, the ranks 1 … 8
from the top. Each label is a tile of GPT's own board picture (one square wide, as deep as the frame); the tiles
are put back in the reverse order, nothing is drawn.

usage: python3 -I board-black.py <board@2x.webp> <board-black@2x.webp>"""
import sys
from PIL import Image

src, dst = sys.argv[1], sys.argv[2]
board = Image.open(src).convert('RGBA')
out = board.copy()
size = board.width
# The squares inside the picture (ChessFactory BOARD_INNER: x 74, y 71, 1108 px of 1254).
left, top, inner = round(74 / 1254 * size), round(71 / 1254 * size), round(1108 / 1254 * size)
step = inner / 8
right, bottom = left + inner, top + inner

for i in range(8):
    # files along the top and bottom frame: column i gets the label of column 7 - i
    x0, x1 = round(left + i * step), round(left + (i + 1) * step)
    s0, s1 = round(left + (7 - i) * step), round(left + (8 - i) * step)
    for y0, y1 in ((0, top), (bottom, size)):
        out.paste(board.crop((s0, y0, s0 + (x1 - x0), y1)), (x0, y0))
    # ranks along the left and right frame: row i gets the label of row 7 - i
    y0, y1 = round(top + i * step), round(top + (i + 1) * step)
    s0 = round(top + (7 - i) * step)
    for xa, xb in ((0, left), (right, size)):
        out.paste(board.crop((xa, s0, xb, s0 + (y1 - y0))), (xa, y0))

out.save(dst, 'WEBP', quality=92)
print(f'{dst}: {out.width} x {out.height}')
