"""
LEGACY for the pieces, the title and the background (7.12.2026: GPT pictures – app/scripts/game-packs/import.py;
do not run: it would overwrite them and pack.json).
Builds the `dama` asset pack (Шашки – Russian draughts, „руска дама“) from the pictures the other games already have,
so Дама looks like Шах and Табла until GPT's own design for it arrives:

- board: the chess board as it is (its a1 is dark, as draughts needs; squares from x 74, y 71, 1108 px in 1254 px);
- background, menu button, portraits, plates and buttons: copies from the `chess` pack;
- men and kings: drawn by `pieces.py` (ivory / ebony discs, kings with a big gold crown) – AT-5;
- title: the chess title with its word replaced by „ШАШКИ“ (same plate, laurels and gold);
- extras/reference.webp: a screenshot of the game (take it with tools/check/shot.py, see docs).

    python3 app/scripts/dama/build.py
"""
import json
import shutil
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2] / 'public' / 'asset-packs'
CHESS, OUT = ROOT / 'chess', ROOT / 'dama'
FONT = '/usr/share/fonts/truetype/freefont/FreeSerifBold.ttf'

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
    import sys
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import pieces as drawn_pieces  # here, so ludo / morris can load this file for title() alone
    (OUT / 'pieces').mkdir(parents=True, exist_ok=True)
    for dst, src in COPIES.items():
        shutil.copyfile(CHESS / src, OUT / dst)
    for code in ('wM', 'wK', 'bM', 'bK'):
        drawn_pieces.render(code).save(OUT / 'pieces' / f'{code}@2x.png', optimize=True)
    title(('ШАШКИ',)).save(OUT / 'title@2x.png', optimize=True)
    shutil.copyfile(CHESS / 'board@2x.webp', OUT / 'board@2x.webp')  # as it is: a1 is dark (an older version swapped columns and made it light)
    chess = json.loads((CHESS / 'pack.json').read_text())
    pack = {
        'id': 'dama',
        'name': 'Шашки',
        'skin': 'gold',
        'description': 'Видът на Шашки (руска дама, задача AT-5), в стила на Шах и Табла (scripts/dama/build.py + pieces.py): дъската на Шах с тъмно a1 (1254 px, полетата започват от x 74, y 71, решетка 1108 px, поле 138,5 px), фонът, портретите, бутоните и табелите от „Шах“; четири нарисувани пула 200 × 200 (слонова кост и абанос със златна линия, дамите – с голяма златна корона и златен пръстен); заглавие ШАШКИ в рамката на шахматното.',
        'theme': chess['theme'],
        'assets': {
            'chessBoard': 'board@2x.webp',
            'background': 'background@2x.webp',
            'title': 'title@2x.png',
            'menuButton': 'menu@2x.webp',
            'avatarPlayer': 'avatar-player@2x.webp',
            'avatarOpponent': 'avatar-opponent@2x.webp',
            'buttonDark': 'button-dark@2x.webp',
            'buttonGold': 'button-gold@2x.webp',
            'label': 'label@2x.webp',
            'scorePlate': 'scoreboard@2x.webp',
            'pieceWM': 'pieces/wM@2x.png',
            'pieceWK': 'pieces/wK@2x.png',
            'pieceBM': 'pieces/bM@2x.png',
            'pieceBK': 'pieces/bK@2x.png',
        },
        'extras': {
            'reference': {'file': 'extras/reference.webp', 'note': 'Целият екран в игра, 390 × 844 @2x (снимка на играта с тези картинки)'},
            'boardWithPieces': {'file': 'extras/board-with-pieces.webp', 'note': 'Дъската с четирите вида пулове (демо позиция с две дами)'},
        },
    }
    (OUT / 'pack.json').write_text(json.dumps(pack, ensure_ascii=False, indent=2) + '\n')
    print('dama pack →', OUT)


if __name__ == '__main__':
    main()
