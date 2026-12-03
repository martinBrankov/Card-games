"""Landscape (desktop) versions of the gold table: the GPT board and its wooden surround turned 90°.

    python3 -I scripts/build-gold-wide.py        (from app/)

Writes public/asset-packs/gold/board-wide@2x.webp and surround-wide.webp (roles boardWide / surroundWide).
"""
from pathlib import Path

from PIL import Image

PACK = Path(__file__).resolve().parent.parent / 'public' / 'asset-packs' / 'gold'
FILES = {'board@2x.webp': 'board-wide@2x.webp', 'surround.webp': 'surround-wide.webp'}

for source, target in FILES.items():
    picture = Image.open(PACK / source)
    wide = picture.transpose(Image.Transpose.ROTATE_90)
    wide.save(PACK / target, 'WEBP', quality=90, method=6, lossless=False)
    print(f'{target}: {wide.size[0]} × {wide.size[1]}')
