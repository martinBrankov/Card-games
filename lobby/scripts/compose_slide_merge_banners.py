"""
Stand-in lobby banners for „Плъзни и слей“, put together from the game's own pictures in the gold pack:
the vault background (Claude's placeholder), the walnut tray with velvet places (placeholder) and the
eleven treasures of „Сливане“ (GPT's, the medallion Claude's) – a 3 × 3 corner of the board with the
big treasures, two coins sliding together with a glow. The bottom kept dark for the name; no logo: the
lobby writes the name until GPT's title plate comes (`docs/gpt-assets/puzzles.md`).

    python3 -I lobby/scripts/compose_slide_merge_banners.py      (then python3 -I lobby/scripts/small.py)

Writes lobby/banners/slide-merge-{wide,panorama,square,tall,tower}.webp. A real GPT banner replaces a
file by the same name (`import_art.py banner …`); then this script is no longer needed.
"""
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
GOLD = ROOT / 'app' / 'public' / 'asset-packs' / 'gold' / 'games'
BANNERS = ROOT / 'lobby' / 'banners'
SIZES = {'wide': (1536, 1024), 'panorama': (2048, 1024), 'square': (1024, 1024), 'tall': (1024, 1536), 'tower': (1024, 2048)}
# the board in the middle: the treasures (levels) on a 3 × 3 corner, 0 = empty
BOARD = [[11, 10, 9], [6, 7, 8], [3, 0, 2]]


def art(game: str, name: str) -> Image.Image:
    return Image.open(GOLD / game / f'{name}@2x.webp').convert('RGBA')


def scaled(im: Image.Image, w: float, h: float | None = None) -> Image.Image:
    return im.resize((max(1, round(w)), max(1, round(h if h is not None else im.height * w / im.width))), Image.LANCZOS)


def put(canvas: Image.Image, im: Image.Image, cx: float, cy: float) -> None:
    canvas.alpha_composite(im, (round(cx - im.width / 2), round(cy - im.height / 2)))


def glow(size: int, color=(255, 214, 140), strength=0.8) -> Image.Image:
    y, x = np.mgrid[0:size, 0:size]
    d = np.sqrt((x - size / 2) ** 2 + (y - size / 2) ** 2) / (size / 2)
    out = np.zeros((size, size, 4), np.uint8)
    out[..., 0], out[..., 1], out[..., 2] = color
    out[..., 3] = (np.clip(1 - d, 0, 1) ** 2 * 255 * strength).astype(np.uint8)
    return Image.fromarray(out, 'RGBA')


def hero() -> Image.Image:
    """The tray with nine places and the treasures, and two copper coins sliding into one."""
    n = 1000
    tray = scaled(art('slide-merge', 'tray'), n, n)
    cell = art('slide-merge', 'cell')
    inner = n * 0.88
    gap = inner * 0.035
    tile = (inner - 2 * gap) / 3
    x0 = n * 0.06
    for r, row in enumerate(BOARD):
        for c, level in enumerate(row):
            cx = x0 + c * (tile + gap) + tile / 2
            cy = x0 + r * (tile + gap) + tile / 2
            put(tray, scaled(cell, tile, tile), cx, cy)
            if level:
                shadow = Image.new('RGBA', (round(tile), round(tile)), (0, 0, 0, 0))
                ImageDraw.Draw(shadow).ellipse((tile * 0.16, tile * 0.78, tile * 0.84, tile * 0.94), fill=(0, 0, 0, 110))
                put(tray, shadow.filter(ImageFilter.GaussianBlur(6)), cx, cy)
                put(tray, scaled(art('merge', f'item-{level}'), tile * 0.86), cx, cy)
    # the empty place: two coins meeting in it, a glow and motion streaks
    cx = x0 + 1 * (tile + gap) + tile / 2
    cy = x0 + 2 * (tile + gap) + tile / 2
    put(tray, glow(round(tile * 1.5), strength=0.9), cx, cy)
    coin = scaled(art('merge', 'item-1'), tile * 0.7)
    streak = Image.new('RGBA', tray.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(streak)
    for k in range(4):
        y = cy - tile * 0.2 + k * tile * 0.13
        d.line((cx - tile * 0.95, y, cx - tile * 0.45, y), fill=(255, 226, 160, 120), width=7)
        d.line((cx + tile * 0.45, y, cx + tile * 0.95, y), fill=(255, 226, 160, 120), width=7)
    tray.alpha_composite(streak.filter(ImageFilter.GaussianBlur(3)))
    put(tray, coin, cx - tile * 0.26, cy)
    put(tray, coin, cx + tile * 0.26, cy)
    return tray


def backdrop(w: int, h: int) -> Image.Image:
    bg = art('slide-merge', 'background').convert('RGB')
    k = max(w / bg.width, h / bg.height)
    bg = bg.resize((round(bg.width * k), round(bg.height * k)), Image.LANCZOS)
    top = (bg.height - h) // 2
    left = (bg.width - w) // 2
    arr = np.array(bg.crop((left, top, left + w, top + h)), float) * 1.35
    return Image.fromarray(arr.clip(0, 255).astype('uint8')).convert('RGBA')


def shade(w: int, h: int) -> Image.Image:
    """A vignette and the dark bottom (the name is written there)."""
    y, x = np.mgrid[0:h, 0:w]
    v = np.clip(np.sqrt(((x - w / 2) / (w / 2)) ** 2 + ((y - h / 2) / (h / 2)) ** 2) - 0.55, 0, 1) * 0.7
    bottom = np.clip((y / h - 0.7) / 0.3, 0, 1) * 0.6
    out = np.zeros((h, w, 4), np.uint8)
    out[..., 3] = (np.clip(v + bottom, 0, 0.85) * 255).astype(np.uint8)
    return Image.fromarray(out, 'RGBA')


def banner(board: Image.Image, kind: str) -> Image.Image:
    w, h = SIZES[kind]
    canvas = backdrop(w, h)
    share = {'wide': 0.74, 'panorama': 0.72, 'square': 0.74, 'tall': 0.84, 'tower': 0.84}[kind]
    side = min(w, h) * share
    cy = h * (0.44 if kind in ('wide', 'panorama', 'square') else 0.42)
    put(canvas, glow(round(side * 1.6), strength=0.35), w / 2, cy)
    tilted = scaled(board, side).rotate(-4, expand=True, resample=Image.BICUBIC)
    put(canvas, tilted, w / 2, cy)
    # loose treasures around the board on the wide shapes
    if w > h:
        for level, fx, fy, size in ((5, 0.14, 0.3, 0.17), (4, 0.86, 0.62, 0.15), (2, 0.1, 0.7, 0.12), (3, 0.9, 0.24, 0.13)):
            put(canvas, scaled(art('merge', f'item-{level}'), h * size), w * fx, h * fy)
    canvas.alpha_composite(shade(w, h))
    return canvas.convert('RGB')


def main() -> None:
    board = hero()
    for kind in SIZES:
        banner(board, kind).save(BANNERS / f'slide-merge-{kind}.webp', 'WEBP', quality=84, method=6)
    print('✓ slide-merge: 5 banners')


if __name__ == '__main__':
    main()
