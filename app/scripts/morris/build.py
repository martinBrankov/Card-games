"""
Builds the `morris` asset pack („Дама“ / мелница) in the look of the other games, until GPT's design arrives:

- board: drawn here – light wood with a gold frame, three squares joined at their middles in dark wood,
  gold-rimmed points (the grid must match app/src/game/morris: 7 × 7 with BOARD_MARGIN around it);
- pieces: the light and dark men of the `dama` pack (the checkers of Табла);
- title: „ДАМА“ on the chess title plate (scripts/dama/build.py → title());
- background, portraits, menu, plates and buttons: copies from the chess pack.

    python3 app/scripts/morris/build.py
"""
import importlib.util
import json
import shutil
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1] / 'public' / 'asset-packs'
OUT = ROOT / 'morris'
SIZE = 1200
MARGIN = 0.08  # MorrisFactory.BOARD_MARGIN


def load(name):
    spec = importlib.util.spec_from_file_location(f'{name}_build', HERE.parent / name / 'build.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


dama = load('dama')
ludo = load('ludo')

POINTS = ['a1', 'd1', 'g1', 'b2', 'd2', 'f2', 'c3', 'd3', 'e3', 'a4', 'b4', 'c4', 'e4', 'f4', 'g4', 'c5', 'd5', 'e5', 'b6', 'd6', 'f6', 'a7', 'd7', 'g7']
COPIES = {name: name for name in ['background@2x.webp', 'menu@2x.webp', 'avatar-player@2x.webp', 'avatar-opponent@2x.webp', 'button-dark@2x.webp', 'button-gold@2x.webp', 'label@2x.webp']}


def xy(col, row):
    step = SIZE * (1 - 2 * MARGIN) / 6
    return SIZE * MARGIN + col * step, SIZE * MARGIN + (6 - row) * step


def board():
    img = ludo.wood(SIZE, base=(214, 184, 134), seed=11)
    d = ImageDraw.Draw(img)
    band = int(SIZE * 0.022)
    d.rectangle([0, 0, SIZE - 1, SIZE - 1], outline=(70, 40, 16), width=band)
    d.rectangle([band, band, SIZE - 1 - band, SIZE - 1 - band], outline=(214, 170, 80), width=5)
    lines = Image.new('RGBA', img.size, (0, 0, 0, 0))
    ld = ImageDraw.Draw(lines)
    width = 14
    for k in range(3):  # the three squares
        a, b = xy(k, 6 - k), xy(6 - k, k)
        ld.rectangle([a[0], a[1], b[0], b[1]], outline=(78, 46, 18, 255), width=width)
    for (c1, r1), (c2, r2) in [((3, 0), (3, 2)), ((3, 4), (3, 6)), ((0, 3), (2, 3)), ((4, 3), (6, 3))]:  # the middles
        ld.line([xy(c1, r1), xy(c2, r2)], fill=(78, 46, 18, 255), width=width)
    shadow = Image.new('RGBA', img.size, (0, 0, 0, 0))
    shadow.putalpha(lines.getchannel('A').filter(ImageFilter.GaussianBlur(5)).point(lambda v: int(v * 0.45)))
    img.alpha_composite(shadow, (3, 5))
    img.alpha_composite(lines)
    gold = dama.gold_gradient(img.size)
    mask = Image.new('L', img.size, 0)
    md = ImageDraw.Draw(mask)
    for p in POINTS:
        x, y = xy('abcdefg'.index(p[0]), int(p[1]) - 1)
        r = SIZE * 0.028
        d.ellipse([x - r - 5, y - r - 5, x + r + 5, y + r + 5], fill=(60, 36, 12))
        md.ellipse([x - r, y - r, x + r, y + r], fill=255)
    gold.putalpha(mask)
    img.alpha_composite(gold)
    d = ImageDraw.Draw(img)
    for p in POINTS:
        x, y = xy('abcdefg'.index(p[0]), int(p[1]) - 1)
        r = SIZE * 0.012
        d.ellipse([x - r, y - r, x + r, y + r], fill=(120, 78, 24))
    return img


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / 'pieces').mkdir(exist_ok=True)
    for dst, src in COPIES.items():
        shutil.copyfile(ROOT / 'chess' / src, OUT / dst)
    for src, dst in (('wM', 'white'), ('bM', 'black')):  # the Шашки men (PNG since AT-5)
        Image.open(ROOT / 'dama' / 'pieces' / f'{src}@2x.png').save(OUT / 'pieces' / f'{dst}@2x.webp', quality=92)
    board().save(OUT / 'board@2x.webp', quality=92)
    dama.title(('ДАМА',)).save(OUT / 'title@2x.webp', quality=92)
    theme = json.loads((ROOT / 'chess' / 'pack.json').read_text())['theme']
    pack = {
        'id': 'morris',
        'name': 'Дама',
        'skin': 'gold',
        'description': 'Временният вид на „Дама“ (мелница) от scripts/morris/build.py: дъската е нарисувана от скрипта (три квадрата, златни точки), пуловете са от „Шашки“ (Табла), фонът, портретите, бутоните и табелите – от „Шах“, заглавието – в рамката на Шах. Заменя се с дизайна от GPT, когато пристигне.',
        'theme': theme,
        'assets': {
            'morrisBoard': 'board@2x.webp',
            'background': 'background@2x.webp',
            'title': 'title@2x.webp',
            'menuButton': 'menu@2x.webp',
            'avatarPlayer': 'avatar-player@2x.webp',
            'avatarOpponent': 'avatar-opponent@2x.webp',
            'buttonDark': 'button-dark@2x.webp',
            'buttonGold': 'button-gold@2x.webp',
            'label': 'label@2x.webp',
            'pieceWhite': 'pieces/white@2x.webp',
            'pieceBlack': 'pieces/black@2x.webp',
        },
        'extras': {},
    }
    (OUT / 'pack.json').write_text(json.dumps(pack, ensure_ascii=False, indent=2) + '\n')
    print('morris pack →', OUT)


if __name__ == '__main__':
    main()
