"""
Stand-in lobby banners for the eight building games (Мостостроител … Релси), put together from the games' own
placeholder pictures in the gold pack (`app/public/asset-packs/gold/games/<game>/`, Claude's until GPT draws
them – `docs/gpt-assets/build.md`): the game's scene, a warm glow and a small scene of the game in the
middle (a truss bridge with the truck, the tower with the water tank, the car over the gap…); the bottom
kept dark for the name. No logo: the lobby writes the name until GPT's title plate comes.

    python3 -I lobby/scripts/compose_build_banners.py [game id …]      (then python3 -I lobby/scripts/small.py)

Writes lobby/banners/<id>-{wide,panorama,square,tall,tower}.webp and section-build-panorama.webp. A real
GPT banner replaces a file by the same name (`import_art.py banner …`); then leave that game out of here.
"""
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
PACK = ROOT / 'app' / 'public' / 'asset-packs' / 'gold' / 'games'
BANNERS = ROOT / 'lobby' / 'banners'
SIZES = {'wide': (1536, 1024), 'panorama': (2048, 1024), 'square': (1024, 1024), 'tall': (1024, 1536), 'tower': (1024, 2048)}


def art(game: str, name: str) -> Image.Image:
    return Image.open(PACK / game / f'{name}@2x.webp').convert('RGBA')


def scaled(im: Image.Image, w: float, h: float | None = None) -> Image.Image:
    return im.resize((max(1, round(w)), max(1, round(h if h is not None else im.height * w / im.width))), Image.LANCZOS)


def put(canvas: Image.Image, im: Image.Image, cx: float, cy: float, angle: float = 0) -> None:
    if angle:
        im = im.rotate(-math.degrees(angle), expand=True, resample=Image.BICUBIC)
    canvas.alpha_composite(im, (round(cx - im.width / 2), round(cy - im.height / 2)))


def beam(canvas: Image.Image, pic: Image.Image, a: tuple, b: tuple, thick: float) -> None:
    length = math.hypot(b[0] - a[0], b[1] - a[1])
    put(canvas, scaled(pic, length + thick, thick), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, math.atan2(b[1] - a[1], b[0] - a[0]))


def tiled(tex: Image.Image, w: int, h: int, tile: int) -> Image.Image:
    t = scaled(tex.convert('RGBA'), tile, tile)
    out = Image.new('RGBA', (w, h))
    for x in range(0, w, tile):
        for y in range(0, h, tile):
            out.paste(t, (x, y))
    return out


def block(canvas: Image.Image, tex: Image.Image, box: tuple, tile: int = 160) -> None:
    x0, y0, x1, y1 = (round(v) for v in box)
    canvas.alpha_composite(tiled(tex, x1 - x0, y1 - y0, tile), (x0, y0))


def truck(canvas: Image.Image, x: float, y: float, w: float, angle: float = 0, crates: int = 0) -> None:
    """A truck whose bed's floor-level middle is at (x, y)."""
    body = scaled(art('build', 'truck'), w)
    wheel = scaled(art('build', 'wheel'), w * 0.22)
    layer = Image.new('RGBA', (round(w * 1.4), round(w * 1.0)))
    cx, cy = layer.width / 2, layer.height / 2
    if crates:
        crate = scaled(art('cargo-truck', 'crate'), w * 0.17)
        for i in range(crates):
            top = i >= 3
            ox = -w * 0.42 + (i - 3 + 0.5 if top else i) * w * 0.2
            oy = -body.height * 0.18 - crate.height * (1.5 if top else 0.5)
            put(layer, crate, cx + ox + w * 0.06, cy + oy)
    put(layer, body, cx, cy - body.height * 0.25)
    for ox in (-0.34, 0.33):
        put(layer, wheel, cx + w * ox, cy + body.height * 0.28)
    put(canvas, layer, x, y, angle)


# ---------------------------------------------------------------- heroes (1600 × 1000 canvases)

W, H = 1600, 1000


def bridge_builder() -> Image.Image:
    c = Image.new('RGBA', (W, H))
    rock = art('build', 'rock')
    road, wood = art('build', 'road'), art('build', 'wood')
    block(c, rock, (0, 560, 380, 1000))
    block(c, rock, (1220, 560, 1600, 1000))
    xs = [380 + i * 140 for i in range(7)]
    for i in range(6):
        mid = (xs[i] + 70, 760)
        beam(c, wood, (xs[i], 570), mid, 26)
        beam(c, wood, mid, (xs[i + 1], 570), 26)
        if i:
            beam(c, wood, (xs[i] - 70, 760), mid, 26)
    for i in range(6):
        beam(c, road, (xs[i], 570), (xs[i + 1], 570), 30)
    joint = scaled(art('build', 'joint'), 30)
    for x in xs:
        put(c, joint, x, 570)
    truck(c, 820, 486, 360)
    put(c, scaled(art('build', 'flag'), 70), 1420, 500)
    return c


def quake() -> Image.Image:
    c = Image.new('RGBA', (W, H))
    wood = art('build', 'wood')
    put(c, scaled(art('quake', 'slab'), 760, 60), 800, 930)
    xs = [600, 800, 1000]
    ys = [900, 720, 540, 360]
    for k in range(1, len(ys)):
        for x in xs:
            beam(c, wood, (x, ys[k - 1]), (x, ys[k]), 26)
        for i in range(2):
            beam(c, wood, (xs[i], ys[k]), (xs[i + 1], ys[k]), 26)
            beam(c, wood, (xs[i], ys[k - 1]) if (i + k) % 2 else (xs[i + 1], ys[k - 1]), (xs[i + 1], ys[k]) if (i + k) % 2 else (xs[i], ys[k]), 26)
    beam(c, wood, (700, 360), (800, 240), 26)
    beam(c, wood, (900, 360), (800, 240), 26)
    put(c, scaled(art('quake', 'tank'), 260), 800, 140)
    return c


def ramp() -> Image.Image:
    c = Image.new('RGBA', (W, H))
    rock = art('build', 'rock')
    block(c, rock, (0, 640, 420, 1000))
    block(c, rock, (1160, 640, 1600, 1000))
    road, wood = art('build', 'road'), art('build', 'wood')
    beam(c, road, (420, 650), (620, 560), 30)
    beam(c, road, (620, 560), (760, 470), 30)
    beam(c, wood, (420, 820), (620, 700), 26)
    beam(c, wood, (620, 700), (620, 560), 26)
    beam(c, wood, (620, 700), (760, 470), 26)
    car = Image.new('RGBA', (520, 300))
    put(car, scaled(art('ramp', 'car'), 400), 260, 130)
    for x in (110, 410):
        put(car, scaled(art('build', 'wheel'), 90), x, 205)
    put(c, car, 980, 300, -0.25)
    put(c, scaled(art('build', 'flag'), 70), 1420, 580)
    return c


def cargo_truck() -> Image.Image:
    c = Image.new('RGBA', (W, H))
    ground = art('cargo-truck', 'ground')
    pts = [(0, 760)] + [(x, 760 - 140 * math.sin(math.pi * x / 1600)) for x in range(0, 1601, 40)] + [(1600, 1000), (0, 1000)]
    mask = Image.new('L', (W, H))
    ImageDraw.Draw(mask).polygon(pts[1:], fill=255)
    soil = tiled(ground, W, H, 200)
    soil.putalpha(mask)
    c.alpha_composite(soil)
    truck(c, 800, 528, 560, -0.02, crates=5)
    return c


def crane() -> Image.Image:
    c = Image.new('RGBA', (W, H))
    put(c, scaled(art('crane', 'arm'), 1700, 60), 800, 40)
    put(c, scaled(art('crane', 'trolley'), 150), 860, 96)
    block_pic = art('crane', 'block')
    ImageDraw.Draw(c).line((860, 120, 860, 180), fill=(40, 40, 40, 255), width=6)
    put(c, scaled(block_pic, 420), 870, 250)
    put(c, scaled(art('crane', 'foundation'), 560), 800, 940)
    for i, dx in enumerate((0, 14, -10)):
        put(c, scaled(block_pic, 420), 800 + dx, 830 - i * 172)
    return c


def draw_path() -> Image.Image:
    c = Image.new('RGBA', (W, H))
    page = scaled(art('draw-path', 'scene'), 1300, 900)
    put(c, page, 800, 500, -0.04)
    d = ImageDraw.Draw(c)
    pts = [(330, 300), (560, 420), (820, 560), (1080, 640), (1180, 700)]
    d.line(pts, fill=(28, 42, 72, 255), width=22, joint='curve')
    put(c, scaled(art('draw-path', 'wall'), 260, 40), 300, 260)
    put(c, scaled(art('draw-path', 'ball'), 110), 680, 430)
    put(c, scaled(art('draw-path', 'cup'), 300), 1240, 800)
    return c


def contraption() -> Image.Image:
    c = Image.new('RGBA', (W, H))
    put(c, scaled(art('contraption', 'pipe'), 170), 360, 130)
    put(c, scaled(art('contraption', 'plank'), 520), 520, 420, 0.38)
    put(c, scaled(art('contraption', 'spring'), 300), 860, 720, -0.3)
    put(c, scaled(art('contraption', 'fan'), 190), 1080, 380, 0)
    put(c, scaled(art('contraption', 'ball'), 110), 700, 560)
    put(c, scaled(art('contraption', 'basket'), 360), 1300, 820)
    return c


def rails() -> Image.Image:
    c = Image.new('RGBA', (W, H))
    cell = 270
    tiles = [['curve', 'straight', 'curve'], ['straight', 'cross', 'straight'], ['curve', 'straight', 'curve']]
    turns = [[1, 1, 2], [0, 0, 0], [0, 1, 3]]
    for r in range(3):
        for k in range(3):
            pic = scaled(art('rails', tiles[r][k]), cell)
            put(c, pic.rotate(-90 * turns[r][k]), 800 + (k - 1) * cell, 520 + (r - 1) * cell)
    put(c, scaled(art('rails', 'train'), 300), 800, 520 - cell, 0)
    put(c, scaled(art('rails', 'station'), 120), 800 - 1.5 * cell - 60, 520)
    return c


HEROES = {'bridge-builder': bridge_builder, 'quake': quake, 'ramp': ramp, 'cargo-truck': cargo_truck, 'crane': crane, 'draw-path': draw_path, 'contraption': contraption, 'rails': rails}


# ---------------------------------------------------------------- the banner

def backdrop(game: str, w: int, h: int) -> Image.Image:
    bg = art(game, 'scene').convert('RGB')
    k = max(w / bg.width, h / bg.height)
    bg = bg.resize((round(bg.width * k), round(bg.height * k)), Image.LANCZOS)
    top = round((bg.height - h) * 0.5)
    left = (bg.width - w) // 2
    return bg.crop((left, top, left + w, top + h)).filter(ImageFilter.GaussianBlur(3)).convert('RGBA')


def light(w: int, h: int, cx: float, cy: float, r: float, strength=0.32) -> Image.Image:
    y, x = np.mgrid[0:h, 0:w]
    d = np.sqrt(((x - cx) / r) ** 2 + ((y - cy) / r) ** 2)
    out = np.zeros((h, w, 4), np.uint8)
    out[..., 0], out[..., 1], out[..., 2] = (255, 214, 140)
    out[..., 3] = (np.clip(1 - d, 0, 1) ** 2 * 255 * strength).astype(np.uint8)
    return Image.fromarray(out, 'RGBA')


def shade(w: int, h: int) -> Image.Image:
    """A vignette and the dark bottom (the name is written there)."""
    y, x = np.mgrid[0:h, 0:w]
    v = np.clip(np.sqrt(((x - w / 2) / (w / 2)) ** 2 + ((y - h / 2) / (h / 2)) ** 2) - 0.55, 0, 1) * 0.7
    bottom = np.clip((y / h - 0.7) / 0.3, 0, 1) * 0.6
    out = np.zeros((h, w, 4), np.uint8)
    out[..., 3] = (np.clip(v + bottom, 0, 0.85) * 255).astype(np.uint8)
    return Image.fromarray(out, 'RGBA')


def banner(game: str, hero: Image.Image, kind: str) -> Image.Image:
    w, h = SIZES[kind]
    canvas = backdrop(game, w, h)
    box_w, box_h = {'wide': (0.9, 0.78), 'panorama': (0.8, 0.82), 'square': (0.98, 0.8), 'tall': (1.0, 0.6), 'tower': (1.0, 0.5)}[kind]
    k = min(w * box_w / hero.width, h * box_h / hero.height)
    im = hero.resize((round(hero.width * k), round(hero.height * k)), Image.LANCZOS)
    cy = h * (0.45 if kind in ('wide', 'panorama', 'square') else 0.42)
    canvas.alpha_composite(light(w, h, w / 2, cy, max(im.width, im.height) * 0.7))
    put(canvas, im, w / 2, cy)
    canvas.alpha_composite(shade(w, h))
    return canvas.convert('RGB')


def main(games: list[str]) -> None:
    for game in games or list(HEROES):
        hero = HEROES[game]()
        for kind in SIZES:
            banner(game, hero, kind).save(BANNERS / f'{game}-{kind}.webp', 'WEBP', quality=84, method=6)
        print(f'✓ {game}: 5 banners')
    if not games:
        # the section's background: the bridge on its scene, wide
        banner('bridge-builder', HEROES['bridge-builder'](), 'panorama').save(BANNERS / 'section-build-panorama.webp', 'WEBP', quality=80, method=6)
        print('✓ section-build-panorama')


if __name__ == '__main__':
    main(sys.argv[1:])
