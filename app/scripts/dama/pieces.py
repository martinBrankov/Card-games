"""
LEGACY (7.12.2026: the pieces are GPT pictures now – app/scripts/game-packs/import.py; do not run).
Draws the four draughts pieces of the `dama` pack (Шашки) – a light man, a dark man, and the two kings –
seen from the top, in the Шах / Табла look: ivory and ebony discs with a turned rim, grooves and a thin gold ring;
a king carries a large gold crown and a second gold ring, so it reads as a king from across the table.

Rendered 4× larger and scaled down (smooth edges); transparent background; `SIZE` px square (@2x).

    python3 app/scripts/dama/pieces.py          # writes app/public/asset-packs/dama/pieces/*.png
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parents[2] / 'public' / 'asset-packs' / 'dama' / 'pieces'
SIZE = 200  # px of a piece picture (@2x); the board shows a piece at ≈ 82 px @2x
SS = 4  # supersampling
GOLD = ((255, 236, 170), (226, 180, 84), (150, 102, 36))  # light, mid, dark gold (as the chess title)

# colours per side: face (centre → edge), rim (light, shadow), groove, gold ring
STYLES = {
    'w': {'face': ((250, 241, 220), (226, 206, 166)), 'rim': ((246, 234, 206), (176, 146, 98)), 'groove': (168, 138, 92), 'line': (150, 108, 42)},
    'b': {'face': ((70, 52, 44), (24, 18, 15)), 'rim': ((128, 100, 80), (14, 10, 9)), 'groove': (8, 6, 5), 'line': (232, 188, 96)},
}


def grid(n):
    """x, y and radius (0 at the centre, 1 at the edge of the disc) of every pixel of an n × n canvas."""
    c = (n - 1) / 2
    y, x = np.mgrid[0:n, 0:n].astype(float)
    return x - c, y - c, np.hypot(x - c, y - c) / (n * 0.44)


def lerp(a, b, t):
    """Colour a → b by t (array)."""
    a, b = np.array(a, float), np.array(b, float)
    return a + (b - a) * np.clip(t, 0, 1)[..., None]


def ring(r, inner, outer, soft):
    """Alpha (0–1) of a ring between two radii, with soft edges."""
    return np.clip((r - inner) / soft, 0, 1) * np.clip((outer - r) / soft, 0, 1)


def disc(side: str) -> Image.Image:
    """A man: the disc with its shadow, bevelled rim, two grooves, a gold line and a little grain."""
    st = STYLES[side]
    n = SIZE * SS
    x, y, r = grid(n)
    soft = 1.5 / (n * 0.44)
    light = np.clip((-x - y) / (n * 0.62) * 0.5 + 0.5, 0, 1)  # light from the top left
    # face: a soft dome, lit from the top left
    rgb = lerp(st['face'][0], st['face'][1], r * 0.75 + (1 - light) * 0.45)
    # rim (outer 18 %): bevel, bright on the lit side, dark on the other
    rim_t = np.clip((r - 0.82) / 0.18, 0, 1)
    bevel = lerp(st['rim'][1], st['rim'][0], light * (1 - rim_t * 0.5) + (1 - rim_t) * 0.25)
    rgb = np.where((r > 0.82)[..., None], bevel, rgb)
    # grooves: the edge of the rim and a turned circle inside the face
    for at, width, depth in ((0.82, 0.035, 0.85), (0.60, 0.022, 0.55)):
        g = ring(r, at - width, at + width, soft * 2)
        rgb = rgb * (1 - g[..., None] * depth) + np.array(st['groove'], float) * g[..., None] * depth
        hi = ring(r, at + width, at + width * 2.2, soft * 2) * light * 0.5  # the lit edge of the groove
        rgb = rgb + (255 - rgb) * hi[..., None] * 0.6
    # thin gold line on the rim
    g = ring(r, 0.895, 0.945, soft * 2)
    rgb = rgb * (1 - g[..., None]) + np.array(st['line'], float) * g[..., None]
    # grain (fine noise, stretched along x like turned wood / ivory)
    rng = np.random.default_rng(5 if side == 'w' else 9)
    noise = Image.fromarray((rng.random((n // 8, n // 32)) * 255).astype(np.uint8)).resize((n, n), Image.BICUBIC)
    rgb = rgb * (0.96 + np.asarray(noise, float)[..., None] / 255 * 0.08)
    # edge darkening and a bright highlight on the top left of the dome
    rgb = rgb * (1 - np.clip((r - 0.95) / 0.05, 0, 1)[..., None] * 0.5)
    spot = np.exp(-(((x + n * 0.16) ** 2 + (y + n * 0.17) ** 2) / (2 * (n * 0.16) ** 2)))
    rgb = rgb + (255 - rgb) * (spot * (0.18 if side == 'w' else 0.12))[..., None]
    alpha = np.clip((1 - r) / soft, 0, 1)
    piece = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), alpha * 255]).astype(np.uint8), 'RGBA')
    # drop shadow under the disc
    out = Image.new('RGBA', (n, n), (0, 0, 0, 0))
    shadow = Image.new('RGBA', (n, n), (0, 0, 0, 0))
    shadow.putalpha(Image.fromarray((alpha * 150).astype(np.uint8)).filter(ImageFilter.GaussianBlur(n * 0.02)))
    out.alpha_composite(shadow, (int(n * 0.012), int(n * 0.022)))
    out.alpha_composite(piece)
    return out


def gold(n, mask: Image.Image) -> Image.Image:
    """A gold fill (vertical gradient, bright band in the middle) cut out by a mask."""
    t = np.linspace(0, 1, n)[:, None] * np.ones((1, n))
    a, m, b = GOLD
    rgb = np.where((t < 0.45)[..., None], lerp(a, m, t / 0.45), lerp(m, b, (t - 0.45) / 0.55))
    im = Image.fromarray(np.dstack([rgb, np.full((n, n), 255)]).astype(np.uint8), 'RGBA')
    im.putalpha(mask)
    return im


def crown_mask(n) -> Image.Image:
    """A five-point crown with balls on its points and a band, centred, about 62 % of the disc wide."""
    m = Image.new('L', (n, n), 0)
    d = ImageDraw.Draw(m)
    c, s = n / 2, n * 0.44 * 0.62  # centre, half-width of the crown
    top, base = c - s * 0.62, c + s * 0.30
    pts = [(c - s, base), (c - s * 1.0, top + s * 0.18), (c - s * 0.55, c - s * 0.02), (c - s * 0.42, top - s * 0.02),
           (c - s * 0.16, c - s * 0.10), (c, top - s * 0.22), (c + s * 0.16, c - s * 0.10), (c + s * 0.42, top - s * 0.02),
           (c + s * 0.55, c - s * 0.02), (c + s * 1.0, top + s * 0.18), (c + s, base)]
    d.polygon(pts, fill=255)
    ball = s * 0.13
    for px, py in ((c - s, top + s * 0.18), (c - s * 0.42, top - s * 0.02), (c, top - s * 0.22), (c + s * 0.42, top - s * 0.02), (c + s, top + s * 0.18)):
        d.ellipse([px - ball, py - ball * 1.6, px + ball, py + ball * 0.4], fill=255)
    d.rounded_rectangle([c - s * 1.02, base - s * 0.02, c + s * 1.02, base + s * 0.30], radius=s * 0.06, fill=255)
    return m


def crown_details(n) -> Image.Image:
    """The dark lines on the crown: the band's edge and three jewels."""
    m = Image.new('L', (n, n), 0)
    d = ImageDraw.Draw(m)
    c, s = n / 2, n * 0.44 * 0.62
    base = c + s * 0.30
    d.line([(c - s * 0.98, base), (c + s * 0.98, base)], fill=255, width=int(s * 0.05))
    for jx, jr in ((c - s * 0.55, 0.07), (c, 0.09), (c + s * 0.55, 0.07)):
        d.ellipse([jx - s * jr, base + s * 0.15 - s * jr, jx + s * jr, base + s * 0.15 + s * jr], fill=255)
    return m


def king(side: str) -> Image.Image:
    """A king: the man with a wide gold ring and a big gold crown (dark edge, soft shadow) in the middle."""
    n = SIZE * SS
    im = disc(side)
    _, _, r = grid(n)
    soft = 1.5 / (n * 0.44)
    band = Image.fromarray((ring(r, 0.64, 0.75, soft * 2) * 255).astype(np.uint8))  # gold ring inside the rim
    im.alpha_composite(gold(n, band))
    mask = crown_mask(n)
    shadow = Image.new('RGBA', (n, n), (0, 0, 0, 0))
    shadow.putalpha(mask.filter(ImageFilter.GaussianBlur(n * 0.012)).point(lambda v: int(v * 0.65)))
    im.alpha_composite(shadow, (int(n * 0.008), int(n * 0.014)))
    edge = Image.new('RGBA', (n, n), (58, 34, 8, 255))
    edge.putalpha(mask.filter(ImageFilter.MaxFilter(int(n * 0.022) | 1)))
    im.alpha_composite(edge)
    im.alpha_composite(gold(n, mask))
    jewels = Image.new('RGBA', (n, n), (120, 22, 18, 255) if side == 'w' else (20, 60, 34, 255))
    jewels.putalpha(crown_details(n))
    im.alpha_composite(jewels)
    return im


def render(code: str) -> Image.Image:
    """Piece code (wM, wK, bM, bK) → its picture, SIZE × SIZE."""
    im = king(code[0]) if code[1] == 'K' else disc(code[0])
    return im.resize((SIZE, SIZE), Image.LANCZOS)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for code in ('wM', 'wK', 'bM', 'bK'):
        render(code).save(OUT / f'{code}@2x.png', optimize=True)
    print('pieces →', OUT)


if __name__ == '__main__':
    main()
