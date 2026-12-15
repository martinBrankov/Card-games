"""
Builds all 52 card faces (2 … A of every suit) for the gold asset pack, in the style of the
cards that came with the GPT design. The games take the decks they need from them:
all 52 (Blackjack), 7 – A = 32 (Belot), 9 – A = 24 (Santase).

The original art provides the paper, index suits and five court portraits.
New transparent illustrations in extras/illustrations supply seven double-ended
courts, the heart ace and four pip designs. The numeric layout is deterministic.

Usage:  python3 scripts/build-gold-deck.py public/asset-packs/gold/extras/cards public/asset-packs/gold/cards
        (the first folder holds the GPT cards: AC.webp / AC.png …)
Needs:  Pillow, numpy, scipy and the Gelasio font.
"""
import os
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage

W, H = 250, 350  # 5 : 7, the shape of the cards in the game
RADIUS = 14
RED = np.array([176, 8, 6], float)
BLACK = np.array([26, 21, 15], float)
RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A']
SERIF = os.environ.get('GELASIO_FONT', '/usr/share/fonts/truetype/google-fonts/ofl/gelasio/Gelasio[wght].ttf')

# Where each suit shape is cut from, in a cut-out GPT card: (card, x0, y0, x1, y1).
SUIT_SOURCE = {
    'C': ('10C', 74, 67, 123, 116),
    'D': ('10D', 78, 68, 122, 125),
    'S': ('9S', 81, 69, 123, 117),
    'H': ('KH', 19, 80, 68, 127),
}

# Pip centers for the number cards. The columns stay clear of both corner indexes.
L, C, R = 98, 125, 152
PIPS = {
    '2': [(C, 60), (C, 290)],
    '3': [(C, 60), (C, 175), (C, 290)],
    '4': [(L, 60), (R, 60), (L, 290), (R, 290)],
    '5': [(L, 60), (R, 60), (C, 175), (L, 290), (R, 290)],
    '6': [(L, 60), (R, 60), (L, 175), (R, 175), (L, 290), (R, 290)],
    '7': [(L, 60), (R, 60), (C, 117), (L, 175), (R, 175), (L, 290), (R, 290)],
    '8': [(L, 60), (R, 60), (C, 117), (L, 175), (R, 175), (C, 233), (L, 290), (R, 290)],
    '9': [(L, 60), (R, 60), (L, 137), (R, 137), (C, 175), (L, 213), (R, 213), (L, 290), (R, 290)],
    '10': [(L, 60), (R, 60), (C, 98), (L, 137), (R, 137), (L, 213), (R, 213), (C, 252), (L, 290), (R, 290)],
}

# Corner indexes: centre x, top / bottom y.
TOP_LEFT_X, BOTTOM_RIGHT_X = 37, 213
RANK_HEIGHT, SUIT_HEIGHT = 50, 38


# ------------------------------------------------------------------ loading

def cut_out(file: Path) -> np.ndarray:
    """The card without the transparent margin around it, stretched to W × H."""
    a = np.array(Image.open(file).convert('RGBA'))
    solid = a[..., 3] > 250
    rows = np.where(solid.mean(1) > 0.5)[0]
    cols = np.where(solid.mean(0) > 0.5)[0]
    card = Image.fromarray(a[rows.min() + 1:rows.max(), cols.min() + 1:cols.max()])
    out = np.array(card.resize((W, H), Image.LANCZOS)).astype(float)
    out[..., 3] = 255
    return out


def rounded_mask() -> np.ndarray:
    big = Image.new('L', (W * 4, H * 4), 0)
    ImageDraw.Draw(big).rounded_rectangle((0, 0, W * 4 - 1, H * 4 - 1), RADIUS * 4, fill=255)
    return np.array(big.resize((W, H), Image.LANCZOS)).astype(float)


def luminance(rgb):
    return rgb[..., 0] * 0.299 + rgb[..., 1] * 0.587 + rgb[..., 2] * 0.114


def ink_mask(card):
    rgb = card[..., :3]
    red = (rgb[..., 0] - rgb[..., 1] > 70) & (rgb[..., 0] > 90)
    return red | (rgb.sum(-1) < 330)


def paper_mask(card):
    rgb = card[..., :3]
    return (rgb.sum(-1) > 560) & (rgb.max(-1) - rgb.min(-1) < 90)


# ------------------------------------------------------------------ paper

def blank_paper(card):
    """The card with all its ink painted over by the paper around it."""
    mask = ndimage.binary_dilation(ink_mask(card), iterations=3)
    keep = (~mask).astype(float)
    out = card.copy()
    den = ndimage.gaussian_filter(keep, 9) + 1e-6
    for c in range(3):
        num = ndimage.gaussian_filter(card[..., c] * keep, 9)
        out[..., c] = np.where(mask, num / den, card[..., c])
    grain = np.random.default_rng(3).normal(0, 2.0, (H, W, 1))
    out[..., :3] = np.where(mask[..., None], out[..., :3] + grain, out[..., :3])
    return out


def remove_indexes(card, paper):
    """Paint over the corner indexes: ink shapes near a corner with only paper around them."""
    ink = ink_mask(card)
    paper_px = paper_mask(card)
    labels, _ = ndimage.label(ink)
    erase = np.zeros(ink.shape, bool)
    for i, sl in enumerate(ndimage.find_objects(labels), start=1):
        ys, xs = sl
        near_corner = (xs.stop <= 90 and ys.stop <= 150) or (xs.start >= 160 and ys.start >= 200)
        if not near_corner or xs.stop - xs.start > 75 or ys.stop - ys.start > 75:
            continue
        shape = labels == i
        ring = ndimage.binary_dilation(shape, iterations=5) & ~ndimage.binary_dilation(shape, iterations=2)
        if paper_px[ring].mean() > 0.85:
            erase |= shape
    erase = ndimage.binary_dilation(erase, iterations=3)
    soft = ndimage.gaussian_filter(erase.astype(float), 1.0)[..., None]
    out = card.copy()
    out[..., :3] = card[..., :3] * (1 - soft) + paper[..., :3] * soft
    return out


# ------------------------------------------------------------------ glyphs

def suit_shape(cards, suit):
    """Alpha (0…1) of a GPT suit shape."""
    name, x0, y0, x1, y1 = SUIT_SOURCE[suit]
    card = cards[name]
    pad = 3
    region = card[y0 - pad:y1 + pad, x0 - pad:x1 + pad]
    shape = ink_mask(card)[y0 - pad:y1 + pad, x0 - pad:x1 + pad]
    labels, _ = ndimage.label(shape)
    sizes = ndimage.sum(shape, labels, range(1, labels.max() + 1))
    main = ndimage.binary_dilation(labels == (np.argmax(sizes) + 1), iterations=2)
    ink_l = luminance((RED if suit in 'DH' else BLACK)[None, None, :])
    alpha = np.clip((222 - luminance(region[..., :3])) / (222 - ink_l), 0, 1) * main
    return alpha


def scaled(alpha, height, sharpen=False):
    h, w = alpha.shape
    width = max(1, round(w * height / h))
    img = Image.fromarray((alpha * 255).astype('uint8')).resize((width, height), Image.LANCZOS)
    out = np.array(img).astype(float) / 255
    if sharpen:
        out = np.clip((out - 0.5) * 2.2 + 0.5, 0, 1)
    return out


def rank_shape(rank, height):
    """Alpha (0…1) of the rank in a bold serif, `height` px tall."""
    size = 400
    f = ImageFont.truetype(SERIF, size)
    f.set_variation_by_axes([700])
    box = f.getbbox(rank)
    img = Image.new('L', (box[2] - box[0] + 20, box[3] - box[1] + 20), 0)
    ImageDraw.Draw(img).text((10 - box[0], 10 - box[1]), rank, font=f, fill=255)
    img = img.crop(img.getbbox())
    width = round(img.width * height / img.height)
    if rank == '10':
        width = min(width, 52)
    return np.array(img.resize((width, height), Image.LANCZOS)).astype(float) / 255


def stamp(card, alpha, color, cx, top):
    h, w = alpha.shape
    x0 = int(round(cx - w / 2))
    region = card[top:top + h, x0:x0 + w, :3]
    a = alpha[..., None]
    card[top:top + h, x0:x0 + w, :3] = region * (1 - a) + color * a


def overlaps_ink(card, cx, top, alpha):
    h, w = alpha.shape
    x0 = int(round(cx - w / 2))
    return ink_mask(card)[top:top + h, x0:x0 + w].sum() > 8


# ------------------------------------------------------------------ cards

def draw_indexes(card, rank, suit, shapes):
    color = RED if suit in 'DH' else BLACK
    r = rank_shape(rank, RANK_HEIGHT if rank != '10' else RANK_HEIGHT - 4)
    s = scaled(shapes[suit], SUIT_HEIGHT + (6 if suit == 'D' else 0))
    rank_bottom = 343
    suit_top = rank_bottom - r.shape[0] - 8 - s.shape[0]
    suit_x = BOTTOM_RIGHT_X
    if overlaps_ink(card, suit_x, suit_top, s):
        # The figure reaches into the corner: put the suit beside the rank instead.
        suit_x = BOTTOM_RIGHT_X - r.shape[1] / 2 - s.shape[1] / 2 - 8
        suit_top = rank_bottom - s.shape[0] - 4
    stamp(card, r, color, TOP_LEFT_X, 12)
    stamp(card, s, color, TOP_LEFT_X, 12 + r.shape[0] + 10)
    stamp(card, s, color, suit_x, suit_top)
    stamp(card, r, color, BOTTOM_RIGHT_X, rank_bottom - r.shape[0])


def illustrated_face(paper, art, rank, suit):
    """Keep the original paper clear beneath the indexes at both corners."""
    face = Image.fromarray(paper.clip(0, 255).astype('uint8'), 'RGBA')
    if rank in 'JQK':
        portrait = art[rank + suit].resize((130, 162), Image.LANCZOS)
        face.alpha_composite(portrait, (60, 13))
        face.alpha_composite(portrait.transpose(Image.Transpose.ROTATE_180), (60, 175))
    elif rank == 'A':
        face.alpha_composite(art['AH'].resize((138, 138), Image.LANCZOS), (56, 106))
    else:
        pip = art[suit].copy()
        pip.thumbnail((38, 40), Image.LANCZOS)
        positions = PIPS[rank]
        assert len(positions) == int(rank)
        for x, y in positions:
            symbol = pip if y <= H // 2 else pip.transpose(Image.Transpose.ROTATE_180)
            face.alpha_composite(symbol, (x - pip.width // 2, y - pip.height // 2))
    return np.array(face, dtype=float)


def build(source: Path, out: Path):
    out.mkdir(parents=True, exist_ok=True)
    files = [p for p in source.iterdir() if p.suffix in ('.png', '.webp')]
    cards = {p.stem: cut_out(p) for p in files}
    paper = blank_paper(cards['AD'])
    shapes = {s: suit_shape(cards, s) for s in 'CDHS'}
    art = {p.stem: Image.open(p).convert('RGBA') for p in (source.parent / 'illustrations').glob('*.webp')}
    mask = rounded_mask()
    for suit in 'CDHS':
        for rank in RANKS:
            code = rank + suit
            if rank in 'AJQK' and code in cards and code not in art:
                card = remove_indexes(cards[code], paper)
            else:
                card = illustrated_face(paper, art, rank, suit)
            draw_indexes(card, rank, suit, shapes)
            card[..., 3] = mask
            Image.fromarray(card.clip(0, 255).astype('uint8'), 'RGBA').save(out / f'{rank}{suit}.webp', 'WEBP', quality=90, method=6)
    print(f'{4 * len(RANKS)} cards → {out}')


if __name__ == '__main__':
    build(Path(sys.argv[1]), Path(sys.argv[2]))
