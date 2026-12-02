"""
Builds the `dama` asset pack (Шашки – Russian draughts, „руска дама“) from the pictures the other games already have,
so Дама looks like Шах and Табла until GPT's own design for it arrives:

- board: the chess board with light and dark squares swapped (the chess picture has a light a1;
  draughts needs a dark corner on the left, with the pieces on the dark squares); frame and letters kept;
- background, menu button, portraits, plates and buttons: copies from the `chess` pack;
- men: the light / dark checkers of the `tabla` pack;
- kings: the same checker with a gold crown on it;
- title: the chess title with its word replaced by „ДАМА“ (same plate, laurels and gold).

    python3 app/scripts/dama/build.py
"""
import json
import shutil
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2] / 'public' / 'asset-packs'
CHESS, TABLA, OUT = ROOT / 'chess', ROOT / 'tabla', ROOT / 'dama'
FONT = '/usr/share/fonts/truetype/freefont/FreeSerifBold.ttf'
PIECE = 160  # px of a piece picture (@2x)

COPIES = {  # dama file ← chess file
    'background@2x.webp': 'background@2x.webp',
    'menu@2x.webp': 'menu@2x.webp',
    'avatar-player@2x.webp': 'avatar-player@2x.webp',
    'avatar-opponent@2x.webp': 'avatar-opponent@2x.webp',
    'button-dark@2x.webp': 'button-dark@2x.webp',
    'button-gold@2x.webp': 'button-gold@2x.webp',
    'label@2x.webp': 'label@2x.webp',
    'scoreboard@2x.webp': 'scoreboard@2x.webp',
}


def gold_gradient(size, top=(250, 226, 160), mid=(214, 168, 76), bottom=(140, 96, 34)):
    """A vertical gold gradient picture (RGBA)."""
    w, h = size
    y = np.linspace(0, 1, h)[:, None]
    def lerp(a, b, t):
        return a + (b - a) * t
    rgb = np.where(y < 0.5, lerp(np.array(top), np.array(mid), y * 2), lerp(np.array(mid), np.array(bottom), (y - 0.5) * 2))
    arr = np.repeat(rgb[:, None, :], w, axis=1).reshape(h, w, 3)
    alpha = np.full((h, w, 1), 255)
    return Image.fromarray(np.concatenate([arr, alpha], axis=2).astype(np.uint8), 'RGBA')


def piece(src: Path, king: bool) -> Image.Image:
    """A checker on a square canvas; a king gets a gold crown on top."""
    im = Image.open(src).convert('RGBA')
    side = max(im.size)
    canvas = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    canvas.paste(im, ((side - im.width) // 2, (side - im.height) // 2), im)
    canvas = canvas.resize((PIECE, PIECE), Image.LANCZOS)
    if not king:
        return canvas
    # crown: three points with balls on a band, in gold with a dark outline and a soft shadow
    c = PIECE / 2
    pts = [(c - 34, c + 14), (c - 34, c - 16), (c - 18, c - 2), (c, c - 26), (c + 18, c - 2), (c + 34, c - 16), (c + 34, c + 14)]
    mask = Image.new('L', (PIECE, PIECE), 0)
    d = ImageDraw.Draw(mask)
    d.polygon(pts, fill=255)
    for x, y in [(c - 34, c - 18), (c, c - 28), (c + 34, c - 18)]:
        d.ellipse([x - 6, y - 6, x + 6, y + 6], fill=255)
    d.rectangle([c - 34, c + 10, c + 34, c + 18], fill=255)
    shadow = Image.new('RGBA', (PIECE, PIECE), (0, 0, 0, 0))
    shadow.putalpha(mask.filter(ImageFilter.GaussianBlur(4)).point(lambda v: int(v * 0.6)))
    canvas.alpha_composite(shadow, (2, 3))
    outline = mask.filter(ImageFilter.MaxFilter(5))
    dark = Image.new('RGBA', (PIECE, PIECE), (70, 44, 10, 255))
    dark.putalpha(outline)
    canvas.alpha_composite(dark)
    gold = gold_gradient((PIECE, PIECE))
    gold.putalpha(mask)
    canvas.alpha_composite(gold)
    return canvas


def board() -> Image.Image:
    """The chess board with each pair of columns swapped square by square, so a1 is dark."""
    im = Image.open(CHESS / 'board@2x.webp').convert('RGBA')
    x0, y0, size = 74, 71, 1108  # the squares inside the 1254 px picture (as in DamaFactory)
    edges = [round(x0 + size * i / 8) for i in range(9)]
    rows = [round(y0 + size * i / 8) for i in range(9)]
    out = im.copy()
    for c in range(8):
        src = c ^ 1
        for r in range(8):
            w = edges[c + 1] - edges[c]
            h = rows[r + 1] - rows[r]
            tile = im.crop((edges[src], rows[r], edges[src] + w, rows[r] + h))
            out.paste(tile, (edges[c], rows[r]))
    return out


def title(lines=('ДАМА',)) -> Image.Image:
    """The chess title plate with other words instead of „ШАХ“ (and without the small chess king on top); one or two lines."""
    im = Image.open(CHESS / 'title@2x.webp').convert('RGBA')
    w, h = im.size
    rgb = cv2.cvtColor(np.array(im)[:, :, :3], cv2.COLOR_RGB2BGR)
    hole = np.zeros((h, w), np.uint8)
    hole[int(h * 0.30):int(h * 0.86), int(w * 0.27):int(w * 0.75)] = 255  # the word
    hole[0:int(h * 0.30), int(w * 0.46):int(w * 0.56)] = 255  # the king above it
    hole = cv2.dilate(hole, np.ones((9, 9), np.uint8))  # also the gold glow around the letters
    filled = cv2.inpaint(rgb, hole, 15, cv2.INPAINT_TELEA)
    # the felt's grain back over the smooth fill
    rng = np.random.default_rng(7)
    grain = rng.normal(0, 7, (h, w, 1))
    filled = np.where(hole[:, :, None] > 0, np.clip(filled.astype(float) * 0.92 + grain, 0, 255), filled).astype(np.uint8)
    base = Image.fromarray(cv2.cvtColor(filled, cv2.COLOR_BGR2RGB)).convert('RGBA')
    base.putalpha(im.getchannel('A'))
    # the word in gold with a dark edge and a shadow
    mask = Image.new('L', (w, h), 0)
    size = h * (0.50 if len(lines) == 1 else 0.27)
    font = ImageFont.truetype(FONT, int(size))
    while max(font.getbbox(t)[2] - font.getbbox(t)[0] for t in lines) > w * (0.48 if len(lines) == 1 else 0.46):  # stay between the laurels
        size *= 0.95
        font = ImageFont.truetype(FONT, int(size))
    centres = [0.56] if len(lines) == 1 else [0.41, 0.72]
    for text, cy in zip(lines, centres):
        box = font.getbbox(text)
        tw, th = box[2] - box[0], box[3] - box[1]
        x, y = (w - tw) / 2 - box[0], h * cy - th / 2 - box[1]
        ImageDraw.Draw(mask).text((x, y), text, font=font, fill=255)
    shadow = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    shadow.putalpha(mask.filter(ImageFilter.GaussianBlur(3)).point(lambda v: int(v * 0.7)))
    base.alpha_composite(shadow, (2, 3))
    edge = Image.new('RGBA', (w, h), (60, 38, 8, 255))
    edge.putalpha(mask.filter(ImageFilter.MaxFilter(3)))
    base.alpha_composite(edge)
    gold = gold_gradient((w, h))
    gold.putalpha(mask)
    base.alpha_composite(gold)
    return base


def main():
    (OUT / 'pieces').mkdir(parents=True, exist_ok=True)
    for dst, src in COPIES.items():
        shutil.copyfile(CHESS / src, OUT / dst)
    for color, src in (('w', 'checker-white@2x.webp'), ('b', 'checker-black@2x.webp')):
        piece(TABLA / src, False).save(OUT / 'pieces' / f'{color}M@2x.webp', quality=92)
        piece(TABLA / src, True).save(OUT / 'pieces' / f'{color}K@2x.webp', quality=92)
    title(('ШАШКИ',)).save(OUT / 'title@2x.webp', quality=92)
    board().save(OUT / 'board@2x.webp', quality=92)
    chess = json.loads((CHESS / 'pack.json').read_text())
    pack = {
        'id': 'dama',
        'name': 'Шашки',
        'skin': 'gold',
        'description': 'Временният вид на Шашки (руска дама), сглобен от Шах и Табла (scripts/dama/build.py): дъската, фонът, портретите, бутоните и табелите от „Шах“, пуловете от „Табла“, дамите – същите пулове със златна корона, заглавие ШАШКИ в рамката на шахматното. Заменя се с дизайна от GPT, когато пристигне.',
        'theme': chess['theme'],
        'assets': {
            'chessBoard': 'board@2x.webp',
            'background': 'background@2x.webp',
            'title': 'title@2x.webp',
            'menuButton': 'menu@2x.webp',
            'avatarPlayer': 'avatar-player@2x.webp',
            'avatarOpponent': 'avatar-opponent@2x.webp',
            'buttonDark': 'button-dark@2x.webp',
            'buttonGold': 'button-gold@2x.webp',
            'label': 'label@2x.webp',
            'scorePlate': 'scoreboard@2x.webp',
            'pieceWM': 'pieces/wM@2x.webp',
            'pieceWK': 'pieces/wK@2x.webp',
            'pieceBM': 'pieces/bM@2x.webp',
            'pieceBK': 'pieces/bK@2x.webp',
        },
        'extras': {},
    }
    (OUT / 'pack.json').write_text(json.dumps(pack, ensure_ascii=False, indent=2) + '\n')
    print('dama pack →', OUT)


if __name__ == '__main__':
    main()
