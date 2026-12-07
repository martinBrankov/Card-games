"""
LEGACY (7.12.2026: the tile, the 42 faces, the title and the background are GPT pictures now – app/scripts/game-packs/import.py;
do not run: it would overwrite them and pack.json).
Builds the `mahjong` asset pack (Маджонг – mahjong solitaire):

- tile@2x.png: the empty tile – ivory face, ivory edge and a jade back below / right of it (TileBoard draws
  the face pictures on it; its size must keep the proportions of MahjongFactory: face 45 × 61, side 7);
- faces/<face>@2x.png: the 42 faces on a transparent background – dots d1–d9, bamboo b1–b9, characters c1–c9,
  winds wE wS wW wN, dragons rR rG rW, flowers f1–f4, seasons s1–s4 (drawn here; Chinese signs with WenQuanYi);
- extras/tiles.webp: every face on a tile; extras/screen-reference@2x.png comes from reference.py (a real game);
- title: the chess title plate with „МАДЖОНГ“ (scripts/dama/build.py → title());
- background, menu button, plates and buttons: copies from the `chess` pack (the gold skin).

    python3 app/scripts/mahjong/build.py
"""
import importlib.util
import json
import math
import shutil
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1] / 'public' / 'asset-packs'
OUT = ROOT / 'mahjong'
CJK = '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc'
SERIF = '/usr/share/fonts/truetype/freefont/FreeSerifBold.ttf'

FACE = (240, 320)  # face picture, px (aspect ≈ 46 : 62)
SS = 3  # supersampling
TILE = (45, 61, 7)  # MahjongFactory: tileWidth, tileHeight, thickness
TILE_SCALE = 4  # tile picture px per pt

RED, GREEN, BLUE, BLACK = (192, 36, 44), (28, 122, 64), (28, 64, 140), (28, 26, 30)
IVORY = (250, 244, 226)
COPIES = {name: name for name in ['background@2x.webp', 'menu@2x.webp', 'button-dark@2x.webp', 'button-gold@2x.webp', 'label@2x.webp']}


def load(name):
    spec = importlib.util.spec_from_file_location(f'{name}_build', HERE.parent / name / 'build.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


# ---------------------------------------------------------------- canvas helpers

class Face:
    """A face drawn SS times bigger, in face units (0 … 240 × 0 … 320)."""

    def __init__(self):
        self.im = Image.new('RGBA', (FACE[0] * SS, FACE[1] * SS), (0, 0, 0, 0))
        self.d = ImageDraw.Draw(self.im)

    def s(self, v):
        return v * SS

    def circle(self, x, y, r, fill=None, outline=None, width=0):
        self.d.ellipse((self.s(x - r), self.s(y - r), self.s(x + r), self.s(y + r)), fill=fill, outline=outline, width=int(self.s(width)))

    def rect(self, box, fill=None, outline=None, width=0, radius=0):
        self.d.rounded_rectangle(tuple(self.s(v) for v in box), radius=self.s(radius), fill=fill, outline=outline, width=int(self.s(width)))

    def poly(self, points, fill=None, outline=None, width=0):
        self.d.polygon([(self.s(x), self.s(y)) for x, y in points], fill=fill, outline=outline, width=int(self.s(width)) if outline else 0)

    def line(self, points, fill, width):
        self.d.line([(self.s(x), self.s(y)) for x, y in points], fill=fill, width=int(self.s(width)), joint='curve')

    def text(self, text, cx, cy, size, fill, font=CJK, stroke=0):
        f = ImageFont.truetype(font, int(self.s(size)))
        box = self.d.textbbox((0, 0), text, font=f, stroke_width=int(self.s(stroke)))
        w, h = box[2] - box[0], box[3] - box[1]
        self.d.text((self.s(cx) - w / 2 - box[0], self.s(cy) - h / 2 - box[1]), text, font=f, fill=fill, stroke_width=int(self.s(stroke)), stroke_fill=fill)

    def done(self):
        return self.im.resize(FACE, Image.Resampling.LANCZOS)


# ---------------------------------------------------------------- dots

def coin(f, x, y, r, color):
    """A dot: a thick ring and a full centre with six petals – reads as one solid coin at 45 pt."""
    f.circle(x, y, r, fill=color)
    f.circle(x, y, r * 0.74, fill=IVORY)
    f.circle(x, y, r * 0.58, fill=color)
    for i in range(6):  # the coin's petals
        a = i * math.pi / 3
        f.circle(x + math.cos(a) * r * 0.34, y + math.sin(a) * r * 0.34, r * 0.11, fill=IVORY)
    f.circle(x, y, r * 0.14, fill=IVORY)


def dots(n):
    f = Face()
    W, H = FACE
    cx, cy = W / 2, H / 2
    B, G, R = BLUE, GREEN, RED
    if n == 1:
        f.circle(cx, cy, 104, fill=GREEN)
        f.circle(cx, cy, 94, fill=IVORY)
        for i in range(16):
            a = i * math.pi / 8
            f.circle(cx + math.cos(a) * 80, cy + math.sin(a) * 80, 9, fill=RED if i % 2 else BLUE)
        coin(f, cx, cy, 62, RED)
        return f.done()
    layouts = {
        2: [(cx, 88, G), (cx, 232, B)],
        3: [(62, 74, B), (cx, cy, R), (178, 246, G)],
        4: [(70, 92, B), (170, 92, G), (70, 228, G), (170, 228, B)],
        5: [(64, 72, B), (176, 72, G), (cx, cy, R), (64, 248, G), (176, 248, B)],
        6: [(72, 62, G), (168, 62, G), (72, 168, R), (168, 168, R), (72, 260, R), (168, 260, R)],
        7: [(56, 50, G), (cx, 82, G), (184, 114, G), (76, 190, R), (164, 190, R), (76, 268, R), (164, 268, R)],
        8: [(76, y, B) for y in (46, 122, 198, 274)] + [(164, y, B) for y in (46, 122, 198, 274)],
        9: [(x, y, c) for y, c in ((62, B), (cy, R), (258, G)) for x in (50, cx, 190)],
    }
    r = {2: 56, 3: 48, 4: 48, 5: 42, 6: 42, 7: 36, 8: 36, 9: 38}[n]
    for x, y, c in layouts[n]:
        coin(f, x, y, r, c)
    return f.done()


# ---------------------------------------------------------------- bamboo

def stick(f, x, y, h, color, w=26, tilt=0.0):
    """A bamboo stick centred at (x, y), h long; tilt (radians) leans it, as on the 8 of bamboo."""
    if tilt:
        layer = Face()
        stick(layer, FACE[0] / 2, FACE[1] / 2, h, color, w)
        turned = layer.im.rotate(math.degrees(-tilt), resample=Image.Resampling.BICUBIC, center=(f.s(FACE[0] / 2), f.s(FACE[1] / 2)))
        _paste(f, turned, x, y)
        return
    dark = tuple(int(v * 0.62) for v in color)
    top, bottom = y - h / 2, y + h / 2
    f.rect((x - w / 2, top, x + w / 2, bottom), fill=color, outline=dark, width=3, radius=w / 2.4)
    f.line([(x, top + 10), (x, bottom - 10)], fill=tuple(min(255, int(v * 1.35) + 40) for v in color), width=3.5)
    for ny in (top + 6, y, bottom - 6):  # the nodes
        f.rect((x - w / 2 - 3, ny - 4.5, x + w / 2 + 3, ny + 4.5), fill=dark, radius=4)


def _paste(f, layer, x, y):
    """Composites a full-face layer drawn around the face centre so that its centre lands on (x, y)."""
    dx, dy = int(f.s(x - FACE[0] / 2)), int(f.s(y - FACE[1] / 2))
    src = (max(0, -dx), max(0, -dy))
    dst = (max(0, dx), max(0, dy))
    crop = layer.crop((src[0], src[1], layer.width - max(0, dx), layer.height - max(0, dy)))
    f.im.alpha_composite(crop, dst)


def bird(f):
    """1 of bamboo: a small sparrow on a bamboo stalk."""
    stick(f, 168, 168, 250, GREEN, 22)
    f.poly([(158, 150), (95, 186), (40, 246), (70, 252), (118, 216)], fill=BLUE)  # tail feathers
    f.poly([(150, 160), (78, 222), (56, 280), (90, 270), (130, 214)], fill=GREEN)
    f.poly([(158, 160), (120, 240), (118, 292), (140, 268), (150, 214)], fill=RED)
    f.d.ellipse(tuple(f.s(v) for v in (92, 96, 196, 176)), fill=RED)  # body
    f.d.chord(tuple(f.s(v) for v in (100, 116, 188, 186)), 0, 180, fill=(236, 214, 168))  # belly
    f.circle(176, 92, 34, fill=GREEN)  # head
    f.circle(186, 86, 9, fill=IVORY)
    f.circle(188, 86, 4.5, fill=BLACK)
    f.poly([(206, 86), (232, 98), (206, 104)], fill=(222, 160, 40))  # beak
    f.poly([(150, 70), (160, 40), (172, 62), (186, 36), (190, 64)], fill=RED)  # crest
    f.poly([(104, 120), (150, 112), (170, 150), (120, 160)], fill=BLUE)  # wing


def bamboo(n):
    f = Face()
    if n == 1:
        bird(f)
        return f.done()
    G, R, B = GREEN, RED, BLUE
    cx = FACE[0] / 2
    layouts = {
        2: [(cx, 86, G), (cx, 234, B)],
        3: [(cx, 86, G), (78, 234, G), (162, 234, B)],
        4: [(78, 86, G), (162, 86, B), (78, 234, B), (162, 234, G)],
        5: [(64, 86, G), (176, 86, B), (cx, 160, R), (64, 234, B), (176, 234, G)],
        6: [(x, y, G if y < 160 else B) for y in (86, 234) for x in (52, cx, 188)],
        7: [(cx, 52, R)] + [(x, y, G) for y in (150, 262) for x in (52, cx, 188)],
        # 9: three coloured columns (green / red / blue), so it never reads as the 7 (one red on top of six green)
        9: [(x, y, c) for y in (54, 160, 266) for x, c in ((52, G), (cx, R), (188, B))],
    }
    if n == 8:  # the classic 8: an „M“ on top and a „W“ below, leaning sticks – a shape no other tile has
        lean = 0.34
        for y, sign, color in ((86, 1, G), (234, -1, B)):
            for i, x in enumerate((44, 96, 144, 196)):
                stick(f, x, y, 124, color, 24, tilt=sign * (lean if i % 2 == 0 else -lean))
        return f.done()
    h = {2: 118, 3: 118, 4: 118, 5: 118, 6: 118, 7: 92, 9: 84}[n]
    for x, y, c in layouts[n]:
        stick(f, x, y, h, c, 26)
    return f.done()


# ---------------------------------------------------------------- characters, winds, dragons

NUMERALS = '一二三四五六七八九'


def characters(n):
    f = Face()
    f.text(NUMERALS[n - 1], 120, 96, 120, BLUE if n % 2 else BLACK, stroke=1.5)
    f.text('萬', 120, 236, 128, RED, stroke=1)
    return f.done()


def wind(sign):
    f = Face()
    f.text(sign, 120, 160, 190, BLACK, stroke=2.5)
    return f.done()


def dragon(kind):
    f = Face()
    if kind == 'R':
        f.text('中', 120, 162, 200, RED, stroke=3)
    elif kind == 'G':
        f.text('發', 120, 160, 200, GREEN, stroke=2)
    else:  # the white dragon: an empty blue frame
        f.rect((34, 40, 206, 280), outline=BLUE, width=16, radius=14)
        f.rect((60, 66, 180, 254), outline=BLUE, width=7, radius=8)
    return f.done()


# ---------------------------------------------------------------- flowers and seasons

def corner(f, n, color):
    """The number 1–4 in the top-left corner, big enough to read on a 45 pt tile (≈ 11 pt)."""
    f.text(str(n), 36, 44, 66, color, font=SERIF, stroke=1)


def flower(n):
    f = Face()
    petals, middle = [((232, 120, 160), (250, 214, 90)), ((150, 92, 196), (250, 230, 140)), ((242, 184, 40), (180, 90, 20)), ((214, 46, 56), (250, 220, 120))][n - 1]
    f.line([(120, 170), (128, 230), (118, 300)], fill=GREEN, width=9)  # stem and leaves
    f.poly([(122, 240), (66, 214), (54, 250), (110, 262)], fill=GREEN)
    f.poly([(124, 262), (184, 240), (192, 276), (134, 284)], fill=(46, 140, 80))
    cx, cy = 120, 126
    count = 5 if n != 3 else 12
    for i in range(count):
        a = i * 2 * math.pi / count - math.pi / 2
        r = 50 if n != 3 else 56
        size = 36 if n != 3 else 20
        f.circle(cx + math.cos(a) * r, cy + math.sin(a) * r, size, fill=petals)
    f.circle(cx, cy, 32 if n != 3 else 34, fill=middle)
    f.circle(cx, cy, 14, fill=tuple(int(v * 0.8) for v in middle))
    corner(f, n, RED)
    return f.done()


def season(n):
    f = Face()
    cx, cy = 128, 166
    if n == 1:  # spring: a sprout
        f.line([(cx, 272), (cx, 120)], fill=GREEN, width=10)
        f.poly([(cx, 200), (52, 150), (60, 222)], fill=(70, 160, 70))
        f.poly([(cx, 170), (206, 112), (200, 190)], fill=GREEN)
        f.poly([(cx, 126), (100, 66), (cx, 40), (156, 66)], fill=(110, 190, 80))
        f.rect((60, 262, 196, 292), fill=(140, 92, 50), radius=10)
    elif n == 2:  # summer: the sun
        for i in range(12):
            a = i * math.pi / 6
            f.poly([(cx + math.cos(a - 0.16) * 62, cy + math.sin(a - 0.16) * 62), (cx + math.cos(a) * 104, cy + math.sin(a) * 104), (cx + math.cos(a + 0.16) * 62, cy + math.sin(a + 0.16) * 62)], fill=(236, 150, 30))
        f.circle(cx, cy, 62, fill=RED)
        f.circle(cx, cy, 48, fill=(244, 176, 40))
    elif n == 3:  # autumn: a maple leaf
        pts = []
        for i in range(10):
            a = i * 2 * math.pi / 10 - math.pi / 2
            r = 104 if i % 2 == 0 else 46
            if i in (4, 6):
                r = 70
            pts.append((cx + math.cos(a) * r, cy - 10 + math.sin(a) * r))
        f.poly(pts, fill=(214, 96, 30))
        f.line([(cx, cy - 10), (cx, 290)], fill=(120, 50, 20), width=8)
        for a in (-2.2, -0.95, -1.57):
            f.line([(cx, cy - 10), (cx + math.cos(a) * 80, cy - 10 + math.sin(a) * 80)], fill=(150, 60, 20), width=4)
    else:  # winter: a snowflake
        for i in range(6):
            a = i * math.pi / 3
            ex, ey = cx + math.cos(a) * 100, cy + math.sin(a) * 100
            f.line([(cx, cy), (ex, ey)], fill=BLUE, width=11)
            for k in (0.55, 0.8):
                bx, by = cx + math.cos(a) * 100 * k, cy + math.sin(a) * 100 * k
                for s in (-0.7, 0.7):
                    f.line([(bx, by), (bx + math.cos(a + s) * 30, by + math.sin(a + s) * 30)], fill=BLUE, width=8)
        f.circle(cx, cy, 18, fill=(90, 150, 220))
    corner(f, n, BLUE)
    return f.done()


# ---------------------------------------------------------------- the tile

def tile():
    """Face 45 × 61 pt at the top left, a 7 pt side under and right of it: ivory edge, then the jade back."""
    w, h, t = (v * TILE_SCALE * SS for v in TILE)
    im = Image.new('RGBA', (int(w + t), int(h + t)), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    r = w * 0.13
    d.rounded_rectangle((t, t, w + t - 1, h + t - 1), radius=r, fill=(22, 92, 60))  # jade back
    d.rounded_rectangle((t * 0.92, t * 0.92, w + t * 0.92 - 1, h + t * 0.92 - 1), radius=r, fill=(18, 74, 48))
    d.rounded_rectangle((t * 0.62, t * 0.62, w + t * 0.62, h + t * 0.62), radius=r, fill=(201, 162, 75))  # gold seam (theme border)
    d.rounded_rectangle((t * 0.5, t * 0.5, w + t * 0.5, h + t * 0.5), radius=r, fill=(214, 198, 160))  # ivory edge
    d.rounded_rectangle((t * 0.42, t * 0.42, w + t * 0.42, h + t * 0.42), radius=r, fill=(228, 214, 180))
    # the face: a soft gradient from the top-left light
    face = Image.new('RGBA', (int(w), int(h)))
    fd = ImageDraw.Draw(face)
    for y in range(int(h)):
        k = y / h
        fd.line([(0, y), (w, y)], fill=(int(252 - 16 * k), int(248 - 18 * k), int(234 - 24 * k)))
    mask = Image.new('L', face.size)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, w - 1, h - 1), radius=r, fill=255)
    im.paste(face, (0, 0), mask)
    d.rounded_rectangle((0, 0, w - 1, h - 1), radius=r, outline=(170, 150, 110), width=int(SS * 2))
    d.rounded_rectangle((SS * 3, SS * 3, w - SS * 4, h - SS * 4), radius=r * 0.85, outline=(255, 255, 250, 170), width=int(SS * 2))
    return im.resize((im.width // SS, im.height // SS), Image.Resampling.LANCZOS)


# ---------------------------------------------------------------- pack

def faces():
    out = {}
    for suit, draw in (('d', dots), ('b', bamboo), ('c', characters)):
        for n in range(1, 10):
            out[f'{suit}{n}'] = draw(n)
    for code, sign in zip('ESWN', '東南西北'):
        out[f'w{code}'] = wind(sign)
    for kind in 'RGW':
        out[f'r{kind}'] = dragon(kind)
    for n in range(1, 5):
        out[f'f{n}'] = flower(n)
    for n in range(1, 5):
        out[f's{n}'] = season(n)
    return out


def role(face):
    return f'tile{face[0].upper()}{face[1:]}'


def sheet(pictures, tile_im):
    """All faces on tiles, for the docs (extras)."""
    cols = 9
    tw, th = tile_im.size
    rows = math.ceil(len(pictures) / cols)
    im = Image.new('RGBA', (cols * (tw + 8) + 8, rows * (th + 8) + 8), (16, 54, 34, 255))
    w, h = TILE[0] * TILE_SCALE, TILE[1] * TILE_SCALE
    for i, pic in enumerate(pictures.values()):
        x, y = 8 + (i % cols) * (tw + 8), 8 + (i // cols) * (th + 8)
        im.alpha_composite(tile_im, (x, y))
        k = min(w * 0.86 / pic.width, h * 0.86 / pic.height)
        p = pic.resize((int(pic.width * k), int(pic.height * k)), Image.Resampling.LANCZOS)
        im.alpha_composite(p, (int(x + (w - p.width) / 2), int(y + (h - p.height) / 2)))
    return im


def main():
    dama = load('dama')
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / 'faces').mkdir(exist_ok=True)
    (OUT / 'extras').mkdir(exist_ok=True)
    for dst, src in COPIES.items():
        shutil.copyfile(ROOT / 'chess' / src, OUT / dst)
    pictures = faces()
    for face, pic in pictures.items():
        pic.save(OUT / 'faces' / f'{face}@2x.png', optimize=True)
    tile_im = tile()
    tile_im.save(OUT / 'tile@2x.png', optimize=True)
    sheet(pictures, tile_im).convert('RGB').save(OUT / 'extras' / 'tiles.webp', quality=88)
    dama.title(('МАДЖОНГ',)).save(OUT / 'title@2x.webp', quality=90)
    theme = json.loads((ROOT / 'chess' / 'pack.json').read_text())['theme']
    assets = {
        'background': 'background@2x.webp',
        'title': 'title@2x.webp',
        'menuButton': 'menu@2x.webp',
        'buttonDark': 'button-dark@2x.webp',
        'buttonGold': 'button-gold@2x.webp',
        'label': 'label@2x.webp',
        'tile': 'tile@2x.png',
    }
    assets.update({role(face): f'faces/{face}@2x.png' for face in pictures})
    pack = {
        'id': 'mahjong',
        'name': 'Маджонг',
        'skin': 'gold',
        'description': 'Маджонг пасианс: плочки от слонова кост с нефритен гръб, 42 лица (точки, бамбук, знаци, ветрове, дракони, цветя, сезони), рисувани от scripts/mahjong/build.py (8 бамбук като M/W, 9 бамбук в три цветни колони, златен шев между лицето и гърба); фон, бутони и табели от „Шах“.',
        'theme': theme,
        'assets': assets,
        'extras': {
            'tiles': {'file': 'extras/tiles.webp', 'note': 'Всички 42 лица върху плочки'},
            'reference': {'file': 'extras/screen-reference@2x.png', 'note': 'Референция: играта в ход, 390 × 844 @2x (scripts/mahjong/reference.py)'},
        },
    }
    (OUT / 'pack.json').write_text(json.dumps(pack, ensure_ascii=False, indent=2) + '\n')
    print('mahjong pack →', OUT, len(pictures), 'faces')


if __name__ == '__main__':
    main()
