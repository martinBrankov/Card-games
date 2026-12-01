"""Tabla board: the clean board of the design (board_clean_alternative, landscape, with trays for
borne-off checkers) without its trays, so the points get the width on a phone: the outer frame
(x 0–22 and 859–881) is joined to the inside (x 100–803).
usage: python3 -I board.py <board_clean_alternative.png> <out>"""
import sys
from PIL import Image
src = Image.open(sys.argv[1]).convert('RGBA')
h = src.height
parts = [src.crop((0, 0, 22, h)), src.crop((100, 0, 803, h)), src.crop((859, 0, 881, h))]
out = Image.new('RGBA', (sum(p.width for p in parts), h))
x = 0
for p in parts:
    out.paste(p, (x, 0))
    x += p.width
out.save(sys.argv[2])
print(out.size)
