"""
LEGACY for the board, the pieces, the title and the background (7.12.2026: GPT pictures – app/scripts/game-packs/import.py,
the board's margin is now 0.081; do not run: it would overwrite them and pack.json).
Builds the AT-7 „Дама“ asset pack using the shared gold skin.
The 24 inlaid points must match the game’s 7 × 7 grid and BOARD_MARGIN.
The full-screen reference is kept in extras.

    python3 app/scripts/morris/build.py
"""
import importlib.util
import json
import shutil
from pathlib import Path

from PIL import Image, ImageDraw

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
if not Path(dama.FONT).is_file():
    dama.FONT = 'LiberationSerif-Bold.ttf'
ludo = load('ludo')

POINTS = ['a1', 'd1', 'g1', 'b2', 'd2', 'f2', 'c3', 'd3', 'e3', 'a4', 'b4', 'c4', 'e4', 'f4', 'g4', 'c5', 'd5', 'e5', 'b6', 'd6', 'f6', 'a7', 'd7', 'g7']
COPIES = {name: name for name in ['background@2x.webp', 'menu@2x.webp', 'avatar-player@2x.webp', 'avatar-opponent@2x.webp', 'button-dark@2x.webp', 'button-gold@2x.webp', 'label@2x.webp']}


def xy(col, row):
    step = SIZE * (1 - 2 * MARGIN) / 6
    return SIZE * MARGIN + col * step, SIZE * MARGIN + (6 - row) * step


def board():
    frame = ludo.wood(SIZE, base=(92, 48, 27), seed=13)
    face = ludo.wood(SIZE, base=(203, 164, 111), seed=11)
    draw = ImageDraw.Draw(frame)
    draw.rounded_rectangle((7, 7, 1192, 1192), radius=42, outline=(42, 24, 16), width=14)
    draw.rounded_rectangle((21, 21, 1178, 1178), radius=32, outline=(209, 157, 69), width=5)
    draw.rounded_rectangle((30, 30, 1169, 1169), radius=27, outline=(105, 62, 33), width=6)
    inset = Image.new('L', frame.size)
    ImageDraw.Draw(inset).rounded_rectangle((39, 39, 1160, 1160), radius=19, fill=255)
    frame.paste(face, mask=inset)
    draw.rounded_rectangle((39, 39, 1160, 1160), radius=19, outline=(239, 191, 107), width=4)

    tracks = []
    for ring in range(3):
        corners = [(ring, ring), (ring, 6 - ring), (6 - ring, 6 - ring), (6 - ring, ring)]
        tracks.append([xy(*point) for point in corners + corners[:1]])
    for start, end in [((3, 0), (3, 2)), ((3, 4), (3, 6)), ((0, 3), (2, 3)), ((4, 3), (6, 3))]:
        tracks.append([xy(*start), xy(*end)])
    for width, color in [(20, (228, 185, 122)), (15, (78, 42, 22)), (5, (116, 65, 36))]:
        for track in tracks:
            draw.line(track, fill=color, width=width, joint='curve')

    points = [xy('abcdefg'.index(p[0]), int(p[1]) - 1) for p in POINTS]
    mask = Image.new('L', frame.size)
    mask_draw = ImageDraw.Draw(mask)
    for x, y in points:
        draw.ellipse((x - 30, y - 30, x + 30, y + 30), fill=(71, 37, 22))
        mask_draw.ellipse((x - 25, y - 25, x + 25, y + 25), fill=255)
    gold = dama.gold_gradient(frame.size)
    gold.putalpha(mask)
    frame.alpha_composite(gold)
    for x, y in points:
        draw.ellipse((x - 15, y - 15, x + 15, y + 15), fill=(104, 57, 28))
        draw.ellipse((x - 7, y - 7, x + 7, y + 7), fill=(247, 215, 146))

    silhouette = Image.new('L', frame.size)
    ImageDraw.Draw(silhouette).rounded_rectangle((0, 0, SIZE - 1, SIZE - 1), radius=50, fill=255)
    frame.putalpha(silhouette)
    return frame


def counter(side):
    """Reuse the turned ivory/ebony disc and engrave the three-square motif."""
    style = ROOT / 'dama' / 'pieces' / f'{side}M@2x.png'
    piece = Image.open(style).convert('RGBA')
    engraving = Image.new('RGBA', (400, 400))
    draw = ImageDraw.Draw(engraving)
    ink = (141, 98, 49, 225) if side == 'w' else (223, 173, 90, 235)
    for extent in (72, 49, 26):
        draw.rectangle((200 - extent, 200 - extent, 200 + extent, 200 + extent), outline=ink, width=5)
    for anchor, inner in [((128, 200), (174, 200)), ((226, 200), (272, 200)),
                          ((200, 128), (200, 174)), ((200, 226), (200, 272))]:
        draw.line((anchor, inner), fill=ink, width=5)
    piece.alpha_composite(engraving.resize(piece.size, Image.Resampling.LANCZOS))
    return piece


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / 'pieces').mkdir(exist_ok=True)
    for dst, src in COPIES.items():
        shutil.copyfile(ROOT / 'chess' / src, OUT / dst)
    for side, name in (('w', 'white'), ('b', 'black')):
        counter(side).save(OUT / 'pieces' / f'{name}@2x.png', optimize=True)
    board().save(OUT / 'board@2x.png', optimize=True)
    dama.title(('ДАМА',)).save(OUT / 'title@2x.png', optimize=True)
    theme = json.loads((ROOT / 'chess' / 'pack.json').read_text())['theme']
    pack = {
        'id': 'morris',
        'name': 'Дама',
        'skin': 'gold',
        'description': 'Дизайн на „Дама“ (AT-7): орехова рамка, светла дървена дъска с месингови точки, гравирани пулове от слонова кост и абанос и общи елементи от „Шах“.',
        'theme': theme,
        'assets': {
            'morrisBoard': 'board@2x.png',
            'background': 'background@2x.webp',
            'title': 'title@2x.png',
            'menuButton': 'menu@2x.webp',
            'avatarPlayer': 'avatar-player@2x.webp',
            'avatarOpponent': 'avatar-opponent@2x.webp',
            'buttonDark': 'button-dark@2x.webp',
            'buttonGold': 'button-gold@2x.webp',
            'label': 'label@2x.webp',
            'pieceWhite': 'pieces/white@2x.png',
            'pieceBlack': 'pieces/black@2x.png',
        },
        'extras': {
            'reference': {'file': 'extras/reference.png', 'note': 'Референция на началния екран, 390 × 844 @2x'},
        },
    }
    (OUT / 'pack.json').write_text(json.dumps(pack, ensure_ascii=False, indent=2) + '\n')
    print('morris pack →', OUT)


if __name__ == '__main__':
    main()
