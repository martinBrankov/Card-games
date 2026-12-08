"""
Stand-in lobby banners for the casino games of December, put together from GPT's own game pictures
(until GPT paints the real ones – `banners/PROMPT.md`, games 40–46): the game's background, a warm glow and
the game's hero objects in the middle (the roulette wheel with its pockets, the slot cabinet with symbols,
the prize wheel, the keno and bingo boards with balls, the scratch ticket with the coin, the planes on
their curve); the bottom kept dark for the name. The logo is the game's GPT title plate.

    python3 -I lobby/scripts/compose_banners.py [game id …]      (then python3 -I lobby/scripts/small.py)

Writes lobby/banners/<id>-{wide,panorama,square,tall,tower,logo}.webp. A real GPT banner replaces a file
by the same name (`import_art.py banner …`); then leave that game out of this script.
"""
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
GPT = ROOT / 'ai-team' / 'data' / 'assets' / 'gpt'
BANNERS = ROOT / 'lobby' / 'banners'
SIZES = {'wide': (1536, 1024), 'panorama': (2048, 1024), 'square': (1024, 1024), 'tall': (1024, 1536), 'tower': (1024, 2048)}
LOGO_MAX_WIDTH = 960
# game id → GPT folder
FOLDERS = {'roulette': 'roulette', 'slots': 'slots', 'wheel-of-fortune': 'wheel-of-fortune', 'keno': 'keno', 'bingo': 'bingo', 'scratch': 'scratch', 'flight': 'plane-multiplayer'}
RED = {1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36}
WHEEL = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26]


def art(game: str, name: str) -> Image.Image:
    return Image.open(GPT / FOLDERS[game] / f'{name}.png').convert('RGBA')


def visible(im: Image.Image) -> Image.Image:
    box = im.getchannel('A').point(lambda a: 255 if a > 16 else 0).getbbox()
    return im.crop(box) if box else im


def fit(im: Image.Image, w: float, h: float) -> Image.Image:
    k = min(w / im.width, h / im.height)
    return im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)


def put(canvas: Image.Image, im: Image.Image, cx: float, cy: float, angle: float = 0) -> None:
    """`im` with its centre at (cx, cy), turned by `angle` degrees."""
    if angle:
        im = im.rotate(angle, resample=Image.BICUBIC, expand=True)
    canvas.alpha_composite(im, (round(cx - im.width / 2), round(cy - im.height / 2)))


def shadowed(hero: Image.Image, blur: int = 22, offset: int = 16, strength: float = 0.7) -> Image.Image:
    """The hero with a soft shadow under it (a bigger canvas)."""
    pad = blur * 3 + offset
    out = Image.new('RGBA', (hero.width + pad * 2, hero.height + pad * 2), (0, 0, 0, 0))
    alpha = hero.getchannel('A').point(lambda a: round(a * strength))
    shadow = Image.new('RGBA', hero.size, (0, 0, 0, 255))
    shadow.putalpha(alpha)
    out.alpha_composite(shadow, (pad, pad + offset))
    out = out.filter(ImageFilter.GaussianBlur(blur))
    out.alpha_composite(hero, (pad, pad))
    return out


# ---------------------------------------------------------------- the heroes (transparent, any size)

def ring_sectors(size: int, inner: float, outer: float, colors: list, edge=(212, 168, 74, 255)) -> Image.Image:
    """Coloured sectors in a ring, clockwise from the top (drawn twice as big, then scaled: smooth edges)."""
    s = size * 2
    im = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    c = s / 2
    n = len(colors)
    for i, color in enumerate(colors):
        a0 = -90 + (i - 0.5) * 360 / n
        a1 = a0 + 360 / n
        pts = [(c + math.cos(math.radians(a)) * c * r, c + math.sin(math.radians(a)) * c * r) for r in (outer,) for a in np.linspace(a0, a1, 12)]
        pts += [(c + math.cos(math.radians(a)) * c * inner, c + math.sin(math.radians(a)) * c * inner) for a in np.linspace(a1, a0, 12)]
        d.polygon(pts, fill=color)
    for i in range(n):
        a = math.radians(-90 + (i - 0.5) * 360 / n)
        d.line([(c + math.cos(a) * c * inner, c + math.sin(a) * c * inner), (c + math.cos(a) * c * outer, c + math.sin(a) * c * outer)], fill=edge, width=max(2, s // 260))
    d.ellipse([c - c * outer, c - c * outer, c + c * outer, c + c * outer], outline=edge, width=max(3, s // 160))
    return im.resize((size, size), Image.LANCZOS)


def roulette() -> Image.Image:
    wheel = visible(art('roulette', 'wheel-ring'))
    size = wheel.width
    colors = [(26, 122, 58, 255) if n == 0 else (168, 32, 42, 255) if n in RED else (22, 22, 22, 255) for n in WHEEL]
    wheel.alpha_composite(ring_sectors(size, 0.65, 0.86, colors))
    ball = fit(visible(art('roulette', 'ball')), size * 0.05, size * 0.05)
    a = math.radians(-60)
    put(wheel, ball, size / 2 + math.cos(a) * size / 2 * 0.76, size / 2 + math.sin(a) * size / 2 * 0.76)
    hero = Image.new('RGBA', (round(size * 1.55), round(size * 1.1)), (0, 0, 0, 0))
    chip = fit(visible(art('roulette', 'chip')), size * 0.26, size * 0.26)
    dolly = fit(visible(art('roulette', 'dolly')), size * 0.24, size * 0.3)
    for k, (x, y) in enumerate([(0.12, 0.78), (0.15, 0.72), (0.18, 0.66)]):
        put(hero, chip, hero.width * x, hero.height * y, angle=k * 9)
    put(hero, shadowed(wheel, 18, 12), hero.width / 2, hero.height * 0.47)
    put(hero, shadowed(dolly, 10, 8), hero.width * 0.86, hero.height * 0.72)
    return hero


def slots() -> Image.Image:
    cabinet = visible(art('slots', 'cabinet'))
    w, h = cabinet.size
    # the window measured on the cut picture: x 6.25–93.6 %, y 20.8–91.1 %
    win = (round(w * 0.0625), round(h * 0.208), round(w * 0.936), round(h * 0.911))
    back = Image.new('RGBA', cabinet.size, (0, 0, 0, 0))
    ImageDraw.Draw(back).rectangle(win, fill=(26, 10, 16, 255))
    names = ['cherry', 'lemon', 'bell', 'star', 'diamond', 'crown']
    grid = [[2, 5, 1], [4, 5, 0], [0, 5, 3], [3, 1, 4], [1, 0, 2]]
    cw = (win[2] - win[0]) / 5
    ch = (win[3] - win[1]) / 3
    symbols = {n: visible(art('slots', f'symbol-{n}')) for n in names}
    for r, col in enumerate(grid):
        for k, s in enumerate(col):
            im = fit(symbols[names[s]], cw * 0.8, ch * 0.8)
            put(back, im, win[0] + (r + 0.5) * cw, win[1] + (k + 0.5) * ch)
    d = ImageDraw.Draw(back)
    y = win[1] + 1.5 * ch
    d.rounded_rectangle([win[0] + 8, y - ch / 2 + 8, win[2] - 8, y + ch / 2 - 8], radius=18, outline=(255, 211, 106, 255), width=7)
    back.alpha_composite(cabinet)
    return shadowed(back)


def wheel_of_fortune() -> Image.Image:
    base = visible(art('wheel-of-fortune', 'wheel-base'))
    size = base.width
    looks = {0: (20, 32, 28, 255), 1.2: (31, 107, 74, 255), 1.5: (36, 90, 138, 255), 2: (106, 42, 138, 255), 3: (154, 32, 48, 255), 5: (200, 100, 26, 255), 10: (212, 160, 32, 255)}
    sectors = [10, 0, 1.5, 0, 2, 0, 3, 0, 1.2, 0, 5, 0, 1.5, 0, 2, 0, 3, 0, 1.2, 0]
    base.alpha_composite(ring_sectors(size, 0.2, 0.88, [looks[m] for m in sectors]))
    hub = fit(visible(art('wheel-of-fortune', 'hub')), size * 0.3, size * 0.3)
    put(base, hub, size / 2, size / 2)
    hero = Image.new('RGBA', (round(size * 1.2), round(size * 1.22)), (0, 0, 0, 0))
    put(hero, shadowed(base, 18, 12), hero.width / 2, hero.height * 0.55)
    pointer = fit(visible(art('wheel-of-fortune', 'pointer')), size * 0.14, size * 0.24)
    put(hero, shadowed(pointer, 8, 6), hero.width / 2, hero.height * 0.55 - size * 0.47)
    glint = fit(visible(art('wheel-of-fortune', 'win-glint')), size * 0.3, size * 0.3)
    put(hero, glint, hero.width * 0.78, hero.height * 0.22)
    return hero


def keno() -> Image.Image:
    frame = visible(art('keno', 'grid-frame'))
    w, h = frame.size
    # the window: x 6,8–93,1 %, y 12,9–87 % of the cut frame
    win = (w * 0.068, h * 0.129, w * 0.931, h * 0.87)
    board = Image.new('RGBA', frame.size, (0, 0, 0, 0))
    ImageDraw.Draw(board).rectangle([round(v) for v in win], fill=(8, 12, 32, 255))
    tiles = {s: visible(art('keno', f'tile-{s}')) for s in ('idle', 'selected', 'hit')}
    cols, rows = 10, 5
    cw = (win[2] - win[0]) / cols
    ch = (win[3] - win[1]) / rows
    side = min(cw, ch) * 0.9
    picked = {3: 'hit', 7: 'selected', 12: 'hit', 18: 'selected', 24: 'hit', 31: 'selected', 36: 'hit', 43: 'selected', 47: 'hit'}
    for i in range(cols * rows):
        put(board, fit(tiles[picked.get(i, 'idle')], side, side), win[0] + (i % cols + 0.5) * cw, win[1] + (i // cols + 0.5) * ch)
    board.alpha_composite(frame)
    hero = Image.new('RGBA', (round(w * 1.08), round(h * 1.3)), (0, 0, 0, 0))
    put(hero, shadowed(board), hero.width / 2, hero.height * 0.42)
    ball = fit(visible(art('keno', 'ball')), h * 0.3, h * 0.3)
    for x, y, s in [(0.3, 0.84, 0.9), (0.5, 0.88, 1.1), (0.7, 0.84, 0.9)]:
        put(hero, shadowed(fit(ball, ball.width * s, ball.height * s), 10, 8), hero.width * x, hero.height * y)
    return hero


def bingo() -> Image.Image:
    frame = visible(art('bingo', 'card-frame'))
    w, h = frame.size
    # the window: x 9,9–90 %, y 10,9–88,7 %
    win = (w * 0.099, h * 0.109, w * 0.9, h * 0.887)
    board = Image.new('RGBA', frame.size, (0, 0, 0, 0))
    ImageDraw.Draw(board).rectangle([round(v) for v in win], fill=(42, 8, 16, 255))
    cell = visible(art('bingo', 'cell-idle'))
    daub = visible(art('bingo', 'daub'))
    winframe = visible(art('bingo', 'win-frame'))
    gap = (win[2] - win[0]) * 0.04
    cw = ((win[2] - win[0]) - gap) / 10
    ch = (win[3] - win[1]) / 5
    side = min(cw, ch) * 0.9
    marked = {(2, r) for r in range(5)} | {(6, 1), (8, 3), (0, 4), (9, 0), (4, 2)}
    for c in range(10):
        for r in range(5):
            x = win[0] + (c + 0.5) * cw + (gap if c >= 5 else 0)
            y = win[1] + (r + 0.5) * ch
            put(board, fit(cell, side, side), x, y)
            if (c, r) in marked:
                put(board, fit(daub, side * 0.85, side * 0.85), x, y)
            if c == 2:
                put(board, fit(winframe, side * 1.06, side * 1.06), x, y)
    board.alpha_composite(frame)
    hero = Image.new('RGBA', (round(w * 1.08), round(h * 1.32)), (0, 0, 0, 0))
    put(hero, shadowed(board), hero.width / 2, hero.height * 0.42)
    ball = visible(art('bingo', 'ball'))
    for x, y, s in [(0.28, 0.85, 0.27), (0.5, 0.88, 0.32), (0.72, 0.85, 0.27)]:
        put(hero, shadowed(fit(ball, h * s, h * s), 10, 8), hero.width * x, hero.height * y)
    return hero


def scratch() -> Image.Image:
    ticket = visible(art('scratch', 'ticket-frame'))
    w, h = ticket.size
    # the window: x 9,2–90,7 %, y 17,9–84 %
    win = (w * 0.098, h * 0.188, w * 0.901, h * 0.832)
    card = Image.new('RGBA', ticket.size, (0, 0, 0, 0))
    ImageDraw.Draw(card).rectangle([round(v) for v in win], fill=(14, 58, 42, 255))
    foil = Image.open(GPT / 'scratch' / 'foil.png').convert('RGBA')
    gap = (win[2] - win[0]) * 0.025
    cw = ((win[2] - win[0]) - gap * 4) / 3
    ch = ((win[3] - win[1]) - gap * 3) / 2
    under = ['gem', 'star', 'gem', 'clover', 'gem', 'star']
    covered = {1: 0.0, 3: 0.55, 5: 0.0}
    for i, s in enumerate(under):
        x = win[0] + gap + (i % 3) * (cw + gap)
        y = win[1] + gap + (i // 3) * (ch + gap)
        ImageDraw.Draw(card).rounded_rectangle([x, y, x + cw, y + ch], radius=16, fill=(30, 80, 60, 255), outline=(201, 162, 75, 255), width=3)
        put(card, fit(visible(art('scratch', f'symbol-{s}')), cw * 0.8, ch * 0.8), x + cw / 2, y + ch / 2)
        if i in covered:
            # silver foil, a diagonal scratch out of it where `covered` > 0
            plate = foil.resize((round(cw), round(ch)))
            mask = Image.new('L', plate.size, 0)
            ImageDraw.Draw(mask).rounded_rectangle([0, 0, plate.width - 1, plate.height - 1], radius=16, fill=255)
            if covered[i]:
                ImageDraw.Draw(mask).line([(0, plate.height * 0.9), (plate.width * 0.95, plate.height * 0.1)], fill=0, width=round(plate.height * covered[i]))
            plate.putalpha(mask)
            card.alpha_composite(plate, (round(x), round(y)))
    card.alpha_composite(ticket)
    hero = Image.new('RGBA', (round(w * 1.12), round(h * 1.22)), (0, 0, 0, 0))
    put(hero, shadowed(card), hero.width / 2, hero.height * 0.45)
    coin = fit(visible(art('scratch', 'scraper-coin')), h * 0.34, h * 0.34)
    put(hero, shadowed(coin, 12, 10), hero.width * 0.84, hero.height * 0.8, angle=-18)
    return hero


def flight() -> Image.Image:
    hero = Image.new('RGBA', (1600, 1000), (0, 0, 0, 0))
    cloud = visible(art('flight', 'cloud'))
    put(hero, fit(cloud, 1500, 400), 760, 820)
    # the gold curve of the multiplier
    curve = Image.new('RGBA', hero.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(curve)
    pts = [(120 + t * 1300, 900 - 760 * (math.exp(2.2 * t) - 1) / (math.exp(2.2) - 1)) for t in np.linspace(0, 1, 60)]
    d.line(pts, fill=(255, 211, 106, 255), width=14, joint='curve')
    hero.alpha_composite(curve.filter(ImageFilter.GaussianBlur(10)))
    hero.alpha_composite(curve)
    trail = visible(art('flight', 'contrail'))
    for name, (x, y, s, a) in {'plane-rival-ivory': (560, 690, 0.72, 20), 'plane-rival-blue': (930, 560, 0.8, 26), 'plane-player': (1300, 270, 1.05, 32)}.items():
        plane = fit(visible(art('flight', name)), 560 * s, 300 * s)
        streak = fit(trail, 700 * s, 60 * s)
        put(hero, streak, x - math.cos(math.radians(a)) * 380 * s, y + math.sin(math.radians(a)) * 380 * s, angle=a)
        put(hero, shadowed(plane, 14, 10, 0.5), x, y, angle=a)
    return hero


HEROES = {'roulette': roulette, 'slots': slots, 'wheel-of-fortune': wheel_of_fortune, 'keno': keno, 'bingo': bingo, 'scratch': scratch, 'flight': flight}


# ---------------------------------------------------------------- the banner

def backdrop(game: str, w: int, h: int) -> Image.Image:
    bg = Image.open(GPT / FOLDERS[game] / 'background.png').convert('RGB')
    k = max(w / bg.width, h / bg.height)
    bg = bg.resize((round(bg.width * k), round(bg.height * k)), Image.LANCZOS)
    top = round((bg.height - h) * 0.4)
    left = (bg.width - w) // 2
    bg = bg.crop((left, top, left + w, top + h))
    # upscaled backgrounds read as depth of field
    return bg.filter(ImageFilter.GaussianBlur(2 if k > 1.3 else 0.6)).convert('RGBA')


def light(w: int, h: int, cx: float, cy: float, r: float, color=(255, 200, 110), strength=0.42) -> Image.Image:
    y, x = np.mgrid[0:h, 0:w]
    d = np.sqrt(((x - cx) / r) ** 2 + ((y - cy) / r) ** 2)
    a = np.clip(1 - d, 0, 1) ** 2 * 255 * strength
    out = np.zeros((h, w, 4), np.uint8)
    out[..., 0], out[..., 1], out[..., 2] = color
    out[..., 3] = a.astype(np.uint8)
    return Image.fromarray(out, 'RGBA')


def shade(w: int, h: int) -> Image.Image:
    """A vignette and the dark bottom quarter (the name is written there)."""
    y, x = np.mgrid[0:h, 0:w]
    dx = (x - w / 2) / (w / 2)
    dy = (y - h / 2) / (h / 2)
    v = np.clip(np.sqrt(dx ** 2 + dy ** 2) - 0.55, 0, 1) * 0.75
    bottom = np.clip((y / h - 0.68) / 0.32, 0, 1) * 0.6
    a = np.clip(v + bottom, 0, 0.88) * 255
    out = np.zeros((h, w, 4), np.uint8)
    out[..., 3] = a.astype(np.uint8)
    return Image.fromarray(out, 'RGBA')


def banner(game: str, hero: Image.Image, kind: str) -> Image.Image:
    w, h = SIZES[kind]
    canvas = backdrop(game, w, h)
    # the hero big in the middle, a little above the centre (the name and the logo sit low)
    box_w, box_h = {'wide': (0.84, 0.8), 'panorama': (0.8, 0.84), 'square': (0.96, 0.82), 'tall': (1.0, 0.62), 'tower': (1.0, 0.5)}[kind]
    im = fit(hero, w * box_w, h * box_h)
    cy = h * (0.44 if kind in ('wide', 'panorama', 'square') else 0.42)
    canvas.alpha_composite(light(w, h, w / 2, cy, max(im.width, im.height) * 0.75))
    put(canvas, im, w / 2, cy)
    canvas.alpha_composite(shade(w, h))
    return canvas.convert('RGB')


def logo(game: str) -> Image.Image:
    title = visible(art(game, 'title'))
    if title.width > LOGO_MAX_WIDTH:
        title = fit(title, LOGO_MAX_WIDTH, LOGO_MAX_WIDTH)
    return title


def main(games: list[str]) -> None:
    for game in games or list(HEROES):
        hero = HEROES[game]()
        for kind in SIZES:
            out = BANNERS / f'{game}-{kind}.webp'
            banner(game, hero, kind).save(out, 'WEBP', quality=84, method=6)
        out = BANNERS / f'{game}-logo.webp'
        logo(game).save(out, 'WEBP', quality=88, method=6)
        print(f'✓ {game}: 5 banners + logo')


if __name__ == '__main__':
    main(sys.argv[1:])
