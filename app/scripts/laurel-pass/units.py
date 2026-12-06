"""Pictures for the tower orders of „Лавровият проход“: the player's people, the breaker, the taken-tower banner and
the icons of the tower menu. Made from Martin's pictures (the mock-up and the heavy Celt) and drawn here.

    python3 -I app/scripts/laurel-pass/units.py <folder with the originals> app/public/asset-packs/laurel-pass

The originals are matched by name like in `assets.py`:
  preview…           (the mock-up, 941 x 1672)  → legionary.webp   one legionary cut off the road (reinforcements)
                                                → builder.webp     the same man in a builder's brown and ochre
  ChatGPT Image …    (the heavy Celt)           → celt-breaker.webp the breaker: the heavy Celt in crimson
                                                → celt-banner.webp  his round shield (hung on a tower the Celts took)
  (drawn here)                                  → icon-reinforce.webp, icon-repair.webp, icon-upgrade.webp,
                                                  icon-demolish.webp  (round gold medallions, 128 px)

These are stand-ins until real pictures come (a builder with a hammer, a squad, a Celt with an axe, level 2 and 3
towers): replace the files and delete what this script made.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

# The legionary in the mock-up: the man on the road at the second bend (centre, in mock-up pixels).
LEGIONARY = (688, 538)
HEAVY_HEIGHT = 300
ICON = 128
SUPER = 4


def find(folder: Path, start: str) -> Path:
    for path in folder.iterdir():
        if path.name.startswith(start):
            return path
    raise SystemExit(f'missing original: {start}…')


def save(arr: np.ndarray, path: Path, quality: int = 88) -> None:
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), 'RGBA')
    img.save(path, 'WEBP', quality=quality, method=6)
    print(f'{path.name}: {img.size[0]} x {img.size[1]}, {path.stat().st_size // 1024} KB')


def biggest(mask: np.ndarray) -> np.ndarray:
    labels, n = ndi.label(mask)
    if n == 0:
        return mask
    sizes = ndi.sum(mask, labels, range(1, n + 1))
    return labels == (np.argmax(sizes) + 1)


def crop_alpha(a: np.ndarray, pad: int = 2) -> np.ndarray:
    ys, xs = np.nonzero(a[..., 3] > 10)
    return a[max(0, ys.min() - pad): ys.max() + pad + 1, max(0, xs.min() - pad): xs.max() + pad + 1]


# ---------------------------------------------------------------- the legionary (cut off the mock-up's road)

def cut_legionary(mockup: Path) -> np.ndarray:
    """The figure is told from the sandy road by colour: its chroma differs from the sand's, or it is very dark.
    Grass, the red health bar above the head and the cast shadow (sand colour, only darker, at the feet) are dropped."""
    im = np.array(Image.open(mockup).convert('RGB')).astype(np.float32)
    cx, cy = LEGIONARY
    c = im[cy - 62: cy + 52, cx - 52: cx + 50]
    border = np.concatenate([c[-1], c[:, 0][-30:], c[:, -1][-30:]])
    sand = np.median(border, axis=0)
    lum = c.mean(2)
    slum = sand.mean()
    chroma = c / np.maximum(lum[..., None], 1)
    dch = np.abs(chroma - sand / max(slum, 1)).sum(2) * 100
    r, g, b = c[..., 0], c[..., 1], c[..., 2]
    grass = (g > r * 0.95) & (g > b * 1.2)
    shadow = (lum > slum * 0.38) & (lum < slum * 0.93) & (r > g) & (g > b) & (dch < 60) & ((r - b) > lum * 0.45)
    bar = (r > 150) & (g < 80) & (b < 80)
    rows = np.nonzero(bar[:40].sum(1) > 12)[0]
    top = rows.max() + 4 if len(rows) else 0
    figure = ((dch > 24) | (lum < 75)) & ~grass
    figure[:top] = False
    figure = biggest(ndi.binary_opening(figure, iterations=1))
    sure = figure & ~shadow
    ys = np.nonzero(figure.any(1))[0]
    feet = np.zeros_like(figure)
    feet[int(ys.min() + (ys.max() - ys.min()) * 0.78):] = True
    keep = figure & ~(feet & shadow & ~ndi.binary_erosion(ndi.binary_dilation(sure, iterations=2), iterations=1))
    keep = ndi.binary_fill_holes(ndi.binary_closing(biggest(keep), iterations=1))
    alpha = ndi.gaussian_filter(keep.astype(np.float32), 0.6) * 255
    return crop_alpha(np.dstack([c, alpha]))


def as_builder(legionary: np.ndarray) -> np.ndarray:
    """The legionary in a builder's colours: the red of the tunic, the plume and the shield becomes brown and ochre."""
    a = legionary.copy()
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    red = (r > g * 1.45) & (r > b * 1.45) & (r > 70)
    lum = (r * 0.3 + g * 0.59 + b * 0.11)
    # ochre for the light reds, a warm wood brown for the dark ones
    k = np.clip(lum / 150, 0.35, 1.25)
    a[..., 0] = np.where(red, 150 * k + 20, r)
    a[..., 1] = np.where(red, 104 * k + 10, g)
    a[..., 2] = np.where(red, 52 * k, b)
    return a


# ---------------------------------------------------------------- the breaker and his shield

def heavy_celt(original: Path) -> np.ndarray:
    """The heavy Celt as `assets.py` cleans him: the red halo around the figure removed."""
    a = np.array(Image.open(original).convert('RGBA')).astype(np.float32)
    r, g, b, al = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    halo = (al < 235) & (r > g * 1.45) & (r > b * 1.45)
    al = np.where(halo, 0, al)
    eroded = ndi.minimum_filter(al, size=3)
    a[..., 3] = np.where(al < 255, np.minimum(al, eroded + 40), al)
    return a


def as_breaker(celt: np.ndarray) -> np.ndarray:
    """The heavy Celt with the green of his kilt and shield turned crimson, so the breaker is told apart at a glance."""
    a = celt.copy()
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    green = (g > r * 1.05) & (g > b * 1.05) & (a[..., 3] > 0)
    lum = r * 0.3 + g * 0.59 + b * 0.11
    a[..., 0] = np.where(green, np.clip(lum * 2.1 + 20, 0, 255), r)
    a[..., 1] = np.where(green, lum * 0.38, g)
    a[..., 2] = np.where(green, lum * 0.42, b)
    return a


def resize(a: np.ndarray, height: int) -> np.ndarray:
    img = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA')
    width = round(img.width * height / img.height)
    pre = np.array(img).astype(np.float32)
    pre[..., :3] *= pre[..., 3:4] / 255
    small = np.array(Image.fromarray(pre.astype(np.uint8), 'RGBA').resize((width, height), Image.LANCZOS)).astype(np.float32)
    alpha = np.maximum(small[..., 3:4], 1)
    small[..., :3] = np.where(small[..., 3:4] > 0, small[..., :3] * 255 / alpha, 0)
    return small


def shield_of(celt: np.ndarray) -> np.ndarray:
    """The round shield in the heavy Celt's left hand: the biggest round patch of wood and iron on the right of the
    picture, cut with a clean circle."""
    h, w = celt.shape[:2]
    # the shield sits in the right half, between 27 % and 67 % of the height (measured on the original)
    cx, cy, radius = w * 0.815, h * 0.467, w * 0.183
    yy, xx = np.mgrid[0:h, 0:w]
    inside = np.hypot(xx - cx, yy - cy) <= radius
    alpha = np.where(inside, celt[..., 3], 0)
    alpha = ndi.gaussian_filter(alpha, 1.0)
    out = np.dstack([celt[..., :3], alpha])
    return crop_alpha(out, 1)


# ---------------------------------------------------------------- icons

GOLD = (224, 181, 82)
GOLD_DARK = (122, 84, 24)
WINE = (122, 28, 22)
IVORY = (251, 240, 214)
INK = (43, 26, 10)


def medallion() -> tuple[Image.Image, ImageDraw.ImageDraw, float]:
    s = ICON * SUPER
    img = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    u = s / 100
    d.ellipse((2 * u, 2 * u, 98 * u, 98 * u), fill=GOLD_DARK)
    d.ellipse((5 * u, 5 * u, 95 * u, 95 * u), fill=GOLD)
    d.ellipse((11 * u, 11 * u, 89 * u, 89 * u), fill=WINE)
    return img, d, u


def finish(img: Image.Image) -> np.ndarray:
    return np.array(img.resize((ICON, ICON), Image.LANCZOS)).astype(np.float32)


def icon_reinforce() -> np.ndarray:
    """A Roman shield (scutum) with a „+“: send soldiers."""
    img, d, u = medallion()
    d.rounded_rectangle((32 * u, 22 * u, 64 * u, 80 * u), radius=9 * u, fill=IVORY, outline=INK, width=round(3 * u))
    d.rounded_rectangle((37 * u, 27 * u, 59 * u, 75 * u), radius=6 * u, fill=(196, 52, 36))
    d.ellipse((42 * u, 45 * u, 54 * u, 57 * u), fill=GOLD, outline=INK, width=round(2 * u))
    d.ellipse((56 * u, 54 * u, 82 * u, 80 * u), fill=GOLD, outline=INK, width=round(3 * u))
    d.rectangle((66.5 * u, 58 * u, 71.5 * u, 76 * u), fill=INK)
    d.rectangle((60 * u, 64.5 * u, 78 * u, 69.5 * u), fill=INK)
    return finish(img)


def icon_repair() -> np.ndarray:
    """A hammer: send a builder to mend the building."""
    img, d, u = medallion()
    handle = [(30 * u, 74 * u), (36 * u, 80 * u), (64 * u, 46 * u), (58 * u, 40 * u)]
    d.polygon(handle, fill=(176, 120, 60), outline=INK)
    d.line(handle + [handle[0]], fill=INK, width=round(3 * u))
    head = [(46 * u, 34 * u), (64 * u, 16 * u), (84 * u, 36 * u), (66 * u, 54 * u)]
    d.polygon(head, fill=IVORY)
    d.line(head + [head[0]], fill=INK, width=round(3 * u), joint='curve')
    d.line([(52 * u, 40 * u), (70 * u, 22 * u)], fill=(190, 178, 160), width=round(3 * u))
    return finish(img)


def icon_upgrade() -> np.ndarray:
    """Two chevrons up: the next level."""
    img, d, u = medallion()
    for y in (26, 46):
        chevron = [(26 * u, (y + 22) * u), (50 * u, y * u), (74 * u, (y + 22) * u), (74 * u, (y + 32) * u), (50 * u, (y + 10) * u), (26 * u, (y + 32) * u)]
        d.polygon(chevron, fill=IVORY)
        d.line(chevron + [chevron[0]], fill=INK, width=round(3 * u), joint='curve')
    return finish(img)


def icon_demolish() -> np.ndarray:
    """A pickaxe over a broken wall: pull the tower down."""
    img, d, u = medallion()
    for x, y, w in ((22, 66, 18), (42, 66, 16), (60, 66, 18), (30, 76, 20), (52, 76, 20)):
        d.rectangle((x * u, y * u, (x + w) * u, (y + 9) * u), fill=(214, 196, 160), outline=INK, width=round(2 * u))
    for x, y in ((66, 54), (74, 60)):
        d.polygon([(x * u, y * u), ((x + 6) * u, (y - 5) * u), ((x + 9) * u, (y + 2) * u)], fill=(214, 196, 160), outline=INK)
    d.line([(30 * u, 62 * u), (58 * u, 26 * u)], fill=INK, width=round(10 * u))
    d.line([(30 * u, 62 * u), (58 * u, 26 * u)], fill=(176, 120, 60), width=round(5 * u))
    # the head: a thick arc across the top of the handle, curved towards it (circle of radius 30 around a point
    # 30 down the handle from its top, ±42° around the handle's direction)
    cx, cy, radius = 39.6, 49.7, 30
    box = ((cx - radius) * u, (cy - radius) * u, (cx + radius) * u, (cy + radius) * u)
    d.arc(box, 266, 350, fill=INK, width=round(12 * u))
    d.arc(box, 268, 348, fill=IVORY, width=round(7 * u))
    return finish(img)


def main() -> None:
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    originals, pack = Path(sys.argv[1]), Path(sys.argv[2])
    legionary = cut_legionary(find(originals, 'preview'))
    save(legionary, pack / 'legionary.webp')
    save(as_builder(legionary), pack / 'builder.webp')
    celt = heavy_celt(find(originals, 'ChatGPT Image'))
    save(resize(crop_alpha(as_breaker(celt)), HEAVY_HEIGHT), pack / 'celt-breaker.webp')
    save(resize(shield_of(celt), 112), pack / 'celt-banner.webp')
    for name, draw in (('reinforce', icon_reinforce), ('repair', icon_repair), ('upgrade', icon_upgrade), ('demolish', icon_demolish)):
        save(draw(), pack / f'icon-{name}.webp')


if __name__ == '__main__':
    main()
