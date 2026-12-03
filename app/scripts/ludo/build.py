"""
LEGACY (replaced by the GPT design, AT-6: PNG board, pawns and title; do not run – it would overwrite pack.json).
Builds the `ludo` asset pack („Не се сърди, човече“) in the look of the other games, until GPT's own design arrives:

- board: drawn here – an 11 × 11 cross of fields on light wood with a gold frame, four coloured yards,
  start fields and home rows (the field cells must match app/src/game/ludo/geometry.ts);
- pawns: four glossy pieces (red, blue, green, yellow), seen from above;
- title: the chess title plate with „НЕ СЕ СЪРДИ, ЧОВЕЧЕ“ (scripts/dama/build.py → title());
- background: its own – green felt with faint dice, pawns and four-field yards (Martin: not the chess one);
- portraits, menu, plates and buttons: copies from the chess and gold packs; dice from tabla.

    python3 app/scripts/ludo/build.py
"""
import importlib.util
import json
import shutil
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1] / 'public' / 'asset-packs'
OUT = ROOT / 'ludo'
SIZE = 1200
MARGIN = 0.045  # part of the picture around the 11 × 11 grid (LudoFactory uses the same number)
GRID = 11

spec = importlib.util.spec_from_file_location('dama_build', HERE.parent / 'dama' / 'build.py')
dama = importlib.util.module_from_spec(spec)
spec.loader.exec_module(dama)

COLORS = {  # seat → (name, main colour, light tint)
    0: ('red', (196, 48, 40), (236, 170, 160)),
    1: ('blue', (42, 92, 178), (165, 190, 232)),
    2: ('green', (40, 140, 70), (165, 215, 175)),
    3: ('yellow', (226, 178, 32), (245, 222, 150)),
}

TRACK = [
    (4, 10), (4, 9), (4, 8), (4, 7), (4, 6), (3, 6), (2, 6), (1, 6), (0, 6), (0, 5),
    (0, 4), (1, 4), (2, 4), (3, 4), (4, 4), (4, 3), (4, 2), (4, 1), (4, 0), (5, 0),
    (6, 0), (6, 1), (6, 2), (6, 3), (6, 4), (7, 4), (8, 4), (9, 4), (10, 4), (10, 5),
    (10, 6), (9, 6), (8, 6), (7, 6), (6, 6), (6, 7), (6, 8), (6, 9), (6, 10), (5, 10),
]
YARDS = [[(0, 9), (1, 9), (0, 10), (1, 10)], [(0, 0), (1, 0), (0, 1), (1, 1)], [(9, 0), (10, 0), (9, 1), (10, 1)], [(9, 9), (10, 9), (9, 10), (10, 10)]]
HOMES = [[(5, 9), (5, 8), (5, 7), (5, 6)], [(1, 5), (2, 5), (3, 5), (4, 5)], [(5, 1), (5, 2), (5, 3), (5, 4)], [(9, 5), (8, 5), (7, 5), (6, 5)]]

COPIES = {  # ludo file ← (pack, file)
    'menu@2x.webp': ('chess', 'menu@2x.webp'),
    'button-dark@2x.webp': ('gold', 'button-dark@2x.webp'),
    'button-gold@2x.webp': ('gold', 'button-gold@2x.webp'),
    'label@2x.webp': ('gold', 'label@2x.webp'),
    'avatar-player@2x.webp': ('gold', 'avatar-player@2x.webp'),
    'avatar-left@2x.webp': ('gold', 'avatar-left@2x.webp'),
    'avatar-partner@2x.webp': ('gold', 'avatar-partner@2x.webp'),
    'avatar-right@2x.webp': ('gold', 'avatar-right@2x.webp'),
    **{f'dice/die-{n}@2x.webp': ('tabla', f'dice/die-{n}@2x.webp') for n in range(1, 7)},
}


def centre(c, r):
    cell = SIZE * (1 - 2 * MARGIN) / GRID
    return SIZE * MARGIN + (c + 0.5) * cell, SIZE * MARGIN + (r + 0.5) * cell, cell


def wood(size, base=(222, 196, 150), seed=3):
    """Light wood: soft grain stripes with noise."""
    rng = np.random.default_rng(seed)
    y = np.arange(size)[:, None]
    x = np.arange(size)[None, :]
    grain = np.sin(y / 9.0 + np.sin(x / 140.0) * 3 + rng.normal(0, 0.02, (size, 1)).cumsum(axis=0)) * 9
    noise = rng.normal(0, 4, (size, size))
    shade = grain + noise
    arr = np.clip(np.array(base)[None, None, :] + shade[:, :, None] * np.array([1.0, 0.85, 0.6]), 0, 255).astype(np.uint8)
    return Image.fromarray(arr, 'RGB').convert('RGBA')


def field(img, c, r, fill, ring=(92, 62, 30), scale=0.42, glow=None):
    x, y, cell = centre(c, r)
    rad = cell * scale
    shadow = Image.new('RGBA', img.size, (0, 0, 0, 0))
    ImageDraw.Draw(shadow).ellipse([x - rad + 3, y - rad + 5, x + rad + 3, y + rad + 5], fill=(40, 25, 10, 120))
    img.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(4)))
    d = ImageDraw.Draw(img)
    if glow:
        d.ellipse([x - rad * 1.18, y - rad * 1.18, x + rad * 1.18, y + rad * 1.18], fill=glow)
    d.ellipse([x - rad, y - rad, x + rad, y + rad], fill=ring)
    inner = rad * 0.86
    d.ellipse([x - inner, y - inner, x + inner, y + inner], fill=fill)
    hi = inner * 0.75
    d.ellipse([x - hi, y - hi - inner * 0.12, x + hi, y + hi - inner * 0.12], outline=tuple(min(255, v + 25) for v in fill[:3]) + (90,), width=3)


def board():
    img = wood(SIZE)
    d = ImageDraw.Draw(img)
    # frame: dark wood band with a gold line
    band = int(SIZE * 0.022)
    d.rectangle([0, 0, SIZE - 1, SIZE - 1], outline=(70, 40, 16), width=band)
    d.rectangle([band, band, SIZE - 1 - band, SIZE - 1 - band], outline=(214, 170, 80), width=5)
    # the cross path: a soft darker band under the track
    for c, r in TRACK:
        x, y, cell = centre(c, r)
        d.rounded_rectangle([x - cell * 0.5, y - cell * 0.5, x + cell * 0.5, y + cell * 0.5], radius=6, fill=(205, 176, 128))
    # yards: a tinted rounded square behind the four fields
    for seat, cells in enumerate(YARDS):
        xs = [centre(c, r)[0] for c, r in cells]
        ys = [centre(c, r)[1] for c, r in cells]
        cell = centre(0, 0)[2]
        _, main, tint = COLORS[seat]
        d.rounded_rectangle([min(xs) - cell * 0.55, min(ys) - cell * 0.55, max(xs) + cell * 0.55, max(ys) + cell * 0.55], radius=cell * 0.3, fill=tint + (255,), outline=main, width=6)
    for c, r in TRACK:
        field(img, c, r, (250, 243, 226))
    for seat in range(4):
        _, main, tint = COLORS[seat]
        c, r = TRACK[seat * 10]
        field(img, c, r, main, glow=tint + (255,))  # start field
        for c, r in HOMES[seat]:
            field(img, c, r, tint)
        for c, r in YARDS[seat]:
            field(img, c, r, (250, 243, 226), ring=main)
    # centre: a gold four-point star
    x, y, cell = centre(5, 5)
    pts = []
    for k in range(8):
        a = np.pi / 4 * k - np.pi / 2
        rr = cell * (0.48 if k % 2 == 0 else 0.18)
        pts.append((x + rr * np.cos(a), y + rr * np.sin(a)))
    star = Image.new('L', img.size, 0)
    ImageDraw.Draw(star).polygon(pts, fill=255)
    gold = dama.gold_gradient(img.size)
    gold.putalpha(star)
    img.alpha_composite(gold)
    # small arrows: the way in from each start field
    return img


def background(w=941, h=1672):
    """Green felt with a soft light in the middle and faint ornaments of the game: dice, pawns, yards."""
    yy, xx = np.mgrid[0:h, 0:w]
    d = np.hypot((xx - w / 2) / w, (yy - h * 0.45) / h * 0.9)
    t = np.clip(d / 0.75, 0, 1)[:, :, None]
    inner, outer = np.array([34, 118, 58]), np.array([4, 26, 12])
    rgb = inner * (1 - t) + outer * t
    rng = np.random.default_rng(5)
    rgb += rng.normal(0, 3.5, (h, w, 1))
    img = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), 'RGB').convert('RGBA')
    orn = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    o = ImageDraw.Draw(orn)
    line = (120, 200, 140, 46)

    def die(cx, cy, size, pips, angle):
        layer = Image.new('RGBA', (size * 2, size * 2), (0, 0, 0, 0))
        dd = ImageDraw.Draw(layer)
        dd.rounded_rectangle([size / 2, size / 2, size * 1.5, size * 1.5], radius=size * 0.18, outline=line, width=4)
        spots = {1: [(0, 0)], 2: [(-1, -1), (1, 1)], 3: [(-1, -1), (0, 0), (1, 1)], 4: [(-1, -1), (1, -1), (-1, 1), (1, 1)], 5: [(-1, -1), (1, -1), (0, 0), (-1, 1), (1, 1)], 6: [(-1, -1), (1, -1), (-1, 0), (1, 0), (-1, 1), (1, 1)]}[pips]
        for sx, sy in spots:
            x, y = size + sx * size * 0.27, size + sy * size * 0.27
            dd.ellipse([x - size * 0.08, y - size * 0.08, x + size * 0.08, y + size * 0.08], fill=line)
        layer = layer.rotate(angle, resample=Image.BICUBIC)
        orn.alpha_composite(layer, (int(cx - size), int(cy - size)))

    def pawn_shape(cx, cy, size):
        o.ellipse([cx - size * 0.22, cy - size * 0.62, cx + size * 0.22, cy - size * 0.18], outline=line, width=4)
        o.polygon([(cx - size * 0.16, cy - size * 0.2), (cx + size * 0.16, cy - size * 0.2), (cx + size * 0.36, cy + size * 0.42), (cx - size * 0.36, cy + size * 0.42)], outline=line, width=4)
        o.rounded_rectangle([cx - size * 0.46, cy + size * 0.4, cx + size * 0.46, cy + size * 0.56], radius=6, outline=line, width=4)

    def yard(cx, cy, r):
        for dx in (-1, 1):
            for dy in (-1, 1):
                x, y = cx + dx * r * 1.25, cy + dy * r * 1.25
                o.ellipse([x - r, y - r, x + r, y + r], outline=line, width=4)

    # where the screen shows the felt: beside the dice and under the buttons (the board covers the middle)
    die(200, h * 0.815, 80, 5, 14)
    die(w - 200, h * 0.815, 80, 6, -12)
    pawn_shape(150, h * 0.93, 90)
    pawn_shape(w - 150, h * 0.93, 90)
    for cx, cy in [(130, 110), (w - 130, 110)]:
        yard(cx, cy, 26)
    img.alpha_composite(orn.filter(ImageFilter.GaussianBlur(0.8)))
    return img.convert('RGB')


def pawn(main):
    """A glossy pawn seen from above: dark rim, coloured body, a head with a highlight."""
    s = 160 * 4
    im = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    c = s / 2
    shadow = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).ellipse([c - s * 0.42 + 10, c - s * 0.42 + 18, c + s * 0.42 + 10, c + s * 0.42 + 18], fill=(0, 0, 0, 140))
    im.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(14)))
    dark = tuple(int(v * 0.55) for v in main)
    d.ellipse([c - s * 0.42, c - s * 0.42, c + s * 0.42, c + s * 0.42], fill=dark)
    d.ellipse([c - s * 0.38, c - s * 0.38, c + s * 0.38, c + s * 0.38], fill=main)
    # body shading: a radial gradient
    yy, xx = np.mgrid[0:s, 0:s]
    dist = np.hypot(xx - (c - s * 0.08), yy - (c - s * 0.1)) / (s * 0.42)
    light = np.clip(1.25 - dist, 0, 1)
    shade = Image.fromarray((light * 110).astype(np.uint8), 'L')
    white = Image.new('RGBA', (s, s), (255, 255, 255, 0))
    white.putalpha(shade)
    mask = Image.new('L', (s, s), 0)
    ImageDraw.Draw(mask).ellipse([c - s * 0.38, c - s * 0.38, c + s * 0.38, c + s * 0.38], fill=255)
    white.putalpha(Image.fromarray(np.minimum(np.array(shade), np.array(mask)), 'L'))
    im.alpha_composite(white)
    # head
    d = ImageDraw.Draw(im)
    d.ellipse([c - s * 0.17, c - s * 0.17, c + s * 0.17, c + s * 0.17], fill=dark)
    d.ellipse([c - s * 0.15, c - s * 0.15, c + s * 0.15, c + s * 0.15], fill=tuple(min(255, int(v * 1.12)) for v in main))
    d.ellipse([c - s * 0.09, c - s * 0.11, c - s * 0.01, c - s * 0.04], fill=(255, 255, 255, 190))
    return im.resize((160, 160), Image.LANCZOS)


def main():
    (OUT / 'pieces').mkdir(parents=True, exist_ok=True)
    (OUT / 'dice').mkdir(parents=True, exist_ok=True)
    for dst, (pack, src) in COPIES.items():
        shutil.copyfile(ROOT / pack / src, OUT / dst)
    board().save(OUT / 'board@2x.webp', quality=92)
    background().save(OUT / 'background@2x.webp', quality=90)
    for seat, (name, main, _) in COLORS.items():
        pawn(main).save(OUT / 'pieces' / f'{name}@2x.webp', quality=92)
    dama.title(('НЕ СЕ СЪРДИ,', 'ЧОВЕЧЕ')).save(OUT / 'title@2x.webp', quality=92)
    theme = json.loads((ROOT / 'chess' / 'pack.json').read_text())['theme']
    pack = {
        'id': 'ludo',
        'name': 'Не се сърди, човече',
        'skin': 'gold',
        'description': 'Временният вид на „Не се сърди, човече“ (scripts/ludo/build.py): дъската и пуловете са нарисувани от скрипта, фонът е собствен (сукно с бледи зарове, пулове и къщички), заглавната рамка – от „Шах“, портретите, бутоните и табелите – от „Злато“, заровете – от „Табла“. Заменя се с дизайна от GPT, когато пристигне.',
        'theme': theme,
        'assets': {
            'ludoBoard': 'board@2x.webp',
            'background': 'background@2x.webp',
            'title': 'title@2x.webp',
            'menuButton': 'menu@2x.webp',
            'buttonDark': 'button-dark@2x.webp',
            'buttonGold': 'button-gold@2x.webp',
            'label': 'label@2x.webp',
            'avatarPlayer': 'avatar-player@2x.webp',
            'avatarLeft': 'avatar-left@2x.webp',
            'avatarPartner': 'avatar-partner@2x.webp',
            'avatarRight': 'avatar-right@2x.webp',
            'pawnRed': 'pieces/red@2x.webp',
            'pawnBlue': 'pieces/blue@2x.webp',
            'pawnGreen': 'pieces/green@2x.webp',
            'pawnYellow': 'pieces/yellow@2x.webp',
            **{f'die{n}': f'dice/die-{n}@2x.webp' for n in range(1, 7)},
        },
        'extras': {},
    }
    (OUT / 'pack.json').write_text(json.dumps(pack, ensure_ascii=False, indent=2) + '\n')
    print('ludo pack →', OUT)


if __name__ == '__main__':
    main()
