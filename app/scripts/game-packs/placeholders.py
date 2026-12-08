"""Placeholder pictures for the eight building games and „Плъзни и слей“ (Claude's, until GPT draws the real ones).

    python3 -I scripts/game-packs/placeholders.py            # all, into public/asset-packs/gold/games/
    python3 -I scripts/game-packs/placeholders.py rails      # one game (or "build" for the shared ones)

Each picture is drawn with Pillow in the house colours (walnut, gold, ivory, soft light from the upper
left) at the size and shape the game uses, under the file name GPT's picture will replace
(docs/gpt-assets/build.md and puzzles.md list them with their codes). Nothing here is final art: the games look the same
with GPT's pictures, only nicer. A file already marked as GPT's in `KEEP` is never overwritten.
"""
import math
import random
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2] / 'public' / 'asset-packs' / 'gold' / 'games'
# files that are GPT's by now (filled in as they arrive): never overwritten
KEEP: set[str] = set()

GOLD = (201, 162, 75)
WALNUT = (74, 52, 32)
IVORY = (244, 236, 214)


def save(game: str, name: str, im: Image.Image) -> None:
    path = ROOT / game / f'{name}@2x.webp'
    if f'{game}/{name}' in KEEP:
        print('keep', path.relative_to(ROOT))
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    im.save(path, 'WEBP', quality=88, method=6)
    print('wrote', path.relative_to(ROOT), im.size)


def rgba(w: int, h: int) -> Image.Image:
    return Image.new('RGBA', (w, h), (0, 0, 0, 0))


def vgrad(w: int, h: int, top, bottom) -> Image.Image:
    t = np.linspace(0, 1, h)[:, None, None]
    a = np.array(top, float)[None, None, :]
    b = np.array(bottom, float)[None, None, :]
    arr = np.repeat(a + (b - a) * t, w, axis=1)
    return Image.fromarray(arr.clip(0, 255).astype('uint8'))


def noise(w: int, h: int, scale: float, seed: int) -> np.ndarray:
    """Smooth value noise 0..1 (a few octaves of blurred random)."""
    rng = np.random.default_rng(seed)
    out = np.zeros((h, w))
    amp = 1.0
    for octave in range(4):
        cells = max(2, int(scale * 2 ** octave))
        small = rng.random((cells, cells))
        layer = np.array(Image.fromarray((small * 255).astype('uint8')).resize((w, h), Image.BICUBIC), float) / 255
        out += layer * amp
        amp /= 2
    out -= out.min()
    return out / max(1e-6, out.max())


def tint(n: np.ndarray, dark, light) -> Image.Image:
    a = np.array(dark, float)
    b = np.array(light, float)
    arr = a + (b - a) * n[..., None]
    return Image.fromarray(arr.clip(0, 255).astype('uint8'))


def shine(im: Image.Image, top: float = 0.22, bottom: float = 0.25) -> Image.Image:
    """Light from above, shade below, kept inside the picture's alpha."""
    w, h = im.size
    t = np.linspace(0, 1, h)[:, None]
    light = np.clip(1 + top * (1 - t * 3), 1 - bottom, 1 + top) * np.where(t > 0.6, 1 - bottom * (t - 0.6) / 0.4, 1)
    arr = np.array(im.convert('RGBA'), float)
    arr[..., :3] *= light[..., None]
    return Image.fromarray(arr.clip(0, 255).astype('uint8'), 'RGBA')


def seamless(im: Image.Image) -> Image.Image:
    """A texture that repeats without seams: the picture and its mirror images in four quarters."""
    w, h = im.size
    half = im.resize((w // 2, h // 2), Image.LANCZOS)
    out = Image.new(im.mode, (w, h))
    out.paste(half, (0, 0))
    out.paste(half.transpose(Image.FLIP_LEFT_RIGHT), (w // 2, 0))
    out.paste(half.transpose(Image.FLIP_TOP_BOTTOM), (0, h // 2))
    out.paste(half.transpose(Image.ROTATE_180), (w // 2, h // 2))
    return out


def masked(texture: Image.Image, mask: Image.Image) -> Image.Image:
    out = texture.convert('RGBA')
    out.putalpha(mask)
    return out


def rounded(w: int, h: int, r: int, inset: int = 0) -> Image.Image:
    m = Image.new('L', (w, h), 0)
    ImageDraw.Draw(m).rounded_rectangle((inset, inset, w - 1 - inset, h - 1 - inset), r, fill=255)
    return m


def cover(im: Image.Image, w: int, h: int) -> Image.Image:
    k = max(w / im.width, h / im.height)
    big = im.resize((max(w, round(im.width * k)), max(h, round(im.height * k))), Image.LANCZOS)
    x = (big.width - w) // 2
    y = (big.height - h) // 2
    return big.crop((x, y, x + w, y + h))


def backdrop(scene: Image.Image) -> Image.Image:
    """The screen's background from a scene: cover a phone, soften, darken toward the edges."""
    bg = cover(scene.convert('RGB'), 760, 1536).filter(ImageFilter.GaussianBlur(10))
    arr = np.array(bg, float) * 0.62
    yy, xx = np.mgrid[0:1536, 0:760]
    v = 1 - 0.45 * (((xx - 380) / 380) ** 2 + ((yy - 768) / 768) ** 2)
    arr *= np.clip(v, 0.35, 1)[..., None]
    return Image.fromarray(arr.clip(0, 255).astype('uint8'))


# ------------------------------------------------------------------ landscapes


def sky(w: int, h: int, top=(92, 150, 205), bottom=(214, 232, 240), seed: int = 1, clouds: int = 5) -> Image.Image:
    im = vgrad(w, h, top, bottom).convert('RGBA')
    rng = random.Random(seed)
    layer = rgba(w, h)
    d = ImageDraw.Draw(layer)
    for _ in range(clouds):
        cx = rng.uniform(0, w)
        cy = rng.uniform(h * 0.06, h * 0.4)
        s = rng.uniform(0.6, 1.3) * w / 7
        for _ in range(6):
            ox = rng.uniform(-s, s)
            oy = rng.uniform(-s * 0.25, s * 0.2)
            r = rng.uniform(0.35, 0.6) * s
            d.ellipse((cx + ox - r, cy + oy - r * 0.7, cx + ox + r, cy + oy + r * 0.7), fill=(255, 255, 255, 150))
    return Image.alpha_composite(im, layer.filter(ImageFilter.GaussianBlur(6)))


def hills(im: Image.Image, base: float, height: float, color, seed: int, waves: float = 3) -> Image.Image:
    w, h = im.size
    rng = random.Random(seed)
    phase = [rng.uniform(0, 6.3) for _ in range(3)]
    pts = [(0, h)]
    for x in range(0, w + 8, 8):
        y = h * base - height * h * (0.5 + 0.3 * math.sin(x / w * waves * 6.28 + phase[0]) + 0.2 * math.sin(x / w * waves * 13 + phase[1]))
        pts.append((x, y))
    pts.append((w, h))
    layer = rgba(w, h)
    ImageDraw.Draw(layer).polygon(pts, fill=color)
    return Image.alpha_composite(im, layer)


def city(im: Image.Image, base: float, color, seed: int, tall: float = 0.25) -> Image.Image:
    w, h = im.size
    rng = random.Random(seed)
    layer = rgba(w, h)
    d = ImageDraw.Draw(layer)
    x = -10
    while x < w:
        bw = rng.uniform(0.05, 0.11) * w
        bh = rng.uniform(0.3, 1) * tall * h
        top = h * base - bh
        d.rectangle((x, top, x + bw, h), fill=color)
        light = tuple(min(255, c + 70) for c in color[:3]) + (140,)
        for wy in np.arange(top + 10, h * base - 8, 18):
            for wx in np.arange(x + 6, x + bw - 8, 14):
                if rng.random() < 0.45:
                    d.rectangle((wx, wy, wx + 6, wy + 8), fill=light)
        x += bw + rng.uniform(2, 10)
    return Image.alpha_composite(im, layer)


# ------------------------------------------------------------------ shared building parts


def beam(w: int, h: int, base, dark, grain: bool, seed: int) -> Image.Image:
    n = noise(w, h, 3, seed)
    if grain:
        yy = np.linspace(0, 1, h)[:, None]
        n = 0.55 * n + 0.45 * (0.5 + 0.5 * np.sin(yy * 26 + n * 8))
    tex = tint(n, dark, base)
    im = masked(tex, rounded(w, h, h // 4, 1))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((1, 1, w - 2, h - 2), h // 4, outline=tuple(int(c * 0.55) for c in dark) + (255,), width=max(2, h // 10))
    return shine(im)


def shared() -> None:
    g = 'build'
    # road deck: asphalt on a steel edge, a dashed line
    w, h = 512, 56
    road = beam(w, h, (96, 92, 88), (52, 50, 48), False, 3)
    d = ImageDraw.Draw(road)
    d.rectangle((2, h - 14, w - 3, h - 3), fill=(120, 72, 40, 255))
    for x in range(10, w, 60):
        d.rectangle((x, h // 2 - 5, x + 30, h // 2 - 1), fill=(236, 200, 90, 255))
    save(g, 'road', road)
    save(g, 'wood', beam(512, 48, (186, 132, 74), (110, 70, 34), True, 4))
    steel = beam(512, 48, (186, 64, 46), (110, 30, 22), False, 5)
    d = ImageDraw.Draw(steel)
    for x in range(24, 512, 48):
        d.ellipse((x - 7, 17, x + 7, 31), fill=(80, 22, 16, 255))
        d.polygon([(x + 12, 8), (x + 36, 24), (x + 12, 40)], outline=(130, 40, 28, 255), width=3)
    save(g, 'steel', steel)
    cable = rgba(512, 16)
    d = ImageDraw.Draw(cable)
    d.rounded_rectangle((0, 2, 511, 13), 6, fill=(54, 52, 50, 255))
    for x in range(0, 512, 10):
        d.line((x, 3, x + 8, 12), fill=(110, 106, 100, 255), width=2)
    save(g, 'cable', cable)

    def bolt(size: int, face, rim) -> Image.Image:
        im = rgba(size, size)
        d = ImageDraw.Draw(im)
        d.ellipse((2, 2, size - 3, size - 3), fill=rim)
        d.ellipse((size * 0.18, size * 0.18, size * 0.82, size * 0.82), fill=face)
        c = size / 2
        d.regular_polygon((c, c, size * 0.2), 6, fill=tuple(int(v * 0.7) for v in face[:3]) + (255,))
        return shine(im, 0.3, 0.3)

    save(g, 'joint', bolt(64, (222, 210, 180, 255), (90, 70, 40, 255)))
    save(g, 'anchor', bolt(64, (70, 70, 78, 255), GOLD + (255,)))
    rock = tint(noise(256, 256, 4, 6), (92, 74, 56), (150, 128, 102))
    save(g, 'rock', seamless(rock))
    n = noise(256, 256, 3, 7)
    yy = np.linspace(0, 1, 256)[:, None]
    waves = 0.6 * n + 0.4 * (0.5 + 0.5 * np.sin(yy * 40 + n * 10))
    save(g, 'water', seamless(tint(waves, (30, 82, 130), (70, 140, 190))))
    flag = rgba(72, 136)
    d = ImageDraw.Draw(flag)
    d.rectangle((8, 6, 14, 135), fill=(80, 64, 44, 255))
    d.polygon([(14, 8), (68, 24), (14, 44)], fill=(214, 58, 42, 255))
    d.line((14, 8, 68, 24), fill=(250, 120, 100, 255), width=2)
    d.ellipse((5, 1, 17, 13), fill=GOLD + (255,))
    save(g, 'flag', shine(flag, 0.15, 0.2))
    # a flatbed truck facing right (no wheels: they turn on their own); the bed's floor at 66 % of the height
    w, h = 312, 128
    truck = rgba(w, h)
    d = ImageDraw.Draw(truck)
    bed = int(h * 0.66)
    d.rectangle((0, bed, int(w * 0.72), int(h * 0.86)), fill=(132, 92, 48, 255))
    d.rectangle((0, int(h * 0.28), 9, bed), fill=(150, 104, 54, 255))
    d.rounded_rectangle((int(w * 0.7), int(h * 0.09), w - 6, int(h * 0.92)), 12, fill=(206, 150, 44, 255))
    d.rounded_rectangle((int(w * 0.76), int(h * 0.17), w - 22, int(h * 0.48)), 6, fill=(150, 196, 220, 255))
    d.rectangle((0, int(h * 0.86), w - 8, int(h * 0.97)), fill=(60, 52, 44, 255))
    for x in (int(w * 0.15), int(w * 0.85)):
        d.pieslice((x - 26, int(h * 0.72), x + 26, int(h * 1.12)), 180, 360, fill=(40, 34, 30, 255))
    d.rectangle((w - 12, int(h * 0.6), w - 4, int(h * 0.7)), fill=(250, 230, 150, 255))
    save(g, 'truck', shine(truck, 0.18, 0.2))
    wheel = rgba(64, 64)
    d = ImageDraw.Draw(wheel)
    d.ellipse((1, 1, 62, 62), fill=(34, 32, 30, 255))
    d.ellipse((14, 14, 49, 49), fill=(176, 170, 160, 255))
    for a in range(0, 360, 60):
        r = math.radians(a)
        d.line((32, 32, 32 + math.cos(r) * 15, 32 + math.sin(r) * 15), fill=(90, 86, 80, 255), width=4)
    d.ellipse((27, 27, 37, 37), fill=GOLD + (255,))
    save(g, 'wheel', shine(wheel, 0.2, 0.25))


# ------------------------------------------------------------------ games


def bridge_builder() -> None:
    g = 'bridge-builder'
    im = sky(720, 880, seed=11)
    im = hills(im, 0.62, 0.22, (120, 146, 170, 255), 12)
    im = hills(im, 0.7, 0.14, (98, 128, 96, 255), 13)
    save(g, 'scene', im.convert('RGB'))
    save(g, 'background', backdrop(im))


def quake() -> None:
    g = 'quake'
    im = sky(720, 880, (140, 170, 200), (236, 222, 200), seed=21)
    im = city(im, 0.93, (150, 160, 176, 255), 22, 0.4)
    im = city(im, 0.93, (110, 116, 130, 255), 23, 0.22)
    save(g, 'scene', im.convert('RGB'))
    save(g, 'background', backdrop(im))
    tank = rgba(112, 104)
    d = ImageDraw.Draw(tank)
    for x in (20, 46, 66, 92):
        d.line((x, 60, x + (8 if x < 56 else -8), 104), fill=(90, 62, 40, 255), width=6)
    d.rounded_rectangle((8, 14, 104, 66), 14, fill=(150, 98, 56, 255))
    for y in (26, 40, 54):
        d.line((10, y, 102, y), fill=(110, 70, 38, 255), width=3)
    d.polygon([(4, 18), (56, 0), (108, 18)], fill=(96, 64, 40, 255))
    save(g, 'tank', shine(tank, 0.2, 0.25))
    slab = masked(tint(noise(512, 56, 6, 24), (120, 116, 108), (176, 170, 160)), rounded(512, 56, 8))
    save(g, 'slab', shine(slab))


def ramp() -> None:
    g = 'ramp'
    im = sky(720, 880, (110, 170, 220), (250, 226, 190), seed=31)
    im = hills(im, 0.66, 0.2, (150, 170, 150, 255), 32, 2)
    save(g, 'scene', im.convert('RGB'))
    save(g, 'background', backdrop(im))
    car = rgba(168, 80)
    d = ImageDraw.Draw(car)
    d.rounded_rectangle((4, 34, 164, 70), 14, fill=(200, 52, 40, 255))
    d.polygon([(40, 36), (62, 8), (122, 8), (146, 36)], fill=(186, 44, 34, 255))
    d.polygon([(52, 34), (68, 14), (96, 14), (96, 34)], fill=(160, 205, 230, 255))
    d.polygon([(102, 34), (102, 14), (120, 14), (136, 34)], fill=(160, 205, 230, 255))
    for x in (34, 134):
        d.pieslice((x - 22, 52, x + 22, 96), 180, 360, fill=(40, 30, 28, 255))
    d.rectangle((156, 44, 164, 52), fill=(255, 236, 160, 255))
    save(g, 'car', shine(car, 0.2, 0.2))


def cargo_truck() -> None:
    g = 'cargo-truck'
    im = sky(720, 840, (96, 160, 214), (226, 238, 228), seed=41)
    im = hills(im, 0.55, 0.18, (140, 170, 160, 255), 42, 2)
    im = hills(im, 0.62, 0.12, (120, 156, 110, 255), 43, 3)
    save(g, 'scene', im.convert('RGB'))
    save(g, 'background', backdrop(im))
    n = noise(256, 256, 4, 44)
    soil = tint(n, (96, 70, 44), (150, 112, 70))
    grass = Image.new('RGB', (256, 256), (0, 0, 0))
    grass.paste(soil)
    d = ImageDraw.Draw(grass)
    rng = random.Random(45)
    for _ in range(140):
        x = rng.uniform(0, 256)
        y = rng.uniform(0, 256)
        d.ellipse((x, y, x + 3, y + 2), fill=(120, 92, 60))
    save(g, 'ground', seamless(grass))
    crate = masked(tint(noise(64, 64, 3, 46), (150, 100, 52), (206, 154, 90)), rounded(64, 64, 4))
    d = ImageDraw.Draw(crate)
    d.rectangle((2, 2, 61, 61), outline=(96, 60, 26, 255), width=5)
    d.line((6, 6, 58, 58), fill=(110, 70, 32, 255), width=6)
    save(g, 'crate', shine(crate, 0.2, 0.25))


def crane() -> None:
    g = 'crane'
    im = sky(720, 920, (70, 130, 200), (200, 226, 244), seed=51, clouds=7)
    im = city(im, 1.0, (150, 172, 196, 255), 52, 0.18)
    save(g, 'scene', im.convert('RGB'))
    save(g, 'background', backdrop(im))
    w, h = 288, 120
    block = masked(tint(noise(w, h, 4, 53), (168, 120, 84), (214, 170, 124)), rounded(w, h, 6))
    d = ImageDraw.Draw(block)
    for x in range(22, w - 30, 50):
        d.rectangle((x, 30, x + 28, 78), fill=(150, 196, 226, 255), outline=(90, 62, 40, 255), width=4)
    d.rectangle((0, h - 14, w, h), fill=(120, 84, 58, 255))
    d.rectangle((0, 0, w, 10), fill=(140, 100, 70, 255))
    save(g, 'block', shine(block))
    found = masked(tint(noise(480, 160, 5, 54), (110, 106, 98), (166, 160, 150)), rounded(480, 160, 10))
    save(g, 'foundation', shine(found))
    arm = rgba(800, 28)
    d = ImageDraw.Draw(arm)
    d.rectangle((0, 2, 799, 7), fill=(224, 168, 40, 255))
    d.rectangle((0, 20, 799, 25), fill=(224, 168, 40, 255))
    for x in range(0, 800, 28):
        d.line((x, 5, x + 14, 22), fill=(200, 146, 30, 255), width=3)
        d.line((x + 14, 22, x + 28, 5), fill=(200, 146, 30, 255), width=3)
    save(g, 'arm', arm)
    trolley = rgba(120, 80)
    d = ImageDraw.Draw(trolley)
    d.rounded_rectangle((8, 10, 112, 56), 8, fill=(70, 70, 76, 255))
    d.ellipse((50, 50, 70, 70), fill=(40, 40, 44, 255))
    d.line((60, 60, 60, 80), fill=(30, 30, 30, 255), width=4)
    save(g, 'trolley', shine(trolley))


def draw_path() -> None:
    g = 'draw-path'
    page = Image.new('RGB', (720, 920), (246, 240, 224))
    arr = np.array(page, float) * (0.96 + 0.04 * noise(720, 920, 6, 61))[..., None]
    page = Image.fromarray(arr.clip(0, 255).astype('uint8'))
    d = ImageDraw.Draw(page)
    for y in range(80, 920, 36):
        d.line((0, y, 720, y), fill=(196, 214, 232), width=2)
    d.line((72, 0, 72, 920), fill=(226, 150, 150), width=3)
    save(g, 'scene', page)
    desk = vgrad(720, 920, (110, 78, 50), (60, 40, 26))
    save(g, 'background', backdrop(desk))
    ball = rgba(64, 64)
    d = ImageDraw.Draw(ball)
    d.ellipse((2, 2, 61, 61), fill=(210, 50, 40, 255))
    d.ellipse((12, 10, 30, 24), fill=(255, 160, 150, 200))
    save(g, 'ball', shine(ball, 0.15, 0.3))
    cup = rgba(256, 144)
    d = ImageDraw.Draw(cup)
    d.rounded_rectangle((8, 8, 248, 140), 14, fill=GOLD + (255,))
    d.rounded_rectangle((30, 0, 226, 112), 10, fill=(0, 0, 0, 0))
    d.rectangle((30, 0, 226, 112), fill=(0, 0, 0, 0))
    save(g, 'cup', shine(cup, 0.25, 0.3))
    save(g, 'wall', beam(256, 32, (176, 128, 80), (112, 76, 44), True, 62))
    spikes = rgba(512, 40)
    d = ImageDraw.Draw(spikes)
    d.rectangle((0, 30, 511, 39), fill=(90, 90, 100, 255))
    for x in range(0, 512, 24):
        d.polygon([(x, 32), (x + 12, 2), (x + 24, 32)], fill=(176, 178, 190, 255), outline=(80, 80, 92, 255))
    save(g, 'spikes', shine(spikes, 0.2, 0.2))


def contraption() -> None:
    g = 'contraption'
    wall = tint(noise(720, 920, 3, 71), (196, 174, 140), (226, 206, 170))
    d = ImageDraw.Draw(wall)
    for y in range(0, 920, 46):
        for x in range(23 if (y // 46) % 2 else 0, 720, 46):
            d.ellipse((x - 3, y - 3, x + 3, y + 3), fill=(170, 148, 116))
    save(g, 'scene', wall)
    save(g, 'background', backdrop(vgrad(720, 920, (120, 90, 60), (50, 36, 24))))
    ball = rgba(64, 64)
    d = ImageDraw.Draw(ball)
    d.ellipse((2, 2, 61, 61), fill=(222, 176, 60, 255))
    d.ellipse((12, 10, 30, 24), fill=(255, 236, 170, 220))
    save(g, 'ball', shine(ball, 0.15, 0.3))
    basket = rgba(264, 160)
    d = ImageDraw.Draw(basket)
    d.rounded_rectangle((10, 20, 254, 156), 12, fill=(150, 104, 54, 255))
    d.rectangle((34, 0, 230, 124), fill=(0, 0, 0, 0))
    for x in range(14, 254, 14):
        d.line((x, 124, x, 154), fill=(118, 80, 40, 255), width=3)
    save(g, 'basket', shine(basket))
    pipe = rgba(128, 184)
    d = ImageDraw.Draw(pipe)
    d.rectangle((24, 0, 104, 160), fill=(110, 112, 120, 255))
    d.rounded_rectangle((12, 132, 116, 182), 10, fill=(140, 142, 150, 255))
    d.ellipse((34, 150, 94, 178), fill=(30, 30, 34, 255))
    save(g, 'pipe', shine(pipe, 0.25, 0.25))
    save(g, 'wall', beam(256, 24, (130, 132, 140), (80, 82, 90), False, 72))
    save(g, 'plank', beam(352, 36, (196, 146, 86), (124, 84, 44), True, 73))
    spring = rgba(208, 48)
    d = ImageDraw.Draw(spring)
    d.rounded_rectangle((0, 0, 207, 14), 6, fill=(214, 66, 46, 255))
    d.rounded_rectangle((0, 34, 207, 47), 6, fill=(90, 90, 96, 255))
    for x in range(12, 200, 18):
        d.line((x, 12, x + 9, 36), fill=(200, 200, 210, 255), width=4)
        d.line((x + 9, 36, x + 18, 12), fill=(200, 200, 210, 255), width=4)
    save(g, 'spring', shine(spring))
    fan = rgba(120, 120)
    d = ImageDraw.Draw(fan)
    d.rounded_rectangle((4, 4, 116, 116), 18, fill=(70, 110, 150, 255))
    d.ellipse((18, 18, 102, 102), fill=(40, 60, 84, 255))
    for a in range(0, 360, 90):
        r = math.radians(a)
        d.polygon([(60, 60), (60 + math.cos(r - 0.5) * 40, 60 + math.sin(r - 0.5) * 40), (60 + math.cos(r + 0.2) * 40, 60 + math.sin(r + 0.2) * 40)], fill=(200, 220, 236, 255))
    d.polygon([(104, 44), (118, 60), (104, 76)], fill=GOLD + (255,))
    save(g, 'fan', shine(fan, 0.2, 0.2))
    save(g, 'tray', seamless(tint(noise(256, 256, 3, 74), (70, 46, 26), (112, 78, 46))))


def rails() -> None:
    g = 'rails'
    meadow = tint(noise(720, 920, 5, 81), (88, 128, 60), (128, 168, 84))
    d = ImageDraw.Draw(meadow)
    rng = random.Random(82)
    for _ in range(260):
        x = rng.uniform(0, 720)
        y = rng.uniform(0, 920)
        c = rng.choice([(250, 240, 200), (240, 200, 90), (230, 140, 150)])
        d.ellipse((x, y, x + 4, y + 4), fill=c)
    save(g, 'scene', meadow)
    save(g, 'background', backdrop(meadow))

    def tile(seed: int) -> Image.Image:
        t = tint(noise(128, 128, 3, seed), (120, 156, 80), (156, 190, 104))
        im = t.convert('RGBA')
        ImageDraw.Draw(im).rectangle((0, 0, 127, 127), outline=(92, 120, 60, 255), width=3)
        return im

    def track(im: Image.Image, pts) -> None:
        d = ImageDraw.Draw(im)
        # sleepers across, then the two rails
        for i in range(0, len(pts) - 1):
            (x0, y0), (x1, y1) = pts[i], pts[i + 1]
            dx, dy = x1 - x0, y1 - y0
            l = math.hypot(dx, dy) or 1
            nx, ny = -dy / l, dx / l
            steps = max(1, int(l // 14))
            for k in range(steps):
                cx = x0 + dx * (k + 0.5) / steps
                cy = y0 + dy * (k + 0.5) / steps
                d.line((cx - nx * 22, cy - ny * 22, cx + nx * 22, cy + ny * 22), fill=(120, 84, 50, 255), width=7)
        for side in (-13, 13):
            line = []
            for i, (x, y) in enumerate(pts):
                a = pts[max(0, i - 1)]
                b = pts[min(len(pts) - 1, i + 1)]
                dx, dy = b[0] - a[0], b[1] - a[1]
                l = math.hypot(dx, dy) or 1
                line.append((x - dy / l * side, y + dx / l * side))
            d.line(line, fill=(150, 150, 160, 255), width=5)

    straight = tile(83)
    track(straight, [(64, 0), (64, 128)])
    save(g, 'straight', straight)
    curve = tile(84)
    # the base curve joins north and east: round the north-east corner
    track(curve, [(128 + math.cos(math.radians(a)) * 64, math.sin(math.radians(a)) * 64) for a in range(180, 91, -6)])
    save(g, 'curve', curve)
    cross = tile(85)
    track(cross, [(64, 0), (64, 128)])
    track(cross, [(0, 64), (128, 64)])
    save(g, 'cross', cross)
    save(g, 'grass', tile(86))
    rock = tile(87)
    d = ImageDraw.Draw(rock)
    d.ellipse((18, 26, 110, 106), fill=(130, 124, 116, 255))
    d.ellipse((30, 34, 76, 70), fill=(160, 154, 146, 255))
    save(g, 'rock', shine(rock, 0.1, 0.15))
    bolt = rgba(32, 32)
    d = ImageDraw.Draw(bolt)
    d.ellipse((1, 1, 30, 30), fill=GOLD + (255,))
    d.line((9, 16, 23, 16), fill=(90, 66, 20, 255), width=4)
    save(g, 'bolt', bolt)
    train = rgba(150, 80)
    d = ImageDraw.Draw(train)
    d.rounded_rectangle((4, 8, 146, 72), 16, fill=(40, 70, 104, 255))
    d.rounded_rectangle((90, 16, 138, 64), 10, fill=(30, 50, 76, 255))
    d.ellipse((24, 26, 52, 54), fill=(70, 70, 76, 255))
    d.ellipse((132, 30, 146, 50), fill=(255, 230, 140, 255))
    d.rectangle((4, 36, 146, 44), fill=GOLD + (255,))
    save(g, 'train', shine(train, 0.2, 0.2))
    station = rgba(64, 128)
    d = ImageDraw.Draw(station)
    d.rectangle((6, 10, 58, 118), fill=(176, 92, 58, 255))
    d.polygon([(0, 14), (32, 0), (64, 14)], fill=(110, 60, 40, 255))
    d.polygon([(0, 114), (32, 128), (64, 114)], fill=(110, 60, 40, 255))
    for y in (30, 60, 90):
        d.rectangle((20, y, 44, y + 16), fill=(240, 220, 160, 255))
    save(g, 'station', shine(station))


def slide_merge() -> None:
    """„Плъзни и слей“: the walnut tray with a velvet floor, an empty place, the vault behind; and the
    medallion (level 10) that „Сливане“ still lacks, which both games show."""
    g = 'slide-merge'
    size = 1024
    grain = noise(size, size, 3, 21)
    yy = np.arange(size)[:, None]
    wood = tint(0.55 * grain + 0.45 * (0.5 + 0.5 * np.sin(yy * 0.09 + grain * 14)), (64, 40, 22), (132, 88, 50))
    velvet = tint(noise(size, size, 6, 22), (44, 14, 26), (74, 26, 42))
    tray = wood.convert('RGBA')
    d = ImageDraw.Draw(tray)
    rim = int(size * 0.036)
    d.rounded_rectangle((rim - 6, rim - 6, size - rim + 5, size - rim + 5), 26, fill=GOLD + (255,))
    inner = rounded(size, size, 20, rim + 4)
    tray.paste(velvet, (0, 0), inner)
    # a soft shadow under the rim on the velvet
    shade = Image.new('L', (size, size), 0)
    ImageDraw.Draw(shade).rounded_rectangle((rim + 4, rim + 4, size - rim - 5, size - rim - 5), 20, outline=150, width=18)
    shade = shade.filter(ImageFilter.GaussianBlur(14))
    dark = Image.new('RGBA', (size, size), (0, 0, 0, 255))
    dark.putalpha(Image.fromarray((np.array(shade, float) * (np.array(inner, float) / 255)).astype('uint8')))
    tray.alpha_composite(dark)
    tray.putalpha(rounded(size, size, 40))
    save(g, 'tray', shine(tray, 0.12, 0.16))

    cell = rgba(256, 256)
    well = tint(noise(256, 256, 5, 23), (26, 8, 16), (46, 16, 28)).convert('RGBA')
    cell.paste(well, (0, 0), rounded(256, 256, 40, 4))
    d = ImageDraw.Draw(cell)
    d.rounded_rectangle((4, 4, 251, 251), 40, outline=(150, 112, 52, 255), width=3)
    inset = Image.new('L', (256, 256), 0)
    ImageDraw.Draw(inset).rounded_rectangle((8, 8, 247, 247), 36, outline=170, width=16)
    inset = inset.filter(ImageFilter.GaussianBlur(9)).crop((0, 0, 256, 256))
    top = np.clip(1.4 - np.linspace(0, 1.6, 256)[:, None], 0, 1)
    shadow = Image.new('RGBA', (256, 256), (0, 0, 0, 255))
    shadow.putalpha(Image.fromarray((np.array(inset, float) * top * (np.array(rounded(256, 256, 40, 6), float) / 255)).astype('uint8')))
    cell.alpha_composite(shadow)
    save(g, 'cell', cell)

    w, h = 760, 1536
    vault = tint(noise(w, h, 3, 24), (52, 22, 28), (118, 58, 52)).convert('RGBA')
    d = ImageDraw.Draw(vault)
    for y in range(-40, h + 80, 96):
        for x in range(-40, w + 80, 96):
            ox = 48 if (y // 96) % 2 else 0
            d.regular_polygon((x + ox, y, 22), 4, fill=(140, 84, 46, 80), outline=(200, 150, 70, 110))
    vault = vault.filter(ImageFilter.GaussianBlur(1.2))
    rng = random.Random(25)
    glints = rgba(w, h)
    d = ImageDraw.Draw(glints)
    for _ in range(46):
        x, y, r = rng.randrange(w), rng.randrange(h), rng.randrange(2, 6)
        d.ellipse((x - r, y - r, x + r, y + r), fill=(250, 214, 130, rng.randrange(60, 150)))
    vault.alpha_composite(glints.filter(ImageFilter.GaussianBlur(2)))
    save(g, 'background', backdrop(vault))

    # the medallion: a gold disc with a ring of beads, red enamel and a gold star
    n = 192
    med = rgba(n, n)
    d = ImageDraw.Draw(med)
    c = n / 2
    d.ellipse((4, 4, n - 5, n - 5), fill=(176, 128, 42, 255))
    d.ellipse((12, 12, n - 13, n - 13), fill=(232, 186, 84, 255))
    for k in range(24):
        a = math.tau * k / 24
        x, y = c + math.cos(a) * (c - 22), c + math.sin(a) * (c - 22)
        d.ellipse((x - 4, y - 4, x + 4, y + 4), fill=(250, 226, 150, 255))
    d.ellipse((34, 34, n - 35, n - 35), fill=(150, 24, 40, 255))
    d.ellipse((42, 42, n - 43, n - 43), fill=(186, 36, 54, 255))
    star = [(c + math.cos(-math.pi / 2 + k * math.pi / 5) * (38 if k % 2 == 0 else 16), c + math.sin(-math.pi / 2 + k * math.pi / 5) * (38 if k % 2 == 0 else 16)) for k in range(10)]
    d.polygon(star, fill=(246, 206, 110, 255), outline=(150, 104, 30, 255))
    med = shine(med, 0.28, 0.3)
    glow = rgba(n, n)
    ImageDraw.Draw(glow).ellipse((40, 24, 96, 60), fill=(255, 255, 255, 90))
    med.alpha_composite(glow.filter(ImageFilter.GaussianBlur(8)))
    save('merge', 'item-10', med)


GAMES = {
    'build': shared,
    'bridge-builder': bridge_builder,
    'quake': quake,
    'ramp': ramp,
    'cargo-truck': cargo_truck,
    'crane': crane,
    'draw-path': draw_path,
    'contraption': contraption,
    'rails': rails,
    'slide-merge': slide_merge,
}

if __name__ == '__main__':
    for name in sys.argv[1:] or list(GAMES):
        GAMES[name]()
