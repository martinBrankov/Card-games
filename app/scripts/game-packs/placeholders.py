"""Placeholder pictures for the eight building games, „Плъзни и слей“ and the three games for small children
(Двойки, Форми, Балони) – Claude's, until GPT draws the real ones.

    python3 -I scripts/game-packs/placeholders.py            # all, into public/asset-packs/gold/games/
    python3 -I scripts/game-packs/placeholders.py rails      # one game (or "build" for the shared ones)
    python3 -I scripts/game-packs/placeholders.py dressing   # the building games' edges (GPT's by now: all in KEEP)
    python3 -I scripts/game-packs/placeholders.py crane-tower   # the crane's mast, footing and cab
    python3 -I scripts/game-packs/placeholders.py billiards-roll rails-frame slingshot-earth
    python3 -I scripts/game-packs/placeholders.py cannons      # „Канонада“: cannon, shell, blast, pennants, ground, background
    python3 -I scripts/game-packs/placeholders.py pearl-snake  # „Бисерна змия“: pearls, head, tail, shooter, burrow, treasure, groove, board, background
    python3 -I scripts/game-packs/placeholders.py ludo-tray    # „Не се сърди, човече“: the wooden box for the die
    python3 -I scripts/game-packs/placeholders.py klondike     # „Клондайк“: the felt background, the patience games' empty card place
    python3 -I scripts/game-packs/placeholders.py spider       # „Паяк“: a blue felt background
    python3 -I scripts/game-packs/placeholders.py freecell     # „Свободна клетка“: a claret felt background
    python3 -I scripts/game-packs/placeholders.py pyramid      # „Пирамида“: a sand-gold felt background
    python3 -I scripts/game-packs/placeholders.py svara        # „Свара“: a walnut-brown background
    python3 -I scripts/game-packs/placeholders.py hearts       # „Сърца“: a deep rose background
    python3 -I scripts/game-packs/placeholders.py spades       # „Пика“: a night-blue background
    python3 -I scripts/game-packs/placeholders.py rummy        # „Руми“: a teal background
    python3 -I scripts/game-packs/placeholders.py macao        # „Макао“: an amber background
    python3 -I scripts/game-packs/placeholders.py canasta      # „Канаста“: a plum background
    python3 -I scripts/game-packs/placeholders.py video-poker  # „Видео покер“: a casino-blue background
    python3 -I scripts/game-packs/placeholders.py caribbean-poker  # „Карибски покер“: a lagoon background
    python3 -I scripts/game-packs/placeholders.py hi-lo        # „По-висока / по-ниска“: a red background
    python3 -I scripts/game-packs/placeholders.py mines        # „Мини“: an olive background
    python3 -I scripts/game-packs/placeholders.py craps        # „Зарове“: a casino-green background
    python3 -I scripts/game-packs/placeholders.py sic-bo       # „Сик бо“: a red casino felt
    python3 -I scripts/game-packs/placeholders.py lotto        # „Лото 6 от 49“: a deep blue draw-studio felt
    python3 -I scripts/game-packs/placeholders.py tic-tac-toe  # „Морски шах“: a sea-green felt, a gold X and an ivory O
    python3 -I scripts/game-packs/placeholders.py connect-four # „Четири в редица“: a night-blue felt, a gold and a red disc
    python3 -I scripts/game-packs/placeholders.py bulls-cows   # „Бикове и крави“: a warm brown desk felt
    python3 -I scripts/game-packs/placeholders.py dominoes     # „Домино“: a green café felt, a blank ivory tile
    python3 -I scripts/game-packs/placeholders.py halma        # „Китайска дама“: a dark wood felt, a gold and a blue marble
    python3 -I scripts/game-packs/placeholders.py xiangqi      # „Китайски шах“: a lacquer-red felt (the board and pieces are drawn)
    python3 -I scripts/game-packs/placeholders.py shogi        # „Шоги“: a tatami-green felt (the board and pieces are drawn)
    python3 -I scripts/game-packs/placeholders.py estates      # „Игра с имоти“: a teal felt (the track is drawn)
    python3 -I scripts/game-packs/placeholders.py word-board   # „Думи на дъска“: a walnut felt (the board and tiles are drawn)
    python3 -I scripts/game-packs/placeholders.py killer-sudoku # „Убийствено судоку“: a dark crimson felt (the grid is Судоку's)
    python3 -I scripts/game-packs/placeholders.py kakuro       # „Какуро“: a slate-blue felt (the grid is Судоку's)
    python3 -I scripts/game-packs/placeholders.py lights-out   # „Изгаси светлините“: a night-blue felt (the lamps are drawn)
    python3 -I scripts/game-packs/placeholders.py word-search  # „Търсене на думи“: an olive felt (the grid is Судоку's)
    python3 -I scripts/game-packs/placeholders.py nonogram     # „Японски кръстословици“: a plum felt (the board is drawn)
    python3 -I scripts/game-packs/placeholders.py crossword    # „Кръстословица“: a newsprint-brown felt (the grid is Судоку's)
    python3 -I scripts/game-packs/placeholders.py five-letters # „Дума от 5 букви“: a deep green felt (the rows are drawn)
    python3 -I scripts/game-packs/placeholders.py crates       # „Бутни сандъците“: a warehouse-brown felt (the room is drawn)
    python3 -I scripts/game-packs/placeholders.py connect-colours # „Свържи цветовете“: an indigo felt (the board is drawn)
    python3 -I scripts/game-packs/placeholders.py liquid-sort     # „Сортирай течностите“: a deep teal felt (the tubes are drawn)
    python3 -I scripts/game-packs/placeholders.py jigsaw          # „Пъзел с парчета“: a plum felt + 8 pictures borrowed from GPT's square lobby banners
    python3 -I scripts/game-packs/placeholders.py tangram         # „Танграм“: a deep red-brown felt (the pieces are drawn)
    python3 -I scripts/game-packs/placeholders.py islands         # „Мостове между острови“: a deep sea-blue felt (the sea is drawn)
    python3 -I scripts/game-packs/placeholders.py falling-blocks  # „Падащи блокчета“: a night-indigo felt (the well is drawn)
    python3 -I scripts/game-packs/placeholders.py block-puzzle    # „Блоков пъзел 10 × 10“: a dark teal-green felt (the board is drawn)
    python3 -I scripts/game-packs/placeholders.py bubbles         # „Балончета“: a deep sky-blue felt (the field is drawn)
    python3 -I scripts/game-packs/placeholders.py snake           # „Змия“: a meadow-green felt (the field is drawn)
    python3 -I scripts/game-packs/placeholders.py bricks          # „Тухлички“: a deep navy felt (the field is drawn)
    python3 -I scripts/game-packs/placeholders.py table-tennis    # „Тенис на маса“: a warm wooden-brown felt (the table is drawn)
    python3 -I scripts/game-packs/placeholders.py bowling         # „Боулинг“: a dark plum felt (the lane is drawn)
    python3 -I scripts/game-packs/placeholders.py darts           # „Дартс“: a dark pub-green felt (the board is drawn)
    python3 -I scripts/game-packs/placeholders.py basketball      # „Баскетбол“: a deep arena-blue felt (the court is drawn)
    python3 -I scripts/game-packs/placeholders.py penalties       # „Дузпи“: a night-stadium green felt (the pitch is drawn)
    python3 -I scripts/game-packs/placeholders.py curling         # „Кърлинг“: an icy steel-blue felt (the sheet is drawn)
    python3 -I scripts/game-packs/placeholders.py archery         # „Стрелба с лък“: a forest-green felt (the range is drawn)
    python3 -I scripts/game-packs/placeholders.py snooker         # „Снукър“: a dark club-green felt and the seven balls (the table is drawn)
    python3 -I scripts/game-packs/placeholders.py sky-bridges     # „Небесни мостове“: the 4 × 4 atlas of block tiles (16 px pixel art, lossless)
    python3 -I scripts/game-packs/placeholders.py fishing         # „Риболов“: a lake-teal felt (the lake is drawn)
    python3 -I scripts/game-packs/placeholders.py flappy          # „Летящо птиче“: a dusk-blue felt (the sky is drawn)
    python3 -I scripts/game-packs/placeholders.py space-shooter   # „Космически стрелец“: a deep-space felt (the field is drawn)
    python3 -I scripts/game-packs/placeholders.py runner          # „Безкрайно бягане“: an autumn-dusk felt (the track is drawn)
    python3 -I scripts/game-packs/placeholders.py colouring       # „Оцветяване“: a bright children's wall with crayon dots (the page is drawn)
    python3 -I scripts/game-packs/placeholders.py alphabet        # „Азбука“: a light children's wall (the card is drawn; the word pictures are signs until GPT's)
    python3 -I scripts/game-packs/placeholders.py counting        # „Броене“: a light children's wall (the things are Двойки / Балони / Форми pictures)
    python3 -I scripts/game-packs/placeholders.py maze            # „Лабиринт“: a light garden-green wall (the maze is drawn; the animals are Двойки's)
    python3 -I scripts/game-packs/placeholders.py animal-sounds   # „Звуци на животни“: a light farm-coloured wall (the new animals are signs until GPT's)
    python3 -I scripts/game-packs/placeholders.py kids-jigsaw     # „Пъзел от 4–9 парчета“: a light wall; the 6 pictures are the kids' lobby banners on loan

Careful: without a name it draws everything again, also over pictures that are GPT's by now – name what you need.

Each picture is drawn with Pillow in the house colours (walnut, gold, ivory, soft light from the upper
left) at the size and shape the game uses, under the file name GPT's picture will replace
(docs/gpt-assets/build.md, puzzles.md and kids.md list them with their codes). Nothing here is final art: the games look the same
with GPT's pictures, only nicer. A file already marked as GPT's in `KEEP` is never overwritten.
"""
import math
import random
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2] / 'public' / 'asset-packs' / 'gold' / 'games'
# files that are GPT's by now (filled in as they arrive): never overwritten
KEEP: set[str] = {
    'ludo/dice-tray',
    'sky-bridges/blocks', 'snooker/background',
    *(f'snooker/ball-{c}' for c in ('red', 'yellow', 'green', 'brown', 'blue', 'pink', 'black')),
    # „Преливане към пейзажа“: GPT's since 10.12.2026
    *(f'build/{n}' for n in ('rock-top', 'rock-side', 'mist', 'tuft-1', 'tuft-2', 'bush-1', 'bush-2', 'stone-1', 'stone-2')),
    'bridge-builder/rock',
    *(f'ramp/{n}' for n in ('rock', 'rock-top', 'rock-side', 'tuft', 'shrub-1', 'shrub-2')),
    *(f'quake/{n}' for n in ('ground', 'ground-top', 'weeds', 'rubble-1', 'rubble-2', 'cone', 'barrier')),
    *(f'cargo-truck/{n}' for n in ('ground-top', 'tree-1', 'tree-2', 'fence', 'bush', 'flowers', 'reeds')),
    *(f'crane/{n}' for n in ('ground', 'ground-top', 'bricks', 'pipes', 'barrier', 'cone')),
    'contraption/tray-top',
    # Канонада and Бисерна змия: GPT's since 11.12.2026
    *(f'cannons/{n}' for n in ('background', 'ground', 'earth', 'carriage', 'barrel', 'shell', 'blast', 'flag-gold', 'flag-red')),
    *(f'pearl-snake/{n}' for n in ('background', 'board', 'groove', 'head', 'tail', 'shooter', 'burrow', 'treasure', *(f'pearl-{i}' for i in range(1, 7)))),
}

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



# ------------------------------------------------------------------ games for small children


def soft(im: Image.Image, size: int) -> Image.Image:
    """Drawn at twice the size, brought down for smooth edges."""
    return im.resize((size, size) if isinstance(size, int) else size, Image.LANCZOS)


def nursery(w: int, h: int, top, bottom, seed: int, dots) -> Image.Image:
    """A bright children's wall: a soft gradient with round confetti and a few clouds."""
    im = vgrad(w, h, top, bottom).convert('RGBA')
    rng = random.Random(seed)
    layer = rgba(w, h)
    d = ImageDraw.Draw(layer)
    for _ in range(70):
        x, y, r = rng.randrange(w), rng.randrange(h), rng.randrange(6, 18)
        c = dots[rng.randrange(len(dots))]
        d.ellipse((x - r, y - r, x + r, y + r), fill=c + (rng.randrange(70, 140),))
    im.alpha_composite(layer.filter(ImageFilter.GaussianBlur(1.5)))
    return im


def kids_star() -> Image.Image:
    n = 256
    im = rgba(n, n)
    d = ImageDraw.Draw(im)
    c = n / 2
    pts = [(c + math.cos(-math.pi / 2 + k * math.pi / 5) * (118 if k % 2 == 0 else 52), c + 6 + math.sin(-math.pi / 2 + k * math.pi / 5) * (118 if k % 2 == 0 else 52)) for k in range(10)]
    d.polygon(pts, fill=(196, 140, 30, 255))
    inner = [(c + (x - c) * 0.82, c + 6 + (y - c - 6) * 0.82) for x, y in pts]
    d.polygon(inner, fill=(252, 206, 74, 255))
    im = shine(im, 0.3, 0.25)
    glow = rgba(n, n)
    ImageDraw.Draw(glow).ellipse((70, 60, 130, 110), fill=(255, 255, 255, 110))
    im.alpha_composite(glow.filter(ImageFilter.GaussianBlur(10)))
    return soft(im, 128)


def kids() -> None:
    save('kids', 'star', kids_star())


def eyes(d: ImageDraw.ImageDraw, cx: float, cy: float, gap: float, r: float) -> None:
    for sx in (-1, 1):
        x = cx + sx * gap
        d.ellipse((x - r, cy - r * 1.15, x + r, cy + r * 1.15), fill=(30, 24, 22, 255))
        d.ellipse((x - r * 0.15, cy - r * 0.75, x + r * 0.45, cy - r * 0.15), fill=(255, 255, 255, 255))


def cheeks(d: ImageDraw.ImageDraw, cx: float, cy: float, gap: float, r: float) -> None:
    for sx in (-1, 1):
        x = cx + sx * gap
        d.ellipse((x - r, cy - r * 0.6, x + r, cy + r * 0.6), fill=(255, 140, 150, 150))


def animal(kind: str) -> Image.Image:
    """A round, friendly animal face (512 px, brought down to 256)."""
    n = 512
    im = rgba(n, n)
    d = ImageDraw.Draw(im)
    c = n / 2
    dark = (40, 30, 26, 255)
    if kind == 'cat':
        fur, inner = (244, 160, 70, 255), (255, 190, 190, 255)
        for sx in (-1, 1):
            d.polygon([(c + sx * 70, 150), (c + sx * 200, 40), (c + sx * 196, 210)], fill=fur)
            d.polygon([(c + sx * 100, 150), (c + sx * 182, 80), (c + sx * 180, 180)], fill=inner)
        d.ellipse((66, 110, 446, 460), fill=fur)
        d.ellipse((150, 300, 362, 440), fill=(255, 236, 214, 255))
        eyes(d, c, 260, 80, 30)
        d.polygon([(c - 22, 320), (c + 22, 320), (c, 344)], fill=(240, 110, 130, 255))
        for sx in (-1, 1):
            d.arc((c - 50 + sx * 25, 320, c + sx * 25 + 50, 380), 20 if sx > 0 else 90, 90 if sx > 0 else 160, fill=dark, width=6)
            for k in (-1, 0, 1):
                d.line((c + sx * 70, 340 + k * 16, c + sx * 180, 330 + k * 30), fill=(90, 60, 40, 255), width=4)
        cheeks(d, c, 330, 125, 26)
    elif kind == 'dog':
        fur, ear = (214, 170, 120, 255), (120, 80, 50, 255)
        d.ellipse((80, 100, 432, 450), fill=fur)
        for sx in (-1, 1):
            d.ellipse((c + sx * 200 - 70, 110, c + sx * 200 + 70, 340), fill=ear)
        d.ellipse((150, 290, 362, 450), fill=(245, 226, 200, 255))
        eyes(d, c, 245, 78, 28)
        d.ellipse((c - 40, 300, c + 40, 350), fill=dark)
        d.ellipse((c - 18, 306, c + 2, 318), fill=(255, 255, 255, 180))
        d.line((c, 350, c, 380), fill=dark, width=6)
        d.arc((c - 60, 340, c, 400), 0, 120, fill=dark, width=6)
        d.arc((c, 340, c + 60, 400), 60, 180, fill=dark, width=6)
        d.ellipse((c - 22, 385, c + 22, 440), fill=(240, 100, 110, 255))
    elif kind == 'bear':
        fur = (150, 96, 56, 255)
        for sx in (-1, 1):
            d.ellipse((c + sx * 150 - 66, 60, c + sx * 150 + 66, 190), fill=fur)
            d.ellipse((c + sx * 150 - 36, 92, c + sx * 150 + 36, 160), fill=(214, 160, 120, 255))
        d.ellipse((70, 100, 442, 456), fill=fur)
        d.ellipse((160, 280, 352, 430), fill=(230, 196, 156, 255))
        eyes(d, c, 245, 80, 26)
        d.ellipse((c - 36, 296, c + 36, 340), fill=dark)
        d.arc((c - 50, 330, c, 390), 0, 120, fill=dark, width=6)
        d.arc((c, 330, c + 50, 390), 60, 180, fill=dark, width=6)
        cheeks(d, c, 330, 130, 24)
    elif kind == 'frog':
        skin = (110, 196, 90, 255)
        d.ellipse((50, 160, 462, 470), fill=skin)
        for sx in (-1, 1):
            x = c + sx * 120
            d.ellipse((x - 80, 70, x + 80, 230), fill=skin)
            d.ellipse((x - 52, 98, x + 52, 202), fill=(255, 255, 255, 255))
            d.ellipse((x - 28, 120, x + 28, 186), fill=dark)
            d.ellipse((x - 8, 128, x + 12, 148), fill=(255, 255, 255, 255))
        d.arc((120, 230, 392, 410), 20, 160, fill=(40, 90, 40, 255), width=10)
        cheeks(d, c, 330, 150, 28)
    elif kind == 'pig':
        skin = (250, 170, 190, 255)
        for sx in (-1, 1):
            d.polygon([(c + sx * 80, 140), (c + sx * 200, 70), (c + sx * 180, 210)], fill=(236, 140, 166, 255))
        d.ellipse((66, 100, 446, 460), fill=skin)
        eyes(d, c, 230, 90, 24)
        d.ellipse((c - 80, 280, c + 80, 390), fill=(240, 130, 160, 255))
        for sx in (-1, 1):
            d.ellipse((c + sx * 34 - 14, 320, c + sx * 34 + 14, 352), fill=(150, 60, 90, 255))
        d.arc((c - 50, 380, c + 50, 430), 20, 160, fill=(150, 60, 90, 255), width=6)
    elif kind == 'chick':
        body = (255, 214, 64, 255)
        d.ellipse((60, 80, 452, 470), fill=body)
        for k in (-1, 0, 1):
            d.ellipse((c + k * 30 - 22, 50, c + k * 30 + 22, 130), fill=body)
        eyes(d, c, 230, 80, 26)
        d.polygon([(c - 50, 290), (c + 50, 290), (c, 360)], fill=(250, 140, 40, 255))
        d.line((c - 50, 290, c + 50, 290), fill=(200, 100, 20, 255), width=5)
        cheeks(d, c, 300, 135, 26)
    elif kind == 'rabbit':
        fur, inner = (236, 236, 242, 255), (255, 180, 196, 255)
        for sx in (-1, 1):
            d.ellipse((c + sx * 80 - 50, 0, c + sx * 80 + 50, 250), fill=fur)
            d.ellipse((c + sx * 80 - 24, 30, c + sx * 80 + 24, 220), fill=inner)
        d.ellipse((76, 150, 436, 476), fill=fur)
        eyes(d, c, 290, 80, 26)
        d.ellipse((c - 22, 340, c + 22, 368), fill=(240, 120, 150, 255))
        d.rectangle((c - 24, 380, c - 2, 420), fill=(255, 255, 255, 255), outline=(200, 200, 210, 255), width=3)
        d.rectangle((c + 2, 380, c + 24, 420), fill=(255, 255, 255, 255), outline=(200, 200, 210, 255), width=3)
        cheeks(d, c, 370, 125, 24)
    else:  # lion
        mane = (214, 120, 40, 255)
        for k in range(16):
            a = math.tau * k / 16
            x, y = c + math.cos(a) * 170, c + 20 + math.sin(a) * 170
            d.ellipse((x - 70, y - 70, x + 70, y + 70), fill=mane)
        d.ellipse((100, 120, 412, 440), fill=(250, 200, 90, 255))
        for sx in (-1, 1):
            d.ellipse((c + sx * 120 - 34, 120, c + sx * 120 + 34, 180), fill=(250, 200, 90, 255))
        d.ellipse((170, 290, 342, 420), fill=(255, 236, 190, 255))
        eyes(d, c, 255, 72, 24)
        d.polygon([(c - 30, 310), (c + 30, 310), (c, 345)], fill=(120, 60, 40, 255))
        d.arc((c - 44, 330, c, 380), 0, 120, fill=dark, width=6)
        d.arc((c, 330, c + 44, 380), 60, 180, fill=dark, width=6)
        cheeks(d, c, 340, 112, 22)
    return soft(shine(im, 0.1, 0.12), 256)


ANIMALS = ('cat', 'dog', 'bear', 'frog', 'pig', 'chick', 'rabbit', 'lion')


def pairs() -> None:
    g = 'pairs'
    for k, kind in enumerate(ANIMALS):
        save(g, f'animal-{k + 1}', animal(kind))
    n = 512
    back = rgba(n, n)
    face = vgrad(n, n, (64, 150, 214), (34, 96, 170)).convert('RGBA')
    back.paste(face, (0, 0), rounded(n, n, 70, 6))
    d = ImageDraw.Draw(back)
    d.rounded_rectangle((6, 6, n - 7, n - 7), 70, outline=(250, 214, 110, 255), width=14)
    d.rounded_rectangle((40, 40, n - 41, n - 41), 46, outline=(250, 214, 110, 150), width=4)
    for x in range(96, n - 60, 80):
        for y in range(96, n - 60, 80):
            if (x // 80 + y // 80) % 2:
                d.regular_polygon((x, y, 14), 5, rotation=0, fill=(255, 236, 160, 150))
    c = n / 2
    pts = [(c + math.cos(-math.pi / 2 + k * math.pi / 5) * (96 if k % 2 == 0 else 42), c + 8 + math.sin(-math.pi / 2 + k * math.pi / 5) * (96 if k % 2 == 0 else 42)) for k in range(10)]
    d.polygon(pts, fill=(252, 206, 74, 255), outline=(196, 140, 30, 255))
    save(g, 'back', soft(shine(back, 0.15, 0.18), 256))
    front = rgba(n, n)
    front.paste(vgrad(n, n, (255, 251, 240), (246, 234, 210)).convert('RGBA'), (0, 0), rounded(n, n, 70, 6))
    ImageDraw.Draw(front).rounded_rectangle((6, 6, n - 7, n - 7), 70, outline=(232, 190, 96, 255), width=12)
    save(g, 'front', soft(front, 256))
    wall = nursery(760, 1536, (170, 222, 250), (250, 232, 246), 31, [(255, 255, 255), (255, 214, 110), (255, 170, 190), (150, 210, 255)])
    save(g, 'background', wall.convert('RGB'))


SHAPE_COLORS = {'circle': (229, 57, 53), 'square': (30, 136, 229), 'triangle': (67, 160, 71), 'star': (253, 216, 53), 'heart': (236, 64, 122), 'hexagon': (251, 140, 0)}


def shape_mask(kind: str, n: int) -> Image.Image:
    m = Image.new('L', (n, n), 0)
    d = ImageDraw.Draw(m)
    c, r = n / 2, n / 2 * 0.92
    if kind == 'circle':
        d.ellipse((c - r, c - r, c + r, c + r), fill=255)
    elif kind == 'square':
        d.rounded_rectangle((c - r * 0.9, c - r * 0.9, c + r * 0.9, c + r * 0.9), r * 0.18, fill=255)
    elif kind == 'triangle':
        d.polygon([(c, c - r), (c + r * 1.03, c + r * 0.82), (c - r * 1.03, c + r * 0.82)], fill=255)
    elif kind == 'star':
        d.polygon([(c + math.cos(-math.pi / 2 + k * math.pi / 5) * (r if k % 2 == 0 else r * 0.46), c + r * 0.06 + math.sin(-math.pi / 2 + k * math.pi / 5) * (r if k % 2 == 0 else r * 0.46)) for k in range(10)], fill=255)
    elif kind == 'hexagon':
        d.regular_polygon((c, c, r), 6, fill=255)
    else:  # heart: two circles and a point
        d.ellipse((c - r, c - r * 0.75, c + r * 0.06, c + r * 0.3), fill=255)
        d.ellipse((c - r * 0.06, c - r * 0.75, c + r, c + r * 0.3), fill=255)
        d.polygon([(c - r * 0.97, c - r * 0.1), (c + r * 0.97, c - r * 0.1), (c, c + r * 0.95)], fill=255)
    return m


def shape_piece(kind: str) -> Image.Image:
    """A painted wooden shape: its colour, a soft bevel (light top-left, shade bottom-right), faint grain."""
    n = 512
    mask = shape_mask(kind, n)
    base = np.array(SHAPE_COLORS[kind], float)
    grain = noise(n, n, 5, 40 + len(kind))[..., None]
    arr = np.ones((n, n, 3)) * base * (0.9 + 0.12 * grain)
    m = np.array(mask, float) / 255
    blur = np.array(mask.filter(ImageFilter.GaussianBlur(14)), float) / 255
    edge = np.clip((m - blur) * 3, 0, 1)
    light = np.array(mask.transform(mask.size, Image.AFFINE, (1, 0, 8, 0, 1, 8)).filter(ImageFilter.GaussianBlur(10)), float) / 255
    arr *= (1 + 0.3 * np.clip(m - light, 0, 1)[..., None] - 0.28 * np.clip(light - m, 0, 1)[..., None] * 0)
    arr = arr * (1 - 0.25 * edge[..., None]) + 255 * 0.12 * np.clip(blur - 0.6, 0, 1)[..., None]
    out = Image.fromarray(arr.clip(0, 255).astype('uint8')).convert('RGBA')
    out.putalpha(mask)
    shine_layer = rgba(n, n)
    ImageDraw.Draw(shine_layer).ellipse((n * 0.22, n * 0.16, n * 0.52, n * 0.36), fill=(255, 255, 255, 90))
    shine_layer.putalpha(Image.fromarray((np.array(shine_layer.getchannel('A'), float) * m).astype('uint8')))
    out.alpha_composite(shine_layer.filter(ImageFilter.GaussianBlur(12)))
    return soft(shine(out, 0.16, 0.22), 256)


def shapes() -> None:
    g = 'shapes'
    for kind in SHAPE_COLORS:
        save(g, kind, shape_piece(kind))
    w, h = 720, 500
    grain = noise(w, h, 3, 51)
    xx = np.arange(w)[None, :]
    wood = tint(0.5 * grain + 0.5 * (0.5 + 0.5 * np.sin(xx * 0.05 + grain * 9)), (206, 156, 98), (240, 200, 140)).convert('RGBA')
    board = rgba(w, h)
    board.paste(wood, (0, 0), rounded(w, h, 44))
    d = ImageDraw.Draw(board)
    d.rounded_rectangle((3, 3, w - 4, h - 4), 44, outline=(150, 98, 50, 255), width=10)
    d.rounded_rectangle((20, 20, w - 21, h - 21), 30, outline=(255, 236, 200, 110), width=3)
    save(g, 'board', shine(board, 0.08, 0.12))
    room = nursery(760, 1536, (255, 236, 200), (255, 214, 190), 52, [(255, 160, 120), (120, 200, 255), (160, 220, 120), (255, 220, 100)])
    floor = vgrad(760, 360, (214, 160, 104), (170, 116, 70)).convert('RGBA')
    room.alpha_composite(floor, (0, 1536 - 360))
    save(g, 'background', room.convert('RGB'))


BALLOON_COLORS = {'red': (229, 57, 53), 'yellow': (253, 216, 53), 'green': (67, 160, 71), 'blue': (30, 136, 229), 'purple': (142, 36, 170), 'orange': (251, 140, 0)}


def balloon(color) -> Image.Image:
    """A shiny balloon with its knot and a curly string (2:3; the round part in the upper two thirds)."""
    w, h = 320, 480
    im = rgba(w, h)
    d = ImageDraw.Draw(im)
    pts = []
    for k in range(60):
        t = k / 59
        y = 150 + math.sin(t * math.pi * 4) * 0
        pts.append((w / 2 + math.sin(t * math.pi * 5) * 14, 330 + t * 148))
    d.line(pts, fill=(250, 250, 250, 220), width=4)
    body = Image.new('L', (w, h), 0)
    ImageDraw.Draw(body).ellipse((26, 10, w - 26, 320), fill=255)
    ImageDraw.Draw(body).polygon([(w / 2 - 18, 312), (w / 2 + 18, 312), (w / 2, 296)], fill=255)
    m = np.array(body, float) / 255
    yy, xx = np.mgrid[0:h, 0:w]
    shade = np.clip(1.15 - np.sqrt(((xx - w * 0.38) / (w * 0.6)) ** 2 + ((yy - 110) / 260) ** 2) * 0.7, 0.55, 1.15)
    arr = np.array(color, float)[None, None, :] * shade[..., None]
    col = Image.fromarray(arr.clip(0, 255).astype('uint8')).convert('RGBA')
    col.putalpha(body)
    im.alpha_composite(col)
    d = ImageDraw.Draw(im)
    d.polygon([(w / 2 - 16, 330), (w / 2 + 16, 330), (w / 2 + 8, 316), (w / 2 - 8, 316)], fill=tuple(int(c * 0.75) for c in color) + (255,))
    hi = rgba(w, h)
    ImageDraw.Draw(hi).ellipse((78, 50, 128, 140), fill=(255, 255, 255, 150))
    im.alpha_composite(hi.filter(ImageFilter.GaussianBlur(8)))
    return im.resize((160, 240), Image.LANCZOS)


def balloons() -> None:
    g = 'balloons'
    for name, color in BALLOON_COLORS.items():
        save(g, name, balloon(color))
    w, h = 720, 940
    im = sky(w, h, (90, 170, 235), (200, 232, 250), seed=61, clouds=6)
    d = ImageDraw.Draw(im)
    d.ellipse((540, 60, 660, 180), fill=(255, 230, 120, 255))
    im = hills(im, 0.86, 0.1, (110, 190, 90), 62, 2)
    im = hills(im, 0.92, 0.07, (80, 160, 70), 63, 3)
    save(g, 'sky', im.convert('RGB'))
    # bright, not the darkened backdrop of the other games: children's games stay sunny
    bright = cover(im.convert('RGB'), 760, 1536).filter(ImageFilter.GaussianBlur(9))
    save(g, 'background', Image.fromarray((np.array(bright, float) * 0.92).clip(0, 255).astype('uint8')))


# ------------------------------------------------------------------ dressing of the building games
# The pictures that melt the rock / ground / workbench into each game's landscape (docs/gpt-assets/build.md →
# „Преливане към пейзажа“): strips along the edges (4:1, the lower 35 % solid, ragged on transparency above),
# things standing on the edge (side view, flat bottom), mist, and textures in the landscape's colours.

STRIP = (1024, 256)
SOLID = 0.35
SS = 2  # drawn this many times bigger, then made smaller: smooth edges


def tile_noise(w: int, h: int, scale: float, seed: int, both: bool = False) -> np.ndarray:
    """`noise` that repeats left-right (and top-bottom with `both`): its far end is cross-faded into its start."""
    bx, by = w // 4, (h // 4 if both else 0)
    n = noise(w + bx, h + by, scale, seed)
    t = np.linspace(0, 1, bx)[None, :]
    n[:, :bx] = n[:, :bx] * t + n[:, w:w + bx] * (1 - t)
    n = n[:, :w]
    if both:
        t = np.linspace(0, 1, by)[:, None]
        n[:by] = n[:by] * t + n[h:h + by] * (1 - t)
    return n[:h]


def wave(w: int, seed: int, waves=(1, 2, 3, 5, 8)) -> np.ndarray:
    """A wavy line 0…1 across `w` that repeats (whole waves only)."""
    rng = np.random.default_rng(seed)
    x = np.arange(w) / w
    y = sum(rng.uniform(0.4, 1) / k ** 0.7 * np.sin(2 * np.pi * (k * x + rng.random())) for k in waves)
    return (y - y.min()) / max(1e-6, np.ptp(y))


def shade(color, k: float):
    return tuple(int(max(0, min(255, c * k))) for c in color[:3])


def wraps(x: float, w: float, margin: float):
    """`x` and its copies one width left / right when it is near an edge (strips repeat)."""
    return [x] + ([x + w] if x < margin else []) + ([x - w] if x > w - margin else [])


def solid_below(texture: Image.Image, top: np.ndarray) -> Image.Image:
    """`texture` below the line `top` (px from the top, per column), transparent above it."""
    rows = np.arange(texture.height)[:, None]
    alpha = np.clip((rows - top[None, :]) * 1.5 + 0.5, 0, 1) * 255
    out = texture.convert('RGBA')
    out.putalpha(Image.fromarray(alpha.astype('uint8')))
    return out


def blade(d: ImageDraw.ImageDraw, x0: float, y0: float, angle: float, length: float, width: float, bend: float, color) -> None:
    """A grass blade from its foot `x0`, `y0`, leaning `angle` (radians from upright), bending `bend`, tapering."""
    left, right = [], []
    for i in range(9):
        t = i / 8
        a = angle + bend * t
        x = x0 + math.sin(angle) * length * t + bend * length * t * t * 0.5
        y = y0 - math.cos(angle) * length * t
        half = width * 0.5 * (1 - t) ** 0.8
        left.append((x - math.cos(a) * half, y - math.sin(a) * half))
        right.append((x + math.cos(a) * half, y + math.sin(a) * half))
    d.polygon(left + right[::-1], fill=color)


def blob(d: ImageDraw.ImageDraw, cx: float, cy: float, r: float, color, rx: float = 1.0) -> None:
    """A round shaded lump (a leaf cluster, a stone): dark rim, body, light from the upper left."""
    d.ellipse((cx - r * rx, cy - r, cx + r * rx, cy + r), fill=shade(color, 0.62))
    d.ellipse((cx - r * rx * 0.94, cy - r * 0.96, cx + r * rx * 0.86, cy + r * 0.8), fill=shade(color, 1.0))
    d.ellipse((cx - r * rx * 0.72, cy - r * 0.82, cx + r * rx * 0.1, cy - r * 0.1), fill=shade(color, 1.22))


def finish(big: Image.Image, size: int = 256, base: float | None = None) -> Image.Image:
    """Smaller (smooth), cut flat at `base` (px of the big picture), cut to what shows, at most `size` px."""
    if base is not None:
        arr = np.array(big)
        arr[int(base):, :, 3] = 0
        big = Image.fromarray(arr, 'RGBA')
    im = big.resize((big.width // SS, big.height // SS), Image.LANCZOS)
    box = im.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox()
    im = im.crop(box) if box else im
    k = size / max(im.size)
    return im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS) if k < 1 else im


def sandstone(w: int, h: int, dark, light, seed: int, bands: int = 5) -> Image.Image:
    """Layered rock seen from the side, repeating both ways."""
    n = tile_noise(w, h, 4, seed, both=True)
    warp = tile_noise(w, h, 2, seed + 1, both=True)
    yy = np.arange(h)[:, None] / h
    band = 0.5 + 0.5 * np.sin(2 * np.pi * (yy * bands + warp * 0.6))
    fine = tile_noise(w, h, 32, seed + 2, both=True)
    phase = (yy * bands * 2 + warp * 1.2) % 1
    seams = np.exp(-((phase - 0.5) / 0.035) ** 2)
    v = 0.42 * n + 0.28 * band + 0.3 * fine - 0.35 * seams
    v = (v - v.min()) / np.ptp(v)
    return tint(v, dark, light)


def gravel_ground(w: int, h: int, dark, light, seed: int, stones: int = 70) -> Image.Image:
    """Packed earth with pebbles, repeating both ways."""
    n = 0.7 * tile_noise(w, h, 5, seed, both=True) + 0.3 * tile_noise(w, h, 20, seed + 1, both=True)
    im = tint((n - n.min()) / np.ptp(n), dark, light).convert('RGBA')
    big = rgba(w * SS, h * SS)
    d = ImageDraw.Draw(big)
    rng = random.Random(seed)
    for _ in range(stones):
        x, y, r = rng.uniform(0, w), rng.uniform(0, h), rng.uniform(2, 6)
        c = shade(light, rng.uniform(0.75, 1.15))
        for xx in wraps(x, w, 8):
            for yy in wraps(y, h, 8):
                blob(d, xx * SS, yy * SS, r * SS, c, rx=rng.uniform(1.1, 1.5))
    im.alpha_composite(big.resize((w, h), Image.LANCZOS))
    return im.convert('RGB')


def lip(dark, light, grass, seed: int, blades: int = 140, tall=(0.32, 0.58), flowers=(), pebbles: int = 0, pads: int = 0, texture=None) -> Image.Image:
    """The strip along a top edge: the rock or earth below, grass (or weeds) growing up out of it."""
    w, h = STRIP
    rock = texture if texture is not None else tint(tile_noise(w, h, 6, seed), dark, light)
    top = h * (1 - SOLID) - wave(w, seed) * h * 0.05
    base = solid_below(rock, top)
    big = rgba(w * SS, h * SS)
    d = ImageDraw.Draw(big)
    rng = random.Random(seed)
    for _ in range(pebbles):
        x = rng.uniform(0, w)
        r = rng.uniform(6, 13)
        for xx in wraps(x, w, 20):
            blob(d, xx * SS, (top[int(x) % w] + r * 0.2) * SS, r * SS, shade(light, rng.uniform(0.85, 1.15)), rx=rng.uniform(1.1, 1.6))
    for _ in range(pads):
        x = rng.uniform(0, w)
        y = top[int(x) % w]
        for xx in wraps(x, w, 30):
            blob(d, xx * SS, (y - 16) * SS, 16 * SS, (96, 140, 70), rx=0.7)
            blob(d, (xx + 14) * SS, (y - 34) * SS, 12 * SS, (110, 152, 78), rx=0.7)
    for i in range(blades):
        x = rng.uniform(0, w)
        y0 = top[int(x) % w] + rng.uniform(4, 12)
        length = min(h * rng.uniform(*tall), y0 - h * 0.11)
        color = shade(rng.choice(grass), rng.uniform(0.72, 1.18))
        angle, width, bend = rng.uniform(-0.42, 0.42), rng.uniform(9, 16), rng.uniform(-0.5, 0.5)
        for xx in wraps(x, w, 60):
            blade(d, xx * SS, y0 * SS, angle, length * SS, width * SS, bend, color)
        if flowers and i % 9 == 0:
            fx = x + math.sin(angle) * length * 0.8
            fy = y0 - math.cos(angle) * length * 0.8
            c = rng.choice(flowers)
            for xx in wraps(fx, w, 20):
                d.ellipse(((xx - 7) * SS, (fy - 7) * SS, (xx + 7) * SS, (fy + 7) * SS), fill=c)
                d.ellipse(((xx - 2.5) * SS, (fy - 2.5) * SS, (xx + 2.5) * SS, (fy + 2.5) * SS), fill=(250, 210, 80))
    base.alpha_composite(big.resize((w, h), Image.LANCZOS))
    return base


def face(dark, light, seed: int, moss=None) -> Image.Image:
    """The strip along a cliff's face (drawn lying, its ragged broken edge up): rock, chips, cracks, a little moss."""
    w, h = STRIP
    rock = np.array(tint(tile_noise(w, h, 8, seed), dark, light), float)
    jag = 0.8 * wave(w, seed, (2, 3, 5, 8, 13)) + 0.2 * wave(w, seed + 1, (21, 34, 55))
    top = h * 0.64 - jag * h * 0.3
    dist = np.arange(h)[:, None] - top[None, :]
    light_k = 1 + 0.32 * np.exp(-np.clip(dist, 0, None) / 5) - 0.22 * np.exp(-((dist - 26) / 14) ** 2)
    rock *= light_k[..., None]
    base = solid_below(Image.fromarray(rock.clip(0, 255).astype('uint8')), top)
    big = rgba(w * SS, h * SS)
    d = ImageDraw.Draw(big)
    rng = random.Random(seed)
    for _ in range(18):
        x = rng.uniform(0, w)
        y = top[int(x) % w] + 6
        pts = [(x, y)]
        for _ in range(4):
            x += rng.uniform(-10, 10)
            y += rng.uniform(12, 22)
            pts.append((x, min(y, h - 2)))
        for dx in (0, w, -w):
            d.line([((px + dx) * SS, py * SS) for px, py in pts], fill=(*shade(dark, 0.7), 200), width=3 * SS)
    if moss:
        for _ in range(26):
            x = rng.uniform(0, w)
            y = top[int(x) % w] + rng.uniform(-2, 8)
            r = rng.uniform(5, 10)
            for xx in wraps(x, w, 20):
                blob(d, xx * SS, y * SS, r * SS, shade(moss, rng.uniform(0.85, 1.15)), rx=1.6)
    base.alpha_composite(big.resize((w, h), Image.LANCZOS))
    return base


def mist(seed: int) -> Image.Image:
    """A soft band of pale river mist, fading out on all four sides."""
    w, h = STRIP
    n = tile_noise(w, h, 5, seed)
    yy = np.linspace(-1, 1, h)[:, None]
    xx = np.linspace(-1, 1, w)[None, :]
    a = np.exp(-(yy / 0.42) ** 2) * (0.55 + 0.45 * n)
    a *= np.clip((1 - np.abs(xx)) / 0.2, 0, 1) * np.clip((1 - np.abs(yy)) / 0.25, 0, 1)
    arr = np.zeros((h, w, 4))
    arr[..., :3] = (236, 242, 247)
    arr[..., 3] = a * 215
    return Image.fromarray(arr.astype('uint8'), 'RGBA')


def tuft(seed: int, grass, blades: int = 16, flowers=(), clover: bool = False, heads: bool = False) -> Image.Image:
    w = h = 256 * SS
    big = rgba(w, h)
    d = ImageDraw.Draw(big)
    rng = random.Random(seed)
    base = h * 0.96
    if clover:
        for _ in range(5):
            x, y = w / 2 + rng.uniform(-70, 70) * SS, base - rng.uniform(10, 40) * SS
            for k in range(3):
                a = k * 2.1 + rng.random()
                blob(d, x + math.cos(a) * 9 * SS, y + math.sin(a) * 9 * SS, 10 * SS, (70, 128, 52))
    for i in range(blades):
        x = w / 2 + rng.uniform(-40, 40) * SS
        angle = rng.uniform(-0.75, 0.75)
        length = h * rng.uniform(0.5, 0.92)
        blade(d, x, base, angle, length, rng.uniform(14, 22) * SS, rng.uniform(-0.6, 0.6) - angle * 0.3, shade(rng.choice(grass), rng.uniform(0.75, 1.15)))
        if heads and i % 3 == 0:
            hx, hy = x + math.sin(angle) * length, base - math.cos(angle) * length
            d.ellipse((hx - 7 * SS, hy - 14 * SS, hx + 7 * SS, hy + 14 * SS), fill=shade(grass[0], 0.8))
    for k, c in enumerate(flowers):
        x = w / 2 + (k - (len(flowers) - 1) / 2) * 60 * SS
        y = base - rng.uniform(0.55, 0.75) * h
        d.line((x, base, x, y), fill=(80, 130, 50), width=4 * SS)
        for p in range(5):
            a = p * 2 * math.pi / 5
            d.ellipse((x + math.cos(a) * 11 * SS - 9 * SS, y + math.sin(a) * 11 * SS - 9 * SS, x + math.cos(a) * 11 * SS + 9 * SS, y + math.sin(a) * 11 * SS + 9 * SS), fill=c)
        d.ellipse((x - 7 * SS, y - 7 * SS, x + 7 * SS, y + 7 * SS), fill=(245, 200, 70))
    return finish(big, base=base)


def bush(seed: int, leaf, blobs: int = 26, flowers=(), w: int = 384, h: int = 256, round_: float = 1.0) -> Image.Image:
    W, H = w * SS, h * SS
    big = rgba(W, H)
    d = ImageDraw.Draw(big)
    rng = random.Random(seed)
    base = H * 0.97
    spots = []
    for _ in range(blobs):
        a = rng.uniform(math.pi, 2 * math.pi)
        r = rng.uniform(0.15, 1.0) ** 0.5
        size = rng.uniform(0.15, 0.24) * H
        x = W / 2 + math.cos(a) * r * W * 0.36
        y = min(base - size * 0.5, base + math.sin(a) * r * H * 0.72 * round_)
        spots.append((y, x, size))
    for y, x, size in sorted(spots):
        blob(d, x, y, size, shade(leaf, rng.uniform(0.85, 1.12)))
    for _ in range(len(flowers) * 4):
        y, x, size = rng.choice(spots)
        c = rng.choice(flowers)
        d.ellipse((x - 9 * SS, y - size * 0.6 - 9 * SS, x + 9 * SS, y - size * 0.6 + 9 * SS), fill=c)
    return finish(big, base=base)


def stones(seed: int, color, kind: str) -> Image.Image:
    W, H = 384 * SS, 256 * SS
    big = rgba(W, H)
    d = ImageDraw.Draw(big)
    rng = random.Random(seed)
    base = H * 0.95
    if kind == 'boulders':
        for x, r in ((0.36, 0.36), (0.62, 0.28), (0.82, 0.18)):
            blob(d, W * x, base - H * r * 0.75, H * r, shade(color, rng.uniform(0.9, 1.1)), rx=1.25)
    else:
        for _ in range(26):
            r = rng.uniform(0.05, 0.1) * H
            x = W / 2 + rng.uniform(-0.3, 0.3) * W
            y = base - r * 0.6 - (0.3 - abs(x / W - 0.5)) * H * 0.5 * rng.random()
            blob(d, x, y, r, shade(color, rng.uniform(0.8, 1.15)), rx=1.3)
        blob(d, W * 0.62, base - H * 0.28, H * 0.12, shade(color, 1.05), rx=2.6)
    return finish(big, base=base)


def cone(seed: int, w: int = 128, h: int = 256) -> Image.Image:
    W, H = w * SS, h * SS
    big = rgba(W, H)
    d = ImageDraw.Draw(big)
    orange, white = (238, 112, 34), (246, 244, 236)
    d.rectangle((W * 0.04, H * 0.9, W * 0.96, H * 0.98), fill=(60, 52, 46))
    top, bottom = H * 0.06, H * 0.9
    d.polygon([(W * 0.43, top), (W * 0.57, top), (W * 0.82, bottom), (W * 0.18, bottom)], fill=orange)
    d.polygon([(W * 0.44, top), (W * 0.48, top), (W * 0.36, bottom), (W * 0.24, bottom)], fill=shade(orange, 1.12))
    for a, b in ((0.3, 0.42), (0.58, 0.7)):
        ya, yb = top + (bottom - top) * a, top + (bottom - top) * b
        xa, xb = 0.07 + 0.25 * a, 0.07 + 0.25 * b
        d.polygon([(W * (0.5 - xa), ya), (W * (0.5 + xa), ya), (W * (0.5 + xb), yb), (W * (0.5 - xb), yb)], fill=white)
    return finish(big, base=H * 0.98)


def barrier(seed: int) -> Image.Image:
    W, H = 384 * SS, 256 * SS
    big = rgba(W, H)
    d = ImageDraw.Draw(big)
    for x in (0.18, 0.82):
        d.polygon([(W * (x - 0.02), H * 0.3), (W * (x + 0.02), H * 0.3), (W * (x + 0.08), H * 0.97), (W * (x - 0.08), H * 0.97)], fill=(70, 70, 74))
    top, bottom, left, right = H * 0.24, H * 0.52, W * 0.04, W * 0.96
    d.rectangle((left, top, right, bottom), fill=(246, 244, 236))
    stripe = (bottom - top) * 1.1
    x = left - stripe
    while x < right:
        d.polygon([(x, bottom), (x + stripe * 0.55, bottom), (x + stripe * 0.55 + (bottom - top), top), (x + (bottom - top), top)], fill=(206, 40, 36))
        x += stripe * 1.1
    big.paste((0, 0, 0, 0), (0, 0, int(left), int(H)))
    big.paste((0, 0, 0, 0), (int(right), 0, W, int(bottom + 1)))
    d.rectangle((left, top, right, bottom), outline=(60, 30, 26), width=4 * SS)
    for x in (0.18, 0.82):
        d.polygon([(W * (x - 0.02), H * 0.52), (W * (x + 0.02), H * 0.52), (W * (x + 0.08), H * 0.97), (W * (x - 0.08), H * 0.97)], fill=(70, 70, 74))
    return finish(big, base=H * 0.97)


def rubble(seed: int, kind: str) -> Image.Image:
    W, H = 384 * SS, 256 * SS
    big = rgba(W, H)
    d = ImageDraw.Draw(big)
    rng = random.Random(seed)
    base = H * 0.97
    if kind == 'bricks':
        for _ in range(34):
            x = W / 2 + rng.uniform(-0.38, 0.38) * W
            y = base - (0.42 - abs(x / W - 0.5)) * H * rng.uniform(0.3, 1.2)
            bw, bh, a = rng.uniform(40, 70) * SS, rng.uniform(20, 32) * SS, rng.uniform(-0.6, 0.6)
            c = rng.choice([(168, 72, 48), (150, 60, 42), (176, 170, 160), (140, 136, 128)])
            pts = [(-bw / 2, -bh / 2), (bw / 2, -bh / 2), (bw / 2, bh / 2), (-bw / 2, bh / 2)]
            pts = [(x + px * math.cos(a) - py * math.sin(a), min(base, y + px * math.sin(a) + py * math.cos(a))) for px, py in pts]
            d.polygon(pts, fill=shade(c, rng.uniform(0.85, 1.1)), outline=shade(c, 0.6))
    else:
        d.polygon([(W * 0.1, base - H * 0.1), (W * 0.92, base - H * 0.62), (W * 0.95, base - H * 0.56), (W * 0.14, base - H * 0.02)], fill=(176, 128, 72), outline=(110, 74, 40))
        for row, n in enumerate((3, 2)):
            for k in range(n):
                x0 = W * (0.12 + k * 0.26 + row * 0.13)
                y1 = base - row * H * 0.3
                d.rectangle((x0, y1 - H * 0.3, x0 + W * 0.25, y1), fill=(150, 148, 142), outline=(90, 88, 84), width=3 * SS)
                for hole in (0.28, 0.62):
                    d.rectangle((x0 + W * 0.25 * hole, y1 - H * 0.22, x0 + W * 0.25 * (hole + 0.18), y1 - H * 0.08), fill=(96, 94, 90))
    return finish(big, base=base)


def tree(seed: int, leaf, tall: bool) -> Image.Image:
    W, H = 256 * SS, 384 * SS
    big = rgba(W, H)
    d = ImageDraw.Draw(big)
    rng = random.Random(seed)
    base = H * 0.98
    d.polygon([(W * 0.46, base), (W * 0.54, base), (W * 0.52, H * 0.4), (W * 0.48, H * 0.4)], fill=(96, 66, 40))
    spots = []
    for _ in range(30):
        a = rng.uniform(0, 2 * math.pi)
        r = rng.uniform(0, 1) ** 0.5
        rx, ry, cy = (0.18, 0.38, 0.42) if tall else (0.32, 0.28, 0.36)
        spots.append((cy * H + math.sin(a) * r * ry * H, W / 2 + math.cos(a) * r * rx * W, rng.uniform(0.07, 0.11) * H))
    for y, x, size in sorted(spots):
        blob(d, x, y, size, shade(leaf, rng.uniform(0.85, 1.12)))
    return finish(big, size=384, base=base)


def fence(seed: int) -> Image.Image:
    W, H = 384 * SS, 128 * SS
    big = rgba(W, H)
    d = ImageDraw.Draw(big)
    wood = (150, 108, 64)
    for y in (0.32, 0.62):
        d.rectangle((W * 0.02, H * y, W * 0.98, H * (y + 0.12)), fill=wood, outline=shade(wood, 0.6), width=2 * SS)
    for x in (0.08, 0.5, 0.92):
        d.polygon([(W * (x - 0.035), H * 0.98), (W * (x + 0.035), H * 0.98), (W * (x + 0.035), H * 0.14), (W * x, H * 0.04), (W * (x - 0.035), H * 0.14)], fill=shade(wood, 0.9), outline=shade(wood, 0.55))
    return finish(big, base=H * 0.98)


def reeds(seed: int) -> Image.Image:
    w = h = 256 * SS
    big = rgba(w, h)
    d = ImageDraw.Draw(big)
    rng = random.Random(seed)
    base = h * 0.97
    for _ in range(14):
        x = w / 2 + rng.uniform(-50, 50) * SS
        blade(d, x, base, rng.uniform(-0.35, 0.35), h * rng.uniform(0.55, 0.9), rng.uniform(10, 16) * SS, rng.uniform(-0.4, 0.4), shade((92, 132, 60), rng.uniform(0.8, 1.15)))
    for _ in range(4):
        x = w / 2 + rng.uniform(-40, 40) * SS
        top = base - h * rng.uniform(0.7, 0.92)
        d.line((x, base, x, top), fill=(110, 120, 60), width=4 * SS)
        d.rounded_rectangle((x - 9 * SS, top + 10 * SS, x + 9 * SS, top + 60 * SS), 9 * SS, fill=(108, 66, 36))
    return finish(big, base=base)


def bricks_pallet(seed: int) -> Image.Image:
    W, H = 384 * SS, 256 * SS
    big = rgba(W, H)
    d = ImageDraw.Draw(big)
    base = H * 0.97
    wood = (170, 124, 72)
    d.rectangle((W * 0.06, base - H * 0.12, W * 0.94, base - H * 0.07), fill=wood, outline=shade(wood, 0.6))
    for x in (0.08, 0.47, 0.86):
        d.rectangle((W * x, base - H * 0.07, W * (x + 0.06), base), fill=shade(wood, 0.85))
    for row in range(5):
        y1 = base - H * 0.12 - row * H * 0.13
        off = (row % 2) * 0.07
        x = 0.08 + off
        while x < 0.9:
            x2 = min(0.92, x + 0.14)
            d.rectangle((W * x, y1 - H * 0.12, W * x2, y1), fill=(172, 70, 46), outline=(230, 214, 190), width=2 * SS)
            x = x2
    return finish(big, base=base)


def pipes(seed: int) -> Image.Image:
    W, H = 384 * SS, 256 * SS
    big = rgba(W, H)
    d = ImageDraw.Draw(big)
    base = H * 0.97
    r = H * 0.16
    for row, n in enumerate((4, 3, 2)):
        for k in range(n):
            cx = W / 2 + (k - (n - 1) / 2) * r * 2.02
            cy = base - r - row * r * 1.74
            d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(110, 116, 124))
            d.ellipse((cx - r * 0.92, cy - r * 0.92, cx + r * 0.8, cy + r * 0.8), fill=(176, 182, 190))
            d.ellipse((cx - r * 0.62, cy - r * 0.62, cx + r * 0.62, cy + r * 0.62), fill=(44, 46, 50))
    return finish(big, base=base)


def flower_patch(seed: int) -> Image.Image:
    W, H = 384 * SS, 256 * SS
    big = rgba(W, H)
    d = ImageDraw.Draw(big)
    rng = random.Random(seed)
    base = H * 0.97
    for _ in range(30):
        x = W / 2 + rng.uniform(-0.4, 0.4) * W
        blade(d, x, base, rng.uniform(-0.5, 0.5), H * rng.uniform(0.3, 0.6), rng.uniform(10, 16) * SS, rng.uniform(-0.4, 0.4), shade((86, 140, 56), rng.uniform(0.8, 1.15)))
    for k in range(9):
        x = W * (0.12 + k * 0.095) + rng.uniform(-10, 10) * SS
        y = base - H * rng.uniform(0.45, 0.8)
        d.line((x, base, x, y), fill=(80, 128, 50), width=3 * SS)
        poppy = k % 2 == 0
        r = (18 if poppy else 14) * SS
        if poppy:
            d.ellipse((x - r, y - r, x + r, y + r), fill=(214, 42, 36))
            d.ellipse((x - r * 0.3, y - r * 0.3, x + r * 0.3, y + r * 0.3), fill=(40, 30, 30))
        else:
            for p in range(7):
                a = p * 2 * math.pi / 7
                d.ellipse((x + math.cos(a) * r - 7 * SS, y + math.sin(a) * r - 7 * SS, x + math.cos(a) * r + 7 * SS, y + math.sin(a) * r + 7 * SS), fill=(250, 250, 244))
            d.ellipse((x - 7 * SS, y - 7 * SS, x + 7 * SS, y + 7 * SS), fill=(246, 196, 60))
    return finish(big, base=base)


def tray_top(seed: int) -> Image.Image:
    """The workbench's front edge: dark walnut below, the rounded lit oak edge, a few wood shavings."""
    w, h = STRIP
    walnut = tint(tile_noise(w, h, 6, seed), (58, 26, 10), (84, 44, 22))
    top = np.full(w, h * 0.38)
    base = solid_below(walnut, top)
    arr = np.array(base, float)
    rows = np.arange(h)[:, None] / h
    edge = (rows >= 0.38) & (rows < 0.66)
    t = np.clip((rows - 0.38) / 0.28, 0, 1)
    oak = np.array((214, 160, 96))[None, None, :] * (1.15 - 0.55 * t[..., None])
    grain = tile_noise(w, h, 24, seed + 1)[..., None]
    arr[..., :3] = np.where(edge[..., None], oak * (0.9 + 0.2 * grain), arr[..., :3])
    base = Image.fromarray(arr.clip(0, 255).astype('uint8'), 'RGBA')
    big = rgba(w * SS, h * SS)
    d = ImageDraw.Draw(big)
    rng = random.Random(seed)
    for _ in range(7):
        x = rng.uniform(0, w)
        for xx in wraps(x, w, 40):
            for k in range(3):
                r = (22 - k * 6) * SS
                d.arc((xx * SS - r, h * 0.38 * SS - r * 1.6, xx * SS + r, h * 0.38 * SS), 180 + k * 30, 360 + k * 20, fill=(236, 196, 140), width=4 * SS)
    base.alpha_composite(big.resize((w, h), Image.LANCZOS))
    return base


def dressing() -> None:
    """The 37 pictures of „Преливане към пейзажа“, until GPT's came (10.12.2026: all in `KEEP` now; rails' tiles are GPT's)."""
    green = [(64, 116, 40), (92, 146, 52), (130, 170, 64)]
    dry = [(176, 146, 78), (198, 168, 96), (150, 120, 62)]
    gold_rock = ((126, 84, 46), (224, 172, 108))
    red_rock = ((122, 50, 32), (212, 112, 72))
    quake_earth = ((118, 94, 68), (198, 170, 128))
    crane_earth = ((104, 74, 48), (188, 140, 92))
    # the shared ones (Мостостроител): golden sandstone and green grass, like the canyon of its landscape
    save('build', 'rock-top', lip(*gold_rock, green, 11, flowers=[(250, 250, 240), (246, 214, 70)], pebbles=6))
    save('build', 'rock-side', face(*gold_rock, 12, moss=(92, 132, 52)))
    save('build', 'mist', mist(13))
    save('build', 'tuft-1', tuft(14, green, flowers=[(246, 214, 70), (246, 214, 70)]))
    save('build', 'tuft-2', tuft(15, green, blades=12, clover=True))
    save('build', 'bush-1', bush(16, (72, 128, 46)))
    save('build', 'bush-2', bush(17, (64, 118, 44), blobs=30, flowers=[(250, 250, 244), (248, 236, 236)], round_=0.7))
    save('build', 'stone-1', stones(18, (196, 150, 98), 'boulders'))
    save('build', 'stone-2', stones(19, (186, 152, 112), 'heap'))
    save('bridge-builder', 'rock', sandstone(256, 256, *gold_rock, 20))
    # Рампа: red canyon at sunset, dry grass
    save('ramp', 'rock', sandstone(256, 256, *red_rock, 21))
    save('ramp', 'rock-top', lip(*red_rock, dry, 22, blades=110, pebbles=8, pads=3))
    save('ramp', 'rock-side', face(*red_rock, 23))
    save('ramp', 'tuft', tuft(24, dry, blades=18))
    save('ramp', 'shrub-1', bush(25, (128, 146, 110), blobs=34))
    save('ramp', 'shrub-2', bush(26, (138, 112, 70), blobs=22, flowers=[(236, 128, 40)], round_=0.8))
    # Земетресение: dusty building plot
    save('quake', 'ground', gravel_ground(256, 256, *quake_earth, 27))
    save('quake', 'ground-top', lip(*quake_earth, dry, 28, blades=40, tall=(0.2, 0.4), pebbles=40, texture=tint(tile_noise(*STRIP, 6, 28), *quake_earth)))
    save('quake', 'weeds', tuft(29, dry, blades=12, heads=True))
    save('quake', 'rubble-1', rubble(30, 'bricks'))
    save('quake', 'rubble-2', rubble(31, 'blocks'))
    save('quake', 'cone', cone(32, 256, 256))
    save('quake', 'barrier', barrier(33))
    # Камион с товар: meadow; the verge's earth is the GPT road's
    save('cargo-truck', 'ground-top', lip((80, 31, 7), (130, 75, 39), green, 34, blades=170, flowers=[(214, 42, 36), (250, 250, 244)]))
    save('cargo-truck', 'tree-1', tree(35, (74, 132, 48), tall=False))
    save('cargo-truck', 'tree-2', tree(36, (110, 154, 60), tall=True))
    save('cargo-truck', 'fence', fence(37))
    save('cargo-truck', 'bush', bush(38, (70, 130, 46)))
    save('cargo-truck', 'flowers', flower_patch(39))
    save('cargo-truck', 'reeds', reeds(40))
    # Кран: construction site in the evening
    save('crane', 'ground', gravel_ground(256, 256, *crane_earth, 41))
    save('crane', 'ground-top', lip(*crane_earth, dry, 42, blades=50, tall=(0.2, 0.42), pebbles=36, texture=tint(tile_noise(*STRIP, 6, 42), *crane_earth)))
    save('crane', 'bricks', bricks_pallet(43))
    save('crane', 'pipes', pipes(44))
    save('crane', 'barrier', barrier(45))
    save('crane', 'cone', cone(46))
    # Верижна машина: the workbench
    save('contraption', 'tray-top', tray_top(47))


# ------------------------------------------------------------------ the crane's tower (Martin: its base on the right)

CRANE_YELLOW = (214, 156, 22)


def crane_mast() -> Image.Image:
    """One section of the tower's lattice mast, side view: it repeats top to bottom without a seam (three bays)."""
    W, H = 96 * SS, 288 * SS
    big = rgba(W, H)
    d = ImageDraw.Draw(big)
    bay = H / 3
    left, right = (W * 0.06, W * 0.2), (W * 0.8, W * 0.94)
    for k in range(4):
        y = k * bay
        d.rectangle((left[0], y - 4 * SS, right[1], y + 4 * SS), fill=shade(CRANE_YELLOW, 0.92))
        if k < 3:
            d.line((left[1], y + 3 * SS, right[0], y + bay - 3 * SS), fill=shade(CRANE_YELLOW, 0.82), width=7 * SS)
    for x0, x1 in (left, right):
        d.rectangle((x0, 0, x1, H), fill=CRANE_YELLOW)
        d.rectangle((x0, 0, x0 + (x1 - x0) * 0.35, H), fill=shade(CRANE_YELLOW, 1.14))
        d.rectangle((x1 - (x1 - x0) * 0.25, 0, x1, H), fill=shade(CRANE_YELLOW, 0.78))
        for k in range(4):
            cx, cy = (x0 + x1) / 2, k * bay
            d.ellipse((cx - 4 * SS, cy - 4 * SS, cx + 4 * SS, cy + 4 * SS), fill=(90, 66, 20))
    return big.resize((W // SS, H // SS), Image.LANCZOS)


def crane_base() -> Image.Image:
    """The tower's footing: a concrete slab and pedestal with the mast's yellow foot brackets, flat at the bottom."""
    W, H = 320 * SS, 160 * SS
    big = rgba(W, H)
    d = ImageDraw.Draw(big)
    concrete = (156, 150, 140)
    d.polygon([(W * 0.04, H * 0.6), (W * 0.96, H * 0.6), (W, H * 0.97), (0, H * 0.97)], fill=concrete)
    d.rectangle((W * 0.04, H * 0.6, W * 0.96, H * 0.66), fill=shade(concrete, 1.14))
    d.rectangle((W * 0.24, H * 0.3, W * 0.76, H * 0.6), fill=shade(concrete, 0.9))
    d.rectangle((W * 0.24, H * 0.3, W * 0.76, H * 0.35), fill=shade(concrete, 1.1))
    for x in (0.31, 0.69):
        d.polygon([(W * (x - 0.05), H * 0.3), (W * (x + 0.05), H * 0.3), (W * (x + 0.02), H * 0.02), (W * (x - 0.02), H * 0.02)], fill=CRANE_YELLOW)
        d.polygon([(W * (x - 0.05), H * 0.3), (W * (x - 0.02), H * 0.3), (W * (x - 0.02), H * 0.02)], fill=shade(CRANE_YELLOW, 1.14))
        for bx in (x - 0.035, x + 0.035):
            d.ellipse((W * bx - 4 * SS, H * 0.26 - 4 * SS, W * bx + 4 * SS, H * 0.26 + 4 * SS), fill=(70, 66, 60))
    for x in (0.1, 0.9):
        d.rectangle((W * (x - 0.06), H * 0.42, W * (x + 0.06), H * 0.6), fill=shade(concrete, 0.8))
        d.rectangle((W * (x - 0.06), H * 0.42, W * (x + 0.06), H * 0.46), fill=shade(concrete, 1.0))
    return finish(big, size=320, base=H * 0.97)


def crane_cab() -> Image.Image:
    """The operator's cab on the slewing ring at the top of the mast, side view, its window towards the jib (left)."""
    W, H = 200 * SS, 160 * SS
    big = rgba(W, H)
    d = ImageDraw.Draw(big)
    d.rounded_rectangle((W * 0.12, H * 0.8, W * 0.88, H * 0.96), radius=6 * SS, fill=(66, 64, 62))
    d.rectangle((W * 0.12, H * 0.8, W * 0.88, H * 0.84), fill=(110, 106, 100))
    d.rounded_rectangle((W * 0.06, H * 0.1, W * 0.94, H * 0.8), radius=10 * SS, fill=CRANE_YELLOW)
    d.rounded_rectangle((W * 0.06, H * 0.1, W * 0.94, H * 0.2), radius=10 * SS, fill=shade(CRANE_YELLOW, 1.14))
    d.rectangle((W * 0.86, H * 0.2, W * 0.94, H * 0.8), fill=shade(CRANE_YELLOW, 0.8))
    d.polygon([(W * 0.12, H * 0.26), (W * 0.56, H * 0.26), (W * 0.56, H * 0.62), (W * 0.18, H * 0.62)], fill=(120, 168, 196))
    d.polygon([(W * 0.2, H * 0.26), (W * 0.3, H * 0.26), (W * 0.22, H * 0.62), (W * 0.16, H * 0.62)], fill=(190, 220, 236))
    d.rectangle((W * 0.62, H * 0.26, W * 0.8, H * 0.74), outline=shade(CRANE_YELLOW, 0.75), width=3 * SS)
    d.ellipse((W * 0.75 - 3 * SS, H * 0.5 - 3 * SS, W * 0.75 + 3 * SS, H * 0.5 + 3 * SS), fill=(80, 60, 20))
    return finish(big, size=200, base=H * 0.96)


def crane_tower() -> None:
    """The tower of „Кран“ on the right: the mast (repeats upwards), its footing and the cab under the jib."""
    save('crane', 'mast', crane_mast())
    save('crane', 'base', crane_base())
    save('crane', 'cab', crane_cab())


# ------------------------------------------------------------------ rolling billiard balls, the rails' frame, the slingshot's earth

def ball_colors(n: int) -> tuple:
    """The colour of GPT's ball `n` (its band on a striped one): the middle of a ring outside its white circle."""
    a = np.asarray(Image.open(ROOT / 'billiards' / f'ball-{n}@2x.webp').convert('RGBA')).astype(float)
    h, w = a.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    d = np.hypot(xx - w / 2, yy - h / 2) / (w / 2)
    ring = (d > 0.45) & (d < 0.62) & (a[..., 3] > 200)
    if n > 8:
        ring &= np.abs(yy - h / 2) < h * 0.16  # the band only, not the white caps
    return tuple(int(v) for v in np.median(a[ring][:, :3], axis=0))


def number_font(size: int):
    """A heavy serif for the numbers (the first font found), else Pillow's own."""
    for name in ('georgiab.ttf', 'DejaVuSerif-Bold.ttf', 'timesbd.ttf', 'LiberationSerif-Bold.ttf'):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default(size)


def ball_skin(n: int) -> Image.Image:
    """Ball n's flat skin, repeating both ways (one repeat = half the ball's way round): its colour (or white with
    its band, 9–15), a white circle with its number in the middle."""
    S = 128 * SS
    color = ball_colors(n)
    white = (242, 236, 222)
    im = Image.new('RGB', (S, S), white if n > 8 else color)
    d = ImageDraw.Draw(im)
    if n > 8:
        band = S * 0.32
        d.rectangle((0, S / 2 - band / 2, S, S / 2 + band / 2), fill=color)
    r = S * 0.115
    d.ellipse((S / 2 - r, S / 2 - r, S / 2 + r, S / 2 + r), fill=(248, 244, 234))
    font = number_font(int(r * (1.25 if n < 10 else 1.0)))
    d.text((S / 2, S / 2 + r * 0.04), str(n), font=font, fill=(20, 20, 20), anchor='mm')
    return im.resize((S // SS, S // SS), Image.LANCZOS)


def ball_shade() -> Image.Image:
    """The light of a ball, laid over a skin: the GPT cue ball's light and shade against its own middle tone
    (darker = black, lighter = white, both see-through), cut round."""
    cue = Image.open(ROOT / 'billiards' / 'ball-cue@2x.webp').convert('RGBA')
    a = np.asarray(cue).astype(float)
    h, w = a.shape[:2]
    lum = a[..., :3].mean(axis=2)
    yy, xx = np.mgrid[0:h, 0:w]
    d = np.hypot(xx + 0.5 - w / 2, yy + 0.5 - h / 2) / (w / 2)
    base = np.median(lum[(d > 0.25) & (d < 0.55) & (a[..., 3] > 200)])
    k = lum / base
    out = np.zeros((h, w, 4))
    dark = k < 1
    out[dark, 3] = np.clip((1 - k[dark]) * 1.6, 0, 0.85) * 255
    out[~dark, :3] = 255
    out[~dark, 3] = np.clip((k[~dark] - 1) * 4, 0, 0.75) * 255
    out[..., 3] *= a[..., 3] / 255
    return Image.fromarray(out.astype(np.uint8), 'RGBA')


def billiards_roll() -> None:
    """The rolling balls of „Билярд“: 15 skins and the light over them."""
    for n in range(1, 16):
        save('billiards', f'skin-{n}', ball_skin(n))
    save('billiards', 'ball-shade', ball_shade())


def rails_frame() -> None:
    """The frame round a tile of „Релси“, seen from above: a thin walnut border, a gold line inside, brass rivets in the corners."""
    S = 256 * SS
    big = rgba(S, S)
    d = ImageDraw.Draw(big)
    t = S * 0.055
    d.rectangle((0, 0, S - 1, S - 1), outline=(92, 60, 34), width=int(t))
    d.rectangle((t * 0.25, t * 0.25, S - 1 - t * 0.25, S - 1 - t * 0.25), outline=(124, 84, 48), width=int(t * 0.3))
    d.rectangle((t, t, S - 1 - t, S - 1 - t), outline=(214, 178, 96), width=max(2, int(t * 0.22)))
    for cx in (t / 2, S - t / 2):
        for cy in (t / 2, S - t / 2):
            r = t * 0.42
            d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(196, 156, 72))
            d.ellipse((cx - r * 0.45, cy - r * 0.6, cx + r * 0.1, cy - r * 0.1), fill=(240, 214, 150))
    save('rails', 'frame', big.resize((S // SS, S // SS), Image.LANCZOS))


def slingshot_earth() -> None:
    """The earth under „Прашка“'s ground strip, repeating both ways, in the colours of the strip's own soil."""
    strip = np.asarray(Image.open(ROOT / 'slingshot' / 'ground@2x.webp').convert('RGBA')).astype(float)
    soil = strip[int(strip.shape[0] * 0.62):][..., :3].reshape(-1, 3)
    lum = soil.mean(axis=1)
    dark = tuple(int(v) for v in np.percentile(soil[lum < np.median(lum)], 50, axis=0))
    light = tuple(int(v) for v in np.percentile(soil[lum >= np.median(lum)], 60, axis=0))
    save('slingshot', 'earth', gravel_ground(256, 256, dark, light, 61, stones=40))


# ------------------------------------------------------------------ „Канонада“


def cannon_carriage() -> Image.Image:
    """A wooden gun carriage seen from the side, facing right: a trail beam down to the left, a cheek plate, one big
    spoked wheel whose hub is where the barrel's pivot sits (15 of 31 px above the ground line, 3 px under it)."""
    W, H = 256 * SS, 172 * SS
    big = rgba(W, H)
    d = ImageDraw.Draw(big)
    k = H / 31
    hub = (W * 0.52, H - (3 + 15) * k)
    wood, dark, iron = (122, 80, 44), (74, 48, 26), (60, 58, 56)
    d.polygon([(W * 0.02, H - 4 * k), (W * 0.1, H - 7.5 * k), (hub[0] + 4 * k, hub[1] - 4 * k), (hub[0] + 5 * k, hub[1] + 3 * k), (W * 0.06, H - 2.5 * k)], fill=wood)
    d.line([(W * 0.06, H - 5 * k), (hub[0], hub[1])], fill=dark, width=int(0.8 * k))
    d.rounded_rectangle((hub[0] - 9 * k, hub[1] - 6 * k, hub[0] + 8 * k, hub[1] + 4 * k), int(2 * k), fill=wood, outline=dark, width=int(0.6 * k))
    r = 14 * k
    d.ellipse((hub[0] - r, hub[1] - r, hub[0] + r, hub[1] + r), outline=iron, width=int(1.8 * k))
    d.ellipse((hub[0] - r + 1.6 * k, hub[1] - r + 1.6 * k, hub[0] + r - 1.6 * k, hub[1] + r - 1.6 * k), outline=wood, width=int(1.6 * k))
    for i in range(10):
        a = i * math.pi / 5
        d.line([hub, (hub[0] + math.cos(a) * (r - 2.5 * k), hub[1] + math.sin(a) * (r - 2.5 * k))], fill=wood, width=int(1.1 * k))
    d.ellipse((hub[0] - 3 * k, hub[1] - 3 * k, hub[0] + 3 * k, hub[1] + 3 * k), fill=(196, 156, 72), outline=dark, width=int(0.5 * k))
    return shine(big.resize((W // SS, H // SS), Image.LANCZOS), 0.18, 0.2)


def cannon_barrel() -> Image.Image:
    """A bronze barrel seen from the side, muzzle to the right: the breech and its knob on the left, the trunnion (where it
    turns) 24 % from the left, rings, a flared muzzle."""
    W, H = 288 * SS, 98 * SS
    big = rgba(W, H)
    d = ImageDraw.Draw(big)
    mid = H / 2
    bronze, dark, light = (168, 118, 52), (96, 62, 26), (226, 184, 104)
    d.ellipse((0, mid - H * 0.16, W * 0.07, mid + H * 0.16), fill=bronze, outline=dark, width=SS * 2)
    d.polygon([(W * 0.05, mid - H * 0.42), (W * 0.92, mid - H * 0.27), (W * 0.92, mid + H * 0.27), (W * 0.05, mid + H * 0.42)], fill=bronze)
    d.rounded_rectangle((W * 0.88, mid - H * 0.36, W * 0.99, mid + H * 0.36), SS * 6, fill=bronze, outline=dark, width=SS * 2)
    for x in (0.08, 0.36, 0.62):
        y = 0.42 - (x - 0.05) * 0.17
        d.rectangle((W * x, mid - H * (y + 0.03), W * (x + 0.035), mid + H * (y + 0.03)), fill=light, outline=dark, width=SS)
    d.line([(W * 0.06, mid - H * 0.25), (W * 0.9, mid - H * 0.16)], fill=light, width=SS * 4)
    d.ellipse((W * 0.237 - H * 0.16, mid - H * 0.16, W * 0.237 + H * 0.16, mid + H * 0.16), fill=dark, outline=(60, 40, 20), width=SS * 2)
    return big.resize((W // SS, H // SS), Image.LANCZOS)


def cannon_shell() -> Image.Image:
    S = 64 * SS
    big = rgba(S, S)
    d = ImageDraw.Draw(big)
    d.ellipse((SS, SS, S - SS, S - SS), fill=(46, 46, 50))
    d.ellipse((S * 0.2, S * 0.16, S * 0.52, S * 0.44), fill=(120, 122, 128))
    d.ellipse((S * 0.27, S * 0.22, S * 0.4, S * 0.33), fill=(196, 198, 204))
    return big.resize((S // SS, S // SS), Image.LANCZOS)


def cannon_blast() -> Image.Image:
    """A burst of fire and smoke, round, on a clear background."""
    S = 256 * SS
    big = rgba(S, S)
    d = ImageDraw.Draw(big)
    rng = random.Random(71)
    c = S / 2
    for _ in range(14):
        a = rng.uniform(0, 6.28)
        r = rng.uniform(0.18, 0.3) * S
        x, y = c + math.cos(a) * S * 0.2, c + math.sin(a) * S * 0.16
        d.ellipse((x - r, y - r, x + r, y + r), fill=(84, 72, 62, 210))
    for color, size in (((232, 96, 30, 235), 0.34), ((250, 170, 50, 240), 0.25), ((255, 232, 150, 250), 0.13)):
        for _ in range(7):
            a = rng.uniform(0, 6.28)
            x, y = c + math.cos(a) * S * size * 0.4, c + math.sin(a) * S * size * 0.35
            r = size * S * rng.uniform(0.55, 0.8)
            d.ellipse((x - r, y - r, x + r, y + r), fill=color)
    return big.filter(ImageFilter.GaussianBlur(SS * 3)).resize((S // SS, S // SS), Image.LANCZOS)


def cannon_flag(color, line) -> Image.Image:
    """A pennant on a thin pole: the pole near the left edge, the pennant flying to the right from its top."""
    W, H = 96 * SS, 170 * SS
    big = rgba(W, H)
    d = ImageDraw.Draw(big)
    d.rectangle((W * 0.1, H * 0.04, W * 0.17, H), fill=(92, 62, 34))
    d.ellipse((W * 0.06, 0, W * 0.21, H * 0.06), fill=(214, 178, 96))
    pts = [(W * 0.17, H * 0.07), (W * 0.62, H * 0.14), (W * 0.96, H * 0.2), (W * 0.6, H * 0.27), (W * 0.17, H * 0.36)]
    d.polygon(pts, fill=color)
    d.line(pts + [pts[0]], fill=line, width=SS * 3)
    return shine(big.resize((W // SS, H // SS), Image.LANCZOS), 0.15, 0.15)


def cannons() -> None:
    g = 'cannons'
    im = sky(720, 1080, (110, 150, 196), (238, 214, 180), seed=81, clouds=6)
    im = hills(im, 0.8, 0.22, (128, 140, 120, 255), 82, 1.6)
    im = hills(im, 0.88, 0.16, (98, 118, 86, 255), 83, 2.4)
    im = hills(im, 0.96, 0.12, (78, 96, 64, 255), 84, 3.2)
    save(g, 'background', cover(im.convert('RGB'), 760, 1536))
    strip = Image.open(ROOT / 'slingshot' / 'ground@2x.webp').convert('RGBA')
    save(g, 'ground', strip)
    soil = np.asarray(strip).astype(float)[int(strip.height * 0.62):][..., :3].reshape(-1, 3)
    lum = soil.mean(axis=1)
    dark = tuple(int(v) for v in np.percentile(soil[lum < np.median(lum)], 50, axis=0))
    light = tuple(int(v) for v in np.percentile(soil[lum >= np.median(lum)], 60, axis=0))
    save(g, 'earth', gravel_ground(256, 256, dark, light, 85, stones=40))
    save(g, 'carriage', cannon_carriage())
    save(g, 'barrel', cannon_barrel())
    save(g, 'shell', cannon_shell())
    save(g, 'blast', cannon_blast())
    save(g, 'flag-gold', cannon_flag((214, 172, 64), (120, 88, 24)))
    save(g, 'flag-red', cannon_flag((184, 46, 40), (96, 20, 16)))


# ------------------------------------------------------------------ Бисерна змия (seen from above)

# ruby, amber, emerald, sapphire, amethyst, pearl – the order of the game's colours (pearlSnakePearl1 … 6)
PEARLS = [(200, 40, 52), (236, 164, 36), (40, 160, 92), (44, 108, 216), (142, 74, 186), (236, 230, 216)]
# a small mark on each, so the colours are told apart without colour too: ◆ ● ▲ ■ ★ (pearl: none)
PEARL_MARKS = ['diamond', 'dot', 'triangle', 'square', 'star', None]


def sphere(size: int, color, light=(-0.45, -0.55)) -> Image.Image:
    """A glossy glass ball filling `size` px: lit from the upper left, a darker rim, a sharp highlight."""
    yy, xx = np.mgrid[0:size, 0:size]
    r = size / 2 - 1
    nx = (xx + 0.5 - size / 2) / r
    ny = (yy + 0.5 - size / 2) / r
    d2 = nx * nx + ny * ny
    inside = d2 <= 1
    nz = np.sqrt(np.clip(1 - d2, 0, 1))
    lx, ly = light
    lz = math.sqrt(max(0.0, 1 - lx * lx - ly * ly))
    lambert = np.clip(nx * lx + ny * ly + nz * lz, 0, 1)
    # light through the glass on the far side (lower right), the rim darker
    glow = np.clip(-(nx * lx + ny * ly), 0, 1) ** 2 * 0.35
    k = 0.32 + 0.78 * lambert + glow * (1 - nz)
    rim = np.clip((d2 - 0.78) / 0.22, 0, 1) * 0.35
    base = np.array(color, float)
    rgb = base[None, None, :] * (k * (1 - rim))[..., None]
    spec = np.clip((nx * lx + ny * ly + nz * lz - 0.93) / 0.07, 0, 1) ** 2
    rgb = rgb + (255 - rgb) * spec[..., None] * 0.95
    alpha = np.clip((1 - np.sqrt(d2)) * r * 1.5, 0, 1) * 255
    out = np.dstack([rgb.clip(0, 255), alpha * inside]).astype('uint8')
    return Image.fromarray(out, 'RGBA')


def pearl_mark(im: Image.Image, kind: str | None, color) -> Image.Image:
    """A small engraved mark in the ball's middle (a lighter shape with a dark edge)."""
    if kind is None:
        return im
    S = im.width
    layer = rgba(S, S)
    d = ImageDraw.Draw(layer)
    c = S / 2
    r = S * 0.17
    if kind == 'diamond':
        pts = [(c, c - r * 1.2), (c + r, c), (c, c + r * 1.2), (c - r, c)]
    elif kind == 'triangle':
        pts = [(c, c - r * 1.15), (c + r * 1.1, c + r * 0.8), (c - r * 1.1, c + r * 0.8)]
    elif kind == 'square':
        pts = [(c - r * 0.85, c - r * 0.85), (c + r * 0.85, c - r * 0.85), (c + r * 0.85, c + r * 0.85), (c - r * 0.85, c + r * 0.85)]
    elif kind == 'star':
        pts = [(c + math.cos(-math.pi / 2 + i * math.pi / 5) * (r * 1.2 if i % 2 == 0 else r * 0.5), c + math.sin(-math.pi / 2 + i * math.pi / 5) * (r * 1.2 if i % 2 == 0 else r * 0.5)) for i in range(10)]
    else:
        pts = None
    light = tuple(min(255, int(v * 0.55 + 255 * 0.45)) for v in color) + (150,)
    dark = shade(color, 0.45) + (170,)
    if pts:
        d.polygon(pts, fill=light, outline=dark, width=max(1, S // 40))
    else:
        d.ellipse((c - r * 0.8, c - r * 0.8, c + r * 0.8, c + r * 0.8), fill=light, outline=dark, width=max(1, S // 40))
    return Image.alpha_composite(im, layer)


def snake_scales(w: int, h: int, seed: int) -> np.ndarray:
    """Scales seen from above: 0…1, a little rounded lump per scale in offset rows."""
    yy, xx = np.mgrid[0:h, 0:w].astype(float)
    s = 9 * SS
    row = np.floor(yy / s)
    xo = xx + (row % 2) * s / 2
    fx = (xo % s) / s - 0.5
    fy = (yy % s) / s - 0.5
    lump = np.clip(1 - (fx * fx + fy * fy) * 3.2, 0, 1)
    rng = np.random.default_rng(seed)
    return np.clip(lump * 0.8 + rng.random((h, w)) * 0.08, 0, 1)


def snake_head() -> Image.Image:
    """The head from above, snout to the right: wide jaws at the back, emerald scales, a gold stripe, amber eyes, a forked tongue."""
    W, H = 136 * SS, 112 * SS
    mask = Image.new('L', (W, H), 0)
    md = ImageDraw.Draw(mask)
    md.ellipse((W * 0.02, H * 0.12, W * 0.62, H * 0.88), fill=255)
    md.ellipse((W * 0.32, H * 0.22, W * 0.86, H * 0.78), fill=255)
    md.ellipse((W * 0.6, H * 0.3, W * 0.9, H * 0.7), fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(SS))
    scales = snake_scales(W, H, 5)
    yy = np.mgrid[0:H, 0:W][0] / H
    stripe = np.exp(-((yy - 0.5) / 0.09) ** 2)
    base = tint(scales, (22, 92, 52), (70, 170, 92))
    arr = np.array(base, float)
    gold = np.array((214, 176, 70), float)
    arr = arr * (1 - stripe[..., None] * 0.65) + gold * stripe[..., None] * 0.65
    body = Image.fromarray(arr.clip(0, 255).astype('uint8')).convert('RGBA')
    body.putalpha(mask)
    d = ImageDraw.Draw(body)
    # a darker rim all round (from the mask's edge)
    edge = mask.filter(ImageFilter.FIND_EDGES).filter(ImageFilter.GaussianBlur(SS))
    rim = Image.new('RGBA', (W, H), (10, 40, 22, 0))
    rim.putalpha(edge.point(lambda a: min(255, a * 3)))
    body = Image.alpha_composite(body, rim)
    d = ImageDraw.Draw(body)
    for ey in (0.27, 0.73):
        cx, cy, r = W * 0.68, H * ey, H * 0.085
        d.ellipse((cx - r * 1.25, cy - r * 1.1, cx + r * 1.25, cy + r * 1.1), fill=(16, 40, 22))
        d.ellipse((cx - r, cy - r * 0.85, cx + r, cy + r * 0.85), fill=(240, 176, 40))
        d.ellipse((cx - r * 0.22, cy - r * 0.8, cx + r * 0.22, cy + r * 0.8), fill=(20, 16, 10))
        d.ellipse((cx - r * 0.6, cy - r * 0.6, cx - r * 0.2, cy - r * 0.25), fill=(255, 250, 220))
    # nostrils and the tongue
    for ny in (0.43, 0.57):
        d.ellipse((W * 0.85, H * ny - SS * 3, W * 0.87, H * ny + SS * 3), fill=(12, 36, 20))
    tongue = (196, 40, 52)
    d.line([(W * 0.88, H * 0.5), (W * 0.95, H * 0.5)], fill=tongue, width=SS * 4)
    d.line([(W * 0.95, H * 0.5), (W * 0.995, H * 0.43)], fill=tongue, width=SS * 3)
    d.line([(W * 0.95, H * 0.5), (W * 0.995, H * 0.57)], fill=tongue, width=SS * 3)
    return shine(body.resize((W // SS, H // SS), Image.LANCZOS), 0.12, 0.12)


def snake_tail() -> Image.Image:
    """The tip of the tail from above: wide at the right (where the last pearl is), a point at the left."""
    W, H = 120 * SS, 72 * SS
    mask = Image.new('L', (W, H), 0)
    pts = [(W * 0.02, H * 0.5)]
    for i in range(21):
        t = i / 20
        x = W * (0.02 + 0.96 * t)
        half = H * 0.46 * t ** 0.8
        pts.append((x, H * 0.5 - half))
    pts += [(W * 0.98, H * 0.5)] + [(x, H - y) for x, y in reversed(pts[1:])]
    ImageDraw.Draw(mask).polygon(pts, fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(SS))
    yy = np.mgrid[0:H, 0:W][0] / H
    stripe = np.exp(-((yy - 0.5) / 0.1) ** 2)
    arr = np.array(tint(snake_scales(W, H, 6), (22, 92, 52), (70, 170, 92)), float)
    arr = arr * (1 - stripe[..., None] * 0.6) + np.array((214, 176, 70), float) * stripe[..., None] * 0.6
    body = Image.fromarray(arr.clip(0, 255).astype('uint8')).convert('RGBA')
    body.putalpha(mask)
    return shine(body.resize((W // SS, H // SS), Image.LANCZOS), 0.12, 0.12)


def pearl_shooter() -> Image.Image:
    """The launcher from above: a round bronze body with a gold rim and gems, its open mouth at the top."""
    S = 128 * SS
    big = rgba(S, S)
    d = ImageDraw.Draw(big)
    c = S / 2
    # the mouth: a short gold barrel up
    d.rounded_rectangle((c - S * 0.16, S * 0.01, c + S * 0.16, c), S * 0.05, fill=(150, 112, 40))
    d.rounded_rectangle((c - S * 0.12, S * 0.03, c + S * 0.12, c), S * 0.04, fill=(214, 176, 82))
    d.ellipse((c - S * 0.1, S * 0.02, c + S * 0.1, S * 0.12), fill=(40, 28, 14))
    r = S * 0.4
    d.ellipse((c - r, c - r, c + r, c + r), fill=(108, 74, 30))
    d.ellipse((c - r * 0.95, c - r * 0.95, c + r * 0.95, c + r * 0.95), fill=(206, 166, 70))
    d.ellipse((c - r * 0.8, c - r * 0.8, c + r * 0.8, c + r * 0.8), fill=(128, 88, 36))
    d.ellipse((c - r * 0.62, c - r * 0.62, c + r * 0.62, c + r * 0.62), fill=(60, 40, 18))
    # gems round the rim
    for i, color in enumerate(PEARLS):
        a = math.pi / 2 + (i + 0.5) * 2 * math.pi / 6
        x, y = c + math.cos(a) * r * 0.88, c + math.sin(a) * r * 0.88
        g = S * 0.035
        d.ellipse((x - g, y - g, x + g, y + g), fill=shade(color, 0.6))
        d.ellipse((x - g * 0.75, y - g * 0.75, x + g * 0.6, y + g * 0.6), fill=color)
    return shine(big.resize((S // SS, S // SS), Image.LANCZOS), 0.18, 0.2)


def pearl_burrow() -> Image.Image:
    """The hole the snake comes out of, from above: a ring of mossy stones, dark inside, open to the right."""
    S = 112 * SS
    big = rgba(S, S)
    d = ImageDraw.Draw(big)
    c = S / 2
    rng = random.Random(14)
    d.ellipse((c - S * 0.36, c - S * 0.36, c + S * 0.36, c + S * 0.36), fill=(18, 16, 12, 255))
    for i in range(13):
        a = (i / 13) * 2 * math.pi
        if abs(math.atan2(math.sin(a), math.cos(a))) < 0.55:
            continue
        x, y = c + math.cos(a) * S * 0.38, c + math.sin(a) * S * 0.38
        r = S * rng.uniform(0.08, 0.11)
        blob(d, x, y, r, rng.choice([(118, 110, 96), (98, 104, 84), (132, 120, 100)]), rx=rng.uniform(0.9, 1.2))
    for _ in range(9):
        a = rng.uniform(0.7, 5.6)
        x, y = c + math.cos(a) * S * 0.42, c + math.sin(a) * S * 0.42
        r = S * 0.04
        d.ellipse((x - r, y - r, x + r, y + r), fill=(64, 112, 48, 220))
    return big.filter(ImageFilter.GaussianBlur(SS * 0.6)).resize((S // SS, S // SS), Image.LANCZOS)


def pearl_treasure() -> Image.Image:
    """The treasure at the track's end, from above: a round gold bowl heaped with coins and gems."""
    S = 120 * SS
    big = rgba(S, S)
    d = ImageDraw.Draw(big)
    c = S / 2
    rng = random.Random(21)
    d.ellipse((c - S * 0.47, c - S * 0.47, c + S * 0.47, c + S * 0.47), fill=(110, 78, 24))
    d.ellipse((c - S * 0.43, c - S * 0.43, c + S * 0.43, c + S * 0.43), fill=(222, 182, 80))
    d.ellipse((c - S * 0.36, c - S * 0.36, c + S * 0.36, c + S * 0.36), fill=(150, 108, 34))
    for _ in range(46):
        a = rng.uniform(0, 6.28)
        rr = S * 0.3 * math.sqrt(rng.random())
        x, y = c + math.cos(a) * rr, c + math.sin(a) * rr
        r = S * rng.uniform(0.045, 0.06)
        d.ellipse((x - r, y - r, x + r, y + r), fill=(160, 120, 36))
        d.ellipse((x - r * 0.85, y - r * 0.85, x + r * 0.8, y + r * 0.8), fill=(238, 200, 90))
    for color in PEARLS[:5]:
        a = rng.uniform(0, 6.28)
        rr = S * 0.22 * math.sqrt(rng.random())
        x, y = c + math.cos(a) * rr, c + math.sin(a) * rr
        g = S * 0.055
        d.polygon([(x, y - g), (x + g, y), (x, y + g), (x - g, y)], fill=color)
        d.polygon([(x, y - g * 0.6), (x + g * 0.4, y - g * 0.1), (x - g * 0.4, y - g * 0.1)], fill=(255, 255, 255, 120))
    return shine(big.resize((S // SS, S // SS), Image.LANCZOS), 0.15, 0.15)


def pearl_groove() -> Image.Image:
    """The inside of the groove: smooth dark stone, seamless both ways."""
    n = tile_noise(128, 128, 3, 31, both=True)
    fine = tile_noise(128, 128, 14, 32, both=True)
    return tint(n * 0.7 + fine * 0.3, (14, 22, 18), (44, 56, 46))


def pearl_board() -> Image.Image:
    """The field's floor, from above: dark mossy stone slabs with faint carved rings, darker at the edges, a thin gold border, clear corners."""
    W, H = 760, 1060
    n = noise(W, H, 5, 41)
    fine = noise(W, H, 40, 42)
    arr = np.array(tint(n * 0.65 + fine * 0.35, (18, 40, 30), (52, 82, 60)), float)
    yy, xx = np.mgrid[0:H, 0:W]
    # slabs: thin dark joints every 120 px, offset per row
    row = yy // 120
    joint = ((yy % 120) < 3) | (((xx + (row % 2) * 60) % 160) < 3)
    arr[joint] *= 0.6
    # carved rings round the middle
    rr = np.sqrt(((xx - W / 2) / (W / 2)) ** 2 + ((yy - H / 2) / (H / 2)) ** 2)
    rings = (np.abs((rr * 9) % 1 - 0.5) < 0.025) & (rr < 0.95)
    arr[rings] = arr[rings] * 0.7 + np.array((150, 130, 70)) * 0.3
    v = 1 - 0.5 * np.clip(rr - 0.55, 0, 1)
    arr *= v[..., None]
    im = Image.fromarray(arr.clip(0, 255).astype('uint8'))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((3, 3, W - 4, H - 4), 30, outline=(201, 162, 75), width=5)
    d.rounded_rectangle((12, 12, W - 13, H - 13), 24, outline=(120, 92, 40), width=2)
    # clear outside the rounded border (the screen's background shows in the corners)
    return masked(im, rounded(W, H, 32))


def pearl_background() -> Image.Image:
    """Behind the field: a temple in a jungle at dusk – dark green leaves, gold light, a stone arch."""
    W, H = 760, 1536
    im = vgrad(W, H, (40, 56, 70), (14, 30, 22)).convert('RGBA')
    rng = random.Random(51)
    layer = rgba(W, H)
    d = ImageDraw.Draw(layer)
    d.rounded_rectangle((W * 0.12, H * 0.08, W * 0.88, H * 0.95), int(W * 0.36), fill=(70, 66, 52, 255))
    d.rounded_rectangle((W * 0.2, H * 0.14, W * 0.8, H * 0.97), int(W * 0.3), fill=(26, 34, 28, 255))
    for _ in range(140):
        x = rng.choice([rng.uniform(-40, W * 0.28), rng.uniform(W * 0.72, W + 40)]) if rng.random() < 0.8 else rng.uniform(0, W)
        y = rng.uniform(0, H)
        r = rng.uniform(18, 60)
        blob(d, x, y, r, rng.choice([(34, 84, 44), (48, 104, 52), (28, 70, 40), (60, 112, 58)]), rx=rng.uniform(0.8, 1.4))
    im = Image.alpha_composite(im, layer.filter(ImageFilter.GaussianBlur(2)))
    glow = rgba(W, H)
    ImageDraw.Draw(glow).ellipse((W * 0.2, H * 0.25, W * 0.8, H * 0.75), fill=(230, 180, 80, 60))
    im = Image.alpha_composite(im, glow.filter(ImageFilter.GaussianBlur(80)))
    return im.convert('RGB')


def pearl_snake() -> None:
    g = 'pearl-snake'
    for i, (color, mark) in enumerate(zip(PEARLS, PEARL_MARKS)):
        save(g, f'pearl-{i + 1}', pearl_mark(sphere(96, color), mark, color))
    save(g, 'head', snake_head())
    save(g, 'tail', snake_tail())
    save(g, 'shooter', pearl_shooter())
    save(g, 'burrow', pearl_burrow())
    save(g, 'treasure', pearl_treasure())
    save(g, 'groove', pearl_groove())
    save(g, 'board', pearl_board())
    save(g, 'background', pearl_background())



# ------------------------------------------------------------------ the patience games (Клондайк, …)

def felt(seed: int, base=(18, 74, 46), light=(44, 120, 74)) -> Image.Image:
    """A card table's felt for a phone screen: fine fibres, light from above in the middle, dark edges, a thin gold line round it."""
    W, H = 760, 1536
    n = noise(W, H, 6, seed) * 0.5 + noise(W, H, 90, seed + 1) * 0.5
    arr = np.array(tint(n, base, light), float)
    yy, xx = np.mgrid[0:H, 0:W]
    rr = np.sqrt(((xx - W / 2) / (W * 0.62)) ** 2 + ((yy - H * 0.42) / (H * 0.55)) ** 2)
    arr *= (1.12 - 0.55 * np.clip(rr, 0, 1.3))[..., None]
    im = Image.fromarray(arr.clip(0, 255).astype('uint8'))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((18, 18, W - 19, H - 19), 40, outline=(201, 162, 75), width=3)
    d.rounded_rectangle((28, 28, W - 29, H - 29), 34, outline=(120, 92, 40), width=1)
    return im


def card_slot() -> Image.Image:
    """An empty place for a card (5 : 7): a faint darker felt with a thin gold rounded edge and small corner ticks."""
    W, H = 104, 146
    big = rgba(W * SS, H * SS)
    d = ImageDraw.Draw(big)
    r = 10 * SS
    d.rounded_rectangle((SS, SS, W * SS - SS, H * SS - SS), r, fill=(0, 0, 0, 52), outline=(201, 162, 75, 170), width=2 * SS)
    d.rounded_rectangle((6 * SS, 6 * SS, W * SS - 6 * SS, H * SS - 6 * SS), r - 4 * SS, outline=(201, 162, 75, 70), width=SS)
    return big.resize((W, H), Image.LANCZOS)


def klondike() -> None:
    save('solitaire', 'slot', card_slot())
    save('klondike', 'background', felt(61))


def spider() -> None:
    save('spider', 'background', felt(71, base=(16, 46, 66), light=(40, 92, 120)))


def freecell() -> None:
    save('freecell', 'background', felt(81, base=(58, 20, 26), light=(118, 44, 50)))


def pyramid() -> None:
    save('pyramid', 'background', felt(91, base=(74, 54, 22), light=(150, 116, 56)))


def svara() -> None:
    save('svara', 'background', felt(101, base=(44, 30, 18), light=(104, 74, 42)))


def hearts() -> None:
    save('hearts', 'background', felt(111, base=(70, 16, 30), light=(140, 40, 64)))


def spades() -> None:
    save('spades', 'background', felt(121, base=(18, 22, 40), light=(48, 58, 96)))


def rummy() -> None:
    save('rummy', 'background', felt(131, base=(22, 48, 44), light=(52, 104, 92)))


def macao() -> None:
    save('macao', 'background', felt(141, base=(60, 36, 12), light=(132, 86, 30)))


def canasta() -> None:
    save('canasta', 'background', felt(151, base=(44, 20, 52), light=(98, 52, 110)))


def video_poker() -> None:
    save('video-poker', 'background', felt(161, base=(14, 22, 48), light=(40, 62, 120)))


def caribbean_poker() -> None:
    save('caribbean-poker', 'background', felt(171, base=(8, 52, 56), light=(24, 120, 120)))


def hi_lo() -> None:
    save('hi-lo', 'background', felt(181, base=(52, 14, 14), light=(128, 34, 30)))


def mines() -> None:
    save('mines', 'background', felt(191, base=(30, 34, 24), light=(78, 86, 56)))


def craps() -> None:
    save('craps', 'background', felt(201, base=(18, 60, 34), light=(40, 128, 72)))


def sic_bo() -> None:
    save('sic-bo', 'background', felt(211, base=(70, 16, 22), light=(150, 40, 48)))


def lotto() -> None:
    save('lotto', 'background', felt(223, base=(14, 26, 70), light=(44, 72, 150)))


def tic_tac_toe_mark(kind: str) -> Image.Image:
    """A gold X or an ivory O, 256 px, with a soft shadow and a light edge (drawn 4× and scaled down)."""
    n = 1024
    shape = Image.new('L', (n, n), 0)
    d = ImageDraw.Draw(shape)
    if kind == 'x':
        w = 150
        for a, b in (((190, 190), (834, 834)), ((834, 190), (190, 834))):
            d.line([a, b], fill=255, width=w)
            for x, y in (a, b):
                d.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=255)
        dark, light = (120, 78, 16), (246, 206, 112)
    else:
        d.ellipse([170, 170, 854, 854], fill=255)
        d.ellipse([320, 320, 704, 704], fill=0)
        dark, light = (150, 136, 112), (252, 246, 232)
    shade_ = np.asarray(shape.filter(ImageFilter.GaussianBlur(28)), dtype=np.float32) / 255
    ys = np.linspace(0, 1, n)[:, None]
    xs = np.linspace(0, 1, n)[None, :]
    t = np.clip(0.15 + 0.85 * (1 - (xs * 0.45 + ys * 0.55)) * (0.55 + 0.45 * shade_), 0, 1)
    rgb = np.zeros((n, n, 3), dtype=np.float32)
    for k in range(3):
        rgb[..., k] = dark[k] + (light[k] - dark[k]) * t
    out = Image.fromarray(np.dstack([rgb, np.asarray(shape, dtype=np.float32)]).astype(np.uint8), 'RGBA')
    shadow = Image.new('RGBA', (n, n), (0, 0, 0, 0))
    shadow.putalpha(shape.filter(ImageFilter.GaussianBlur(18)).point(lambda v: int(v * 0.55)))
    canvas = Image.new('RGBA', (n, n), (0, 0, 0, 0))
    canvas.alpha_composite(shadow, (14, 24))
    canvas.alpha_composite(out)
    return canvas.resize((256, 256), Image.LANCZOS)


def connect_four_disc(dark, light) -> Image.Image:
    """A thick round game disc seen from the front: a raised rim, a sunk centre ring, a shine (256 px)."""
    n = 1024
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    d = np.hypot(xx - n / 2, yy - n / 2) / (n * 0.46)
    t = np.clip(1 - (xx * 0.45 + yy * 0.55) / n, 0, 1) * 0.55 + 0.25
    t = t + np.where((d > 0.62) & (d < 0.72), -0.25, 0) + np.where((d > 0.86) & (d < 1), 0.12, 0)
    t = np.clip(t, 0, 1)
    rgb = np.zeros((n, n, 3), dtype=np.float32)
    for k in range(3):
        rgb[..., k] = dark[k] + (light[k] - dark[k]) * t
    alpha = np.clip((1 - d) * 60, 0, 1) * 255
    im = Image.fromarray(np.dstack([rgb, alpha]).astype(np.uint8), 'RGBA')
    shine = Image.new('L', (n, n), 0)
    ImageDraw.Draw(shine).ellipse([300, 250, 520, 400], fill=110)
    glow = Image.new('RGBA', (n, n), (255, 255, 255, 0))
    glow.putalpha(shine.filter(ImageFilter.GaussianBlur(40)))
    im.alpha_composite(Image.composite(glow, Image.new('RGBA', (n, n), (0, 0, 0, 0)), im.split()[3]))
    return im.resize((256, 256), Image.LANCZOS)


def connect_four() -> None:
    save('connect-four', 'background', felt(241, base=(16, 22, 48), light=(46, 60, 120)))
    save('connect-four', 'disc-gold', connect_four_disc((128, 84, 14), (250, 210, 112)))
    save('connect-four', 'disc-red', connect_four_disc((96, 12, 20), (222, 70, 76)))


def domino_face() -> Image.Image:
    """A blank ivory domino tile lying across (2:1), a groove in the middle and a small brass pin (512 × 256)."""
    w, h = 1024, 512
    mask = Image.new('L', (w, h), 0)
    ImageDraw.Draw(mask).rounded_rectangle([6, 6, w - 7, h - 7], radius=64, fill=255)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    t = np.clip(0.92 - 0.18 * (xx / w * 0.4 + yy / h * 0.6), 0, 1)
    edge = np.asarray(mask.filter(ImageFilter.GaussianBlur(14)), dtype=np.float32) / 255
    t = t * (0.82 + 0.18 * edge)
    dark, light = (196, 178, 140), (252, 247, 232)
    rgb = np.dstack([dark[k] + (light[k] - dark[k]) * t for k in range(3)])
    im = Image.fromarray(np.dstack([rgb, np.asarray(mask, dtype=np.float32)]).astype(np.uint8), 'RGBA')
    d = ImageDraw.Draw(im)
    d.line([(w / 2, 60), (w / 2, h - 60)], fill=(150, 132, 98, 255), width=10)
    d.line([(w / 2 + 6, 60), (w / 2 + 6, h - 60)], fill=(255, 252, 240, 200), width=4)
    d.ellipse([w / 2 - 22, h / 2 - 22, w / 2 + 22, h / 2 + 22], fill=(176, 136, 60, 255), outline=(120, 88, 30, 255), width=4)
    d.rounded_rectangle([6, 6, w - 7, h - 7], radius=64, outline=(150, 132, 98, 255), width=6)
    return im.resize((512, 256), Image.LANCZOS)


def glass_marble(dark, light) -> Image.Image:
    """A glass marble seen from above: a deep colour, a darker rim, a bright highlight (256 px)."""
    n = 1024
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    d = np.hypot(xx - n / 2, yy - n / 2) / (n * 0.47)
    lit = np.hypot(xx - n * 0.38, yy - n * 0.36) / (n * 0.6)
    t = np.clip(1.05 - lit, 0, 1) * 0.85 + np.clip(1 - d, 0, 1) * 0.15
    t = np.where(d > 0.86, t * 0.7, t)
    rgb = np.dstack([dark[k] + (light[k] - dark[k]) * t for k in range(3)])
    alpha = np.clip((1 - d) * 60, 0, 1) * 255
    im = Image.fromarray(np.dstack([rgb, alpha]).astype(np.uint8), 'RGBA')
    shine = Image.new('L', (n, n), 0)
    ImageDraw.Draw(shine).ellipse([290, 250, 470, 380], fill=200)
    glow = Image.new('RGBA', (n, n), (255, 255, 255, 0))
    glow.putalpha(shine.filter(ImageFilter.GaussianBlur(30)))
    im.alpha_composite(Image.composite(glow, Image.new('RGBA', (n, n), (0, 0, 0, 0)), im.split()[3]))
    return im.resize((256, 256), Image.LANCZOS)


def connect_colours() -> None:
    save('connect-colours', 'background', felt(401, base=(14, 18, 34), light=(40, 50, 92)))


KIDS_JIGSAW_LOANS = ('pairs', 'shapes', 'balloons', 'ladders', 'mini-golf', 'flight')


def kids_jigsaw() -> None:
    wall = nursery(760, 1536, (250, 236, 255), (226, 246, 255), 97, [(255, 214, 110), (248, 187, 208), (179, 229, 252), (197, 225, 165)])
    save('kids-jigsaw', 'background', wall)
    banners = Path(__file__).resolve().parents[3] / 'lobby' / 'banners'
    for n, game in enumerate(KIDS_JIGSAW_LOANS, 1):
        im = Image.open(banners / f'{game}-square.webp').convert('RGB')
        save('kids-jigsaw', f'picture-{n}', im.resize((1024, 1024), Image.LANCZOS))


def animal_sounds() -> None:
    wall = nursery(760, 1536, (255, 240, 220), (220, 240, 255), 89, [(255, 214, 110), (248, 187, 208), (197, 225, 165), (179, 229, 252)])
    save('animal-sounds', 'background', wall)


def maze() -> None:
    wall = nursery(760, 1536, (222, 242, 214), (255, 244, 210), 83, [(95, 166, 75), (255, 214, 110), (248, 187, 208), (179, 229, 252)])
    save('maze', 'background', wall)


def counting() -> None:
    wall = nursery(760, 1536, (255, 246, 214), (226, 244, 220), 79, [(255, 214, 110), (179, 229, 252), (248, 187, 208), (197, 225, 165)])
    save('counting', 'background', wall)


def alphabet() -> None:
    wall = nursery(760, 1536, (232, 244, 255), (255, 238, 214), 71, [(255, 214, 110), (248, 187, 208), (179, 229, 252), (197, 225, 165)])
    save('alphabet', 'background', wall)


def colouring() -> None:
    wall = nursery(760, 1536, (255, 240, 214), (214, 236, 255), 63, [(229, 57, 53), (253, 216, 53), (67, 160, 71), (30, 136, 229), (240, 98, 146)])
    save('colouring', 'background', wall)


def runner() -> None:
    save('runner', 'background', felt(563, base=(34, 18, 26), light=(104, 58, 52)))


def space_shooter() -> None:
    save('space-shooter', 'background', felt(557, base=(8, 10, 28), light=(40, 36, 92)))


def flappy() -> None:
    save('flappy', 'background', felt(547, base=(18, 24, 48), light=(60, 72, 128)))


def fishing() -> None:
    save('fishing', 'background', felt(541, base=(10, 32, 40), light=(36, 88, 100)))


def archery() -> None:
    save('archery', 'background', felt(523, base=(18, 34, 22), light=(56, 92, 60)))


# „Снукър“: the red and the six colours (the cue ball and the cue are Билярд's, GPT's)
SNOOKER_BALLS = {'red': (184, 29, 36), 'yellow': (242, 200, 28), 'green': (40, 150, 78), 'brown': (122, 74, 36), 'blue': (31, 79, 184), 'pink': (239, 143, 176), 'black': (26, 26, 28)}


def snooker() -> None:
    save('snooker', 'background', felt(527, base=(10, 30, 20), light=(34, 78, 50)))
    for name, color in SNOOKER_BALLS.items():
        save('snooker', f'ball-{name}', sphere(128, color))


def curling() -> None:
    save('curling', 'background', felt(521, base=(16, 26, 38), light=(52, 76, 104)))


def penalties() -> None:
    save('penalties', 'background', felt(509, base=(10, 26, 18), light=(34, 76, 50)))


def basketball() -> None:
    save('basketball', 'background', felt(503, base=(14, 20, 38), light=(44, 58, 100)))


def darts() -> None:
    save('darts', 'background', felt(499, base=(16, 28, 20), light=(48, 80, 56)))


def bowling() -> None:
    save('bowling', 'background', felt(491, base=(26, 16, 30), light=(76, 50, 84)))


def table_tennis() -> None:
    save('table-tennis', 'background', felt(487, base=(34, 22, 14), light=(92, 62, 40)))


def bricks() -> None:
    save('bricks', 'background', felt(479, base=(12, 16, 34), light=(40, 50, 92)))


def snake() -> None:
    save('snake', 'background', felt(467, base=(14, 34, 16), light=(46, 96, 48)))


def bubbles() -> None:
    save('bubbles', 'background', felt(463, base=(10, 22, 44), light=(36, 70, 120)))


def block_puzzle() -> None:
    save('block-puzzle', 'background', felt(457, base=(10, 30, 28), light=(36, 86, 78)))


def falling_blocks() -> None:
    save('falling-blocks', 'background', felt(443, base=(16, 14, 34), light=(52, 46, 96)))


def islands() -> None:
    save('islands', 'background', felt(433, base=(8, 26, 40), light=(30, 78, 104)))


def tangram() -> None:
    save('tangram', 'background', felt(421, base=(36, 14, 12), light=(96, 44, 34)))


# GPT's square lobby banners lent to „Пъзел с парчета“ until its own pictures come (no words on them)
JIGSAW_LOANS = ('balloons', 'bridge-builder', 'cannons', 'cargo-truck', 'laurel-pass', 'mini-golf', 'flight', 'crane')


def jigsaw() -> None:
    save('jigsaw', 'background', felt(419, base=(30, 16, 34), light=(84, 52, 92)))
    banners = Path(__file__).resolve().parents[3] / 'lobby' / 'banners'
    for n, game in enumerate(JIGSAW_LOANS, 1):
        im = Image.open(banners / f'{game}-square.webp').convert('RGB')
        save('jigsaw', f'picture-{n}', im.resize((1024, 1024), Image.LANCZOS))


def liquid_sort() -> None:
    save('liquid-sort', 'background', felt(409, base=(10, 26, 30), light=(34, 78, 84)))


def crates() -> None:
    save('crates', 'background', felt(391, base=(38, 30, 22), light=(98, 80, 58)))


def five_letters() -> None:
    save('five-letters', 'background', felt(381, base=(16, 36, 26), light=(44, 96, 70)))


def crossword() -> None:
    save('crossword', 'background', felt(371, base=(42, 34, 22), light=(110, 92, 62)))


def nonogram() -> None:
    save('nonogram', 'background', felt(361, base=(36, 24, 40), light=(96, 66, 104)))


def word_search() -> None:
    save('word-search', 'background', felt(351, base=(30, 44, 26), light=(82, 112, 64)))


def lights_out() -> None:
    save('lights-out', 'background', felt(341, base=(10, 16, 28), light=(34, 50, 80)))


def kakuro() -> None:
    save('kakuro', 'background', felt(331, base=(16, 34, 50), light=(46, 90, 120)))


def killer_sudoku() -> None:
    save('killer-sudoku', 'background', felt(321, base=(52, 14, 18), light=(120, 40, 44)))


def word_board() -> None:
    save('word-board', 'background', felt(311, base=(46, 30, 20), light=(120, 84, 52)))


def estates() -> None:
    save('estates', 'background', felt(301, base=(20, 46, 40), light=(58, 120, 100)))


def shogi() -> None:
    save('shogi', 'background', felt(291, base=(34, 40, 26), light=(96, 108, 70)))


def xiangqi() -> None:
    save('xiangqi', 'background', felt(281, base=(56, 18, 14), light=(132, 48, 32)))


def halma() -> None:
    save('halma', 'background', felt(271, base=(40, 22, 14), light=(104, 62, 36)))
    save('halma', 'marble-gold', glass_marble((120, 76, 10), (255, 214, 110)))
    save('halma', 'marble-blue', glass_marble((14, 40, 110), (110, 170, 250)))


def dominoes() -> None:
    save('dominoes', 'background', felt(261, base=(18, 50, 30), light=(48, 110, 70)))
    save('dominoes', 'tile', domino_face())


def bulls_cows() -> None:
    save('bulls-cows', 'background', felt(251, base=(44, 30, 18), light=(110, 80, 46)))


def tic_tac_toe() -> None:
    save('tic-tac-toe', 'background', felt(231, base=(10, 44, 52), light=(30, 104, 116)))
    save('tic-tac-toe', 'x', tic_tac_toe_mark('x'))
    save('tic-tac-toe', 'o', tic_tac_toe_mark('o'))


SKY_TILE = 16


def sky_bridges_atlas() -> Image.Image:
    rng = np.random.default_rng(31)
    atlas = np.zeros((4 * SKY_TILE, 4 * SKY_TILE, 4), np.uint8)

    def speckle(base, spread, n=SKY_TILE):
        tile = np.empty((n, n, 3), np.float32)
        tile[:] = base
        tile *= (1 + (rng.random((n, n, 1)) - 0.5) * spread)
        return tile

    def put(index, rgb):
        y, x = divmod(index, 4)
        atlas[y * SKY_TILE:(y + 1) * SKY_TILE, x * SKY_TILE:(x + 1) * SKY_TILE, :3] = np.clip(rgb, 0, 255).astype(np.uint8)
        atlas[y * SKY_TILE:(y + 1) * SKY_TILE, x * SKY_TILE:(x + 1) * SKY_TILE, 3] = 255

    # 0 moss top: green with light tufts and a few tiny flowers
    moss = speckle((104, 176, 72), 0.32)
    for _ in range(14):
        y, x = rng.integers(0, SKY_TILE, 2)
        moss[y, x] = (150, 214, 98)
    for _ in range(3):
        y, x = rng.integers(1, SKY_TILE - 1, 2)
        moss[y, x] = (255, 236, 120) if rng.random() < 0.5 else (250, 250, 240)
    put(0, moss)
    # 2 soil: warm brown with darker pebbles
    soil = speckle((138, 92, 54), 0.3)
    for _ in range(10):
        y, x = rng.integers(0, SKY_TILE - 1, 2)
        soil[y:y + 2, x:x + 2] = (98, 64, 38)
    put(2, soil)
    # 1 moss side: soil under a wavy band of moss with drips
    side = soil.copy()
    for x in range(SKY_TILE):
        depth = 3 + int(1.5 + 1.5 * np.sin(x * 0.9)) + (1 if rng.random() < 0.25 else 0)
        side[:depth, x] = moss[:depth, x]
        side[depth, x] = (70, 128, 52)
    put(1, side)
    # 3 stone: blue grey with cracks
    stone = speckle((136, 142, 154), 0.22)
    for start in ((2, 3), (9, 10), (12, 2)):
        y, x = start
        for _ in range(6):
            stone[y % SKY_TILE, x % SKY_TILE] = (92, 96, 108)
            y += rng.integers(0, 2)
            x += 1
    put(3, stone)
    # 4 bark: vertical stripes
    bark = speckle((112, 76, 44), 0.18)
    for x in range(0, SKY_TILE, 3):
        bark[:, x] *= 0.72
    put(4, bark)
    # 5 rings: the cut log
    yy, xx = np.mgrid[0:SKY_TILE, 0:SKY_TILE]
    r = np.hypot(yy - 7.5, xx - 7.5)
    rings = np.empty((SKY_TILE, SKY_TILE, 3), np.float32)
    rings[:] = (196, 160, 104)
    rings[(r.astype(int) % 3) == 0] = (156, 120, 72)
    rings[r > 7] = (112, 76, 44)
    put(5, rings)
    # 6 leaves: dark green with lighter leaves
    leaves = speckle((56, 132, 60), 0.4)
    for _ in range(18):
        y, x = rng.integers(0, SKY_TILE, 2)
        leaves[y, x] = (96, 176, 84)
    put(6, leaves)
    # 7 crystal: stone with cyan facets
    crystal = stone.copy()
    for cy, cx, size in ((5, 5, 3), (10, 11, 2), (11, 4, 2)):
        for y in range(-size, size + 1):
            for x in range(-size, size + 1):
                if abs(x) + abs(y) <= size:
                    crystal[cy + y, cx + x] = (96, 232, 246) if x + y < 0 else (40, 170, 210)
        crystal[cy - size + 1, cx] = (230, 255, 255)
    put(7, crystal)
    # 8 plank: horizontal boards with seams and nails
    plank = speckle((200, 150, 86), 0.16)
    for y in (0, 5, 10, 15):
        plank[y] = (132, 92, 48)
    for y, x in ((2, 2), (2, 13), (7, 7), (12, 3), (12, 12)):
        plank[y, x] = (90, 80, 72)
    put(8, plank)
    # 9 beacon side: a gold frame round a warm lantern window
    side = speckle((214, 170, 60), 0.12)
    side[3:13, 3:13] = (255, 226, 130)
    side[5:11, 5:11] = (255, 246, 200)
    side[3:13, 7:9] = (190, 140, 40)
    side[7:9, 3:13] = (190, 140, 40)
    put(9, side)
    # 10 beacon top: gold with a sun
    top = speckle((214, 170, 60), 0.12)
    sun = r < 4.2
    top[sun] = (255, 236, 150)
    for k in range(8):
        a = k * np.pi / 4
        y, x = int(round(7.5 + 6 * np.sin(a))), int(round(7.5 + 6 * np.cos(a)))
        top[y, x] = (255, 236, 150)
    put(10, top)
    # 11 basalt: dark columns
    basalt = speckle((58, 62, 74), 0.2)
    for x in range(0, SKY_TILE, 4):
        basalt[:, x] = (38, 40, 48)
    for y in range(0, SKY_TILE, 5):
        basalt[y, :] *= 0.85
    put(11, basalt)
    return Image.fromarray(atlas, 'RGBA')


def sky_bridges() -> None:
    """„Небесни мостове“: the atlas of block tiles, pixel art, lossless (sharp when three.js enlarges it)."""
    path = ROOT / 'sky-bridges' / 'blocks.webp'
    if 'sky-bridges/blocks' in KEEP:
        print('keep', path.relative_to(ROOT))
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    sky_bridges_atlas().save(path, 'WEBP', lossless=True)
    print('wrote', path.relative_to(ROOT), (64, 64))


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
    'kids': kids,
    'pairs': pairs,
    'shapes': shapes,
    'balloons': balloons,
    'dressing': dressing,
    'crane-tower': crane_tower,
    'billiards-roll': billiards_roll,
    'rails-frame': rails_frame,
    'slingshot-earth': slingshot_earth,
    'cannons': cannons,
    'pearl-snake': pearl_snake,
    'klondike': klondike,
    'spider': spider,
    'freecell': freecell,
    'pyramid': pyramid,
    'svara': svara,
    'hearts': hearts,
    'spades': spades,
    'rummy': rummy,
    'macao': macao,
    'canasta': canasta,
    'video-poker': video_poker,
    'caribbean-poker': caribbean_poker,
    'hi-lo': hi_lo,
    'mines': mines,
    'craps': craps,
    'sic-bo': sic_bo,
    'lotto': lotto,
    'tic-tac-toe': tic_tac_toe,
    'connect-four': connect_four,
    'bulls-cows': bulls_cows,
    'dominoes': dominoes,
    'halma': halma,
    'xiangqi': xiangqi,
    'shogi': shogi,
    'estates': estates,
    'word-board': word_board,
    'killer-sudoku': killer_sudoku,
    'kakuro': kakuro,
    'lights-out': lights_out,
    'word-search': word_search,
    'nonogram': nonogram,
    'crossword': crossword,
    'five-letters': five_letters,
    'crates': crates,
    'connect-colours': connect_colours,
    'liquid-sort': liquid_sort,
    'jigsaw': jigsaw,
    'tangram': tangram,
    'islands': islands,
    'falling-blocks': falling_blocks,
    'block-puzzle': block_puzzle,
    'bubbles': bubbles,
    'snake': snake,
    'bricks': bricks,
    'table-tennis': table_tennis,
    'bowling': bowling,
    'darts': darts,
    'basketball': basketball,
    'penalties': penalties,
    'curling': curling,
    'archery': archery,
    'snooker': snooker,
    'fishing': fishing,
    'flappy': flappy,
    'space-shooter': space_shooter,
    'runner': runner,
    'colouring': colouring,
    'alphabet': alphabet,
    'counting': counting,
    'maze': maze,
    'animal-sounds': animal_sounds,
    'kids-jigsaw': kids_jigsaw,
    'sky-bridges': sky_bridges,
}

def ludo_tray() -> None:
    """„Не се сърди, човече“: the wooden box the die is thrown in, from above (ludo/dice-tray, in the ludo pack)."""
    if 'ludo/dice-tray' in KEEP:
        print('keep ludo/dice-tray')
        return
    n = 1024
    out = rgba(n, n)
    soft = rgba(n, n)
    ImageDraw.Draw(soft).rounded_rectangle((70, 84, n - 58, n - 40), 110, fill=(0, 0, 0, 150))
    out.alpha_composite(soft.filter(ImageFilter.GaussianBlur(22)))
    lo, hi, wall = 56, n - 56, 118
    # four boards with mitred corners, each lit by its side; the grain runs along the board
    grain = noise(n, n, 6, 5)
    stretch = np.asarray(Image.fromarray((grain * 255).astype('uint8')).resize((n * 8, n)).crop((0, 0, n, n)), float) / 255
    yy, xx = np.mgrid[0:n, 0:n]
    top, bottom, left, right = yy - lo, hi - yy, xx - lo, hi - xx
    side = np.argmin(np.stack([top, bottom, left, right]), axis=0)
    light = np.choose(side, [1.22, 0.78, 1.08, 0.88])
    lines = np.where(side < 2, stretch, stretch.T)
    depth = np.minimum(np.minimum(top, bottom), np.minimum(left, right))
    round_ = 1 + 0.16 * np.sin(np.clip(depth / wall, 0, 1) * math.pi)
    shade = light * round_ * (0.72 + 0.56 * lines)
    edge = np.stack([top, bottom, left, right])
    edge.sort(axis=0)
    shade *= np.where((edge[1] - edge[0] < 5) & (depth < wall), 0.6, 1)
    wood = np.stack([np.clip(c * shade, 0, 255) for c in (108, 62, 30)], axis=-1).astype('uint8')
    mask = Image.new('L', (n, n), 0)
    ImageDraw.Draw(mask).rounded_rectangle((lo, lo, hi, hi), 92, fill=255)
    out.paste(Image.fromarray(wood).convert('RGBA'), (0, 0), mask)
    # the felt, in the shadow of the upper left walls
    inner = (lo + wall, lo + wall, hi - wall, hi - wall)
    felt = np.stack([np.clip(c * (0.86 + 0.28 * noise(n, n, 2, 9)), 0, 255) for c in (20, 84, 48)], axis=-1).astype('uint8')
    bed = Image.new('L', (n, n), 0)
    ImageDraw.Draw(bed).rounded_rectangle(inner, 44, fill=255)
    floor = Image.fromarray(felt).convert('RGBA')
    dark = Image.new('L', (n, n), 175)
    ImageDraw.Draw(dark).rounded_rectangle((inner[0] + 46, inner[1] + 54, inner[2] + 6, inner[3] + 6), 44, fill=0)
    floor.alpha_composite(Image.merge('RGBA', (*[Image.new('L', (n, n), 0)] * 3, dark.filter(ImageFilter.GaussianBlur(30)))))
    out.paste(floor, (0, 0), bed)
    d = ImageDraw.Draw(out)
    d.rounded_rectangle(inner, 44, outline=GOLD, width=7)
    d.rounded_rectangle((lo + 3, lo + 3, hi - 3, hi - 3), 90, outline=(58, 32, 14), width=6)
    path = ROOT.parents[1] / 'ludo' / 'dice-tray@2x.webp'
    out.resize((512, 512), Image.LANCZOS).save(path, 'WEBP', quality=90, method=6)
    print('wrote', path.name)


GAMES['ludo-tray'] = ludo_tray

if __name__ == '__main__':
    for name in sys.argv[1:] or list(GAMES):
        GAMES[name]()
