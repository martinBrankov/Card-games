"""
Stand-in lobby pictures for the three games for small children (Двойки, Форми, Балони), put together
from the games' own placeholder pictures in the gold pack (`app/public/asset-packs/gold/games/<game>/`,
Claude's until GPT draws them – `docs/gpt-assets/kids.md`): the game's background, a warm glow and the
game's scene in the middle (cards with animals, the board with shapes, a bunch of balloons); the bottom
kept dark for the name. Also the background of the lobby's „Деца“ section. No logo: the lobby writes the
name until GPT's title plate comes.

    python3 -I lobby/scripts/compose_kids_banners.py      (then python3 -I lobby/scripts/small.py)

Writes lobby/banners/<id>-{wide,panorama,square,tall,tower}.webp and section-kids-panorama.webp. A real
GPT banner replaces a file by the same name (`import_art.py banner …`); then leave that game out of here.
"""
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
PACK = ROOT / 'app' / 'public' / 'asset-packs' / 'gold' / 'games'
BANNERS = ROOT / 'lobby' / 'banners'
SIZES = {'wide': (1536, 1024), 'panorama': (2048, 1024), 'square': (1024, 1024), 'tall': (1024, 1536), 'tower': (1024, 2048)}
BALLOONS = ('red', 'yellow', 'green', 'blue', 'purple', 'orange')


def art(game: str, name: str) -> Image.Image:
    return Image.open(PACK / game / f'{name}@2x.webp').convert('RGBA')


def scaled(im: Image.Image, w: float, h: float | None = None) -> Image.Image:
    return im.resize((max(1, round(w)), max(1, round(h if h is not None else im.height * w / im.width))), Image.LANCZOS)


def put(canvas: Image.Image, im: Image.Image, cx: float, cy: float, angle: float = 0) -> None:
    if angle:
        im = im.rotate(-angle, expand=True, resample=Image.BICUBIC)
    canvas.alpha_composite(im, (round(cx - im.width / 2), round(cy - im.height / 2)))


def shadowed(im: Image.Image, blur: int = 14, offset: int = 14) -> Image.Image:
    """The picture with a soft shadow under it (on a larger canvas)."""
    pad = blur * 3
    out = Image.new('RGBA', (im.width + pad * 2, im.height + pad * 2), (0, 0, 0, 0))
    shade = Image.new('RGBA', im.size, (0, 0, 0, 120))
    shade.putalpha(im.getchannel('A').point(lambda a: a * 120 // 255))
    out.alpha_composite(shade, (pad, pad + offset))
    out = out.filter(ImageFilter.GaussianBlur(blur))
    out.alpha_composite(im, (pad, pad))
    return out


# ---------------------------------------------------------------- the scenes (about 1000 px wide)

def pairs() -> Image.Image:
    """Five cards: three animals face up (two lions – a pair), two backs."""
    c = Image.new('RGBA', (1100, 760), (0, 0, 0, 0))
    back, front = art('pairs', 'back'), art('pairs', 'front')

    def card(animal: int | None) -> Image.Image:
        im = scaled(front if animal else back, 300, 300)
        if animal:
            put(im, scaled(art('pairs', f'animal-{animal}'), 250, 250), 150, 150)
        return shadowed(im)

    for animal, x, y, angle in ((None, 190, 430, -14), (3, 360, 330, -6), (8, 550, 300, 0), (8, 740, 330, 6), (None, 910, 430, 14)):
        put(c, card(animal), x, y, angle)
    glow = Image.new('RGBA', c.size, (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse((430, 130, 870, 500), outline=(255, 220, 110, 200), width=14)
    c.alpha_composite(glow.filter(ImageFilter.GaussianBlur(18)))
    return c


def shapes() -> Image.Image:
    """The board with three pieces in their holes, two waiting below, one in the air."""
    c = Image.new('RGBA', (1100, 800), (0, 0, 0, 0))
    board = scaled(art('shapes', 'board'), 900, 625)
    for kind, x, y, filled in (('circle', 0.2, 0.3, True), ('square', 0.5, 0.3, True), ('star', 0.8, 0.3, False), ('triangle', 0.2, 0.72, True), ('heart', 0.5, 0.72, False), ('hexagon', 0.8, 0.72, False)):
        piece = scaled(art('shapes', kind), 170, 170)
        hole = piece.copy()
        hole.putalpha(piece.getchannel('A').point(lambda a: a * 130 // 255))
        black = Image.new('RGBA', piece.size, (40, 24, 12, 0))
        black.putalpha(hole.getchannel('A'))
        put(board, black, x * 900, y * 625)
        if filled:
            put(board, piece, x * 900, y * 625)
    put(c, shadowed(board), 550, 380)
    put(c, shadowed(scaled(art('shapes', 'star'), 190, 190)), 900, 120, -12)
    put(c, shadowed(scaled(art('shapes', 'heart'), 170, 170)), 170, 700, 10)
    return c


def balloons() -> Image.Image:
    """A bunch of balloons rising, one bursting."""
    c = Image.new('RGBA', (1000, 900), (0, 0, 0, 0))
    spots = ((300, 420, -8, 1.0), (500, 330, 0, 1.15), (700, 420, 8, 1.0), (400, 600, -4, 0.9), (620, 600, 5, 0.9), (180, 640, -10, 0.8))
    for (x, y, angle, k), color in zip(spots, BALLOONS):
        put(c, shadowed(scaled(art('balloons', color), 240 * k, 360 * k), 10, 10), x, y, angle)
    burst = Image.new('RGBA', c.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(burst)
    cx, cy = 840, 230
    for k in range(14):
        a = math.tau * k / 14
        d.line((cx + math.cos(a) * 50, cy + math.sin(a) * 50, cx + math.cos(a) * 110, cy + math.sin(a) * 110), fill=(255, 240, 160, 230), width=10)
    for k in range(10):
        a = math.tau * k / 10 + 0.3
        r = 140
        d.ellipse((cx + math.cos(a) * r - 12, cy + math.sin(a) * r - 12, cx + math.cos(a) * r + 12, cy + math.sin(a) * r + 12), fill=(229, 57, 53, 255) if k % 2 else (255, 255, 255, 255))
    c.alpha_composite(burst.filter(ImageFilter.GaussianBlur(1.5)))
    return c


HEROES = {'pairs': pairs, 'shapes': shapes, 'balloons': balloons}


# ---------------------------------------------------------------- the banner

def backdrop(game: str, w: int, h: int) -> Image.Image:
    bg = art(game, 'sky' if game == 'balloons' else 'background').convert('RGB')
    k = max(w / bg.width, h / bg.height)
    bg = bg.resize((round(bg.width * k), round(bg.height * k)), Image.LANCZOS)
    top = (bg.height - h) // 2
    left = (bg.width - w) // 2
    return bg.crop((left, top, left + w, top + h)).filter(ImageFilter.GaussianBlur(4)).convert('RGBA')


def light(w: int, h: int, cx: float, cy: float, r: float, strength=0.35) -> Image.Image:
    y, x = np.mgrid[0:h, 0:w]
    d = np.sqrt(((x - cx) / r) ** 2 + ((y - cy) / r) ** 2)
    out = np.zeros((h, w, 4), np.uint8)
    out[..., 0], out[..., 1], out[..., 2] = (255, 236, 170)
    out[..., 3] = (np.clip(1 - d, 0, 1) ** 2 * 255 * strength).astype(np.uint8)
    return Image.fromarray(out, 'RGBA')


def shade(w: int, h: int) -> Image.Image:
    """A soft vignette and the dark bottom (the name is written there)."""
    y, x = np.mgrid[0:h, 0:w]
    v = np.clip(np.sqrt(((x - w / 2) / (w / 2)) ** 2 + ((y - h / 2) / (h / 2)) ** 2) - 0.6, 0, 1) * 0.5
    bottom = np.clip((y / h - 0.68) / 0.32, 0, 1) * 0.62
    out = np.zeros((h, w, 4), np.uint8)
    out[..., 3] = (np.clip(v + bottom, 0, 0.8) * 255).astype(np.uint8)
    return Image.fromarray(out, 'RGBA')


def banner(game: str, hero: Image.Image, kind: str) -> Image.Image:
    w, h = SIZES[kind]
    canvas = backdrop(game, w, h)
    box_w, box_h = {'wide': (0.86, 0.74), 'panorama': (0.76, 0.78), 'square': (0.94, 0.76), 'tall': (1.0, 0.56), 'tower': (1.0, 0.46)}[kind]
    k = min(w * box_w / hero.width, h * box_h / hero.height)
    im = hero.resize((round(hero.width * k), round(hero.height * k)), Image.LANCZOS)
    cy = h * (0.45 if kind in ('wide', 'panorama', 'square') else 0.42)
    canvas.alpha_composite(light(w, h, w / 2, cy, max(im.width, im.height) * 0.7))
    put(canvas, im, w / 2, cy)
    canvas.alpha_composite(shade(w, h))
    return canvas.convert('RGB')


def section() -> Image.Image:
    """The „Деца“ section's background: a deep evening sky, balloons and animals only in the top corners."""
    w, h = 2048, 1024
    t = np.linspace(0, 1, h)[:, None, None]
    sky = (np.array((28, 52, 92), float) * (1 - t) + np.array((14, 24, 44), float) * t) * np.ones((1, w, 1))
    canvas = Image.fromarray(sky.astype('uint8')).convert('RGBA')
    for (x, y, color, s, a) in ((130, 170, 'red', 1.0, -10), (300, 120, 'yellow', 0.8, 6), (420, 230, 'blue', 0.7, -4), (1920, 160, 'green', 1.0, 10), (1760, 110, 'purple', 0.8, -6), (1640, 240, 'orange', 0.7, 4)):
        b = scaled(art('balloons', color), 200 * s, 300 * s)
        b.putalpha(b.getchannel('A').point(lambda v: v * 200 // 255))
        put(canvas, b, x, y, a)
    for (x, y, n) in ((600, 120, 1), (1450, 120, 7)):
        put(canvas, scaled(art('pairs', f'animal-{n}'), 150, 150), x, y)
    return canvas.convert('RGB')


def main() -> None:
    for game, make in HEROES.items():
        hero = make()
        for kind in SIZES:
            banner(game, hero, kind).save(BANNERS / f'{game}-{kind}.webp', 'WEBP', quality=84, method=6)
        print(f'✓ {game}: 5 banners')
    section().save(BANNERS / 'section-kids-panorama.webp', 'WEBP', quality=80, method=6)
    print('✓ section-kids-panorama')


if __name__ == '__main__':
    main()
