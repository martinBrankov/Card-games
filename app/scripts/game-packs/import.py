"""
Imports GPT pictures into the packs, as WebP `@2x`: everything of „Не се сърди, човече“, „Руни“, „Съзвучия“,
„Маджонг“ (tile, 42 faces, title), „Шашки“ (pieces, title) and „Дама“ (board, pieces, title) into their own packs, and the themed
full-screen background of every other game (`<game>/background`): into its own pack, or for the games of
the gold pack into `gold/games/<game>/background@2x.webp`.

  - `crop`: cut to the visible part (alpha > 16), then scaled so the longest side is `size`;
  - `square`: cut, centred on a transparent square (pieces of a set keep one size and centre);
  - `full`: an opaque picture, scaled;
  - `canvas`: the whole canvas kept (a mahjong face: GPT placed the motif on the tile's face), scaled;
  - `narrow`: a full-screen 2 : 3 background made ≈ 1 : 2 like a phone by taking a strip of the plain
    middle out (the seam cross-faded), so cover-fit keeps the decoration in its corners.

The 9-slice edges of buttons, plates, fields and panels are set in the factories (measured on these
outputs). The source is the delivery folder of GPT (`ai-team/data/assets/gpt/<game>/<name>.png`).

    python3 -I app/scripts/game-packs/import.py ai-team/data/assets/gpt [code prefix, e.g. runes/]
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
PACKS = ROOT / 'public' / 'asset-packs'
ALPHA_CUT = 16
PHONE = 0.495  # width / height of the narrowed backgrounds
FEATHER = 30

RUNE_COLORS = ('amber', 'teal', 'iris', 'rose')
RUNE_SYMBOLS = ('sun', 'moon', 'star', 'wave', 'seal', 'echo')
MAHJONG_FACES = (*(f'{s}{n}' for s in 'dbc' for n in range(1, 10)), 'wE', 'wS', 'wW', 'wN', 'rR', 'rG', 'rW', 'f1', 'f2', 'f3', 'f4', 's1', 's2', 's3', 's4')
# games of the gold pack: their background goes to gold/games/<game>/
GOLD_GAMES = ('358', 'baccarat', 'belot', 'black-peter', 'blackjack', 'bridge', 'holdem', 'omaha', 'poker', 'santase', 'war',
              'sudoku', 'minesweeper', 'jewels', 'fifteen', 'hangman', 'go', 'gomoku', 'reversi', 'mancala', 'dots', 'ladders')
ASSOCIATION_CARDS = ('moon-door', 'paper-tide', 'cloud-stairs', 'sun-key', 'lantern-rain', 'fish-moon', 'hourglass-tree',
                     'kite-window', 'mirror-mountain', 'orbit-garden', 'thread-island', 'comet-cup')

# code → (file in the packs folder, how, longest side px)
PICTURES = {
    'ludo/background': ('ludo/background@2x.webp', 'narrow', 0),
    'ludo/board': ('ludo/board@2x.webp', 'full', 1024),
    **{f'ludo/pawn-{c}': (f'ludo/pieces/{c}@2x.webp', 'square', 160) for c in ('red', 'blue', 'green', 'yellow')},

    **{f'runes/{c}-{s}': (f'runes/{c}-{s}@2x.webp', 'crop', 420) for c in RUNE_COLORS for s in RUNE_SYMBOLS},
    'runes/back': ('runes/card-back@2x.webp', 'crop', 420),
    'runes/table': ('runes/table@2x.webp', 'narrow', 0),
    **{f'runes/avatar-{p}': (f'runes/avatar-{p}@2x.webp', 'square', 192) for p in ('player', 'georgi', 'maria', 'ivan')},
    'runes/badge': ('runes/badge@2x.webp', 'square', 96),
    'runes/button': ('runes/button@2x.webp', 'crop', 752),
    'runes/button-main': ('runes/button-main@2x.webp', 'crop', 752),
    'runes/plate': ('runes/plate@2x.webp', 'crop', 752),

    **{f'associations/{n}': (f'associations/art/{n}@2x.webp', 'crop', 600) for n in ASSOCIATION_CARDS},
    'associations/background': ('associations/background@2x.webp', 'narrow', 0),
    'associations/panel': ('associations/panel@2x.webp', 'crop', 512),
    'associations/field': ('associations/field@2x.webp', 'crop', 752),
    'associations/plate': ('associations/plate@2x.webp', 'crop', 752),
    'associations/button': ('associations/button@2x.webp', 'crop', 752),
    'associations/button-dark': ('associations/button-dark@2x.webp', 'crop', 752),
    'associations/button-danger': ('associations/button-danger@2x.webp', 'crop', 752),
    'associations/chosen': ('associations/chosen@2x.webp', 'crop', 504),
    'associations/correct': ('associations/correct@2x.webp', 'crop', 504),
    'associations/token': ('associations/token@2x.webp', 'square', 96),
    'associations/token-right': ('associations/token-right@2x.webp', 'square', 96),
    'associations/avatar': ('associations/avatar-disc@2x.webp', 'square', 160),

    'mahjong/background': ('mahjong/background@2x.webp', 'narrow', 0),
    'mahjong/tile': ('mahjong/tile@2x.webp', 'crop', 256),
    'mahjong/title': ('mahjong/title@2x.webp', 'crop', 600),
    **{f'mahjong/{f}': (f'mahjong/faces/{f}@2x.webp', 'canvas', 240) for f in MAHJONG_FACES},

    'dama/background': ('dama/background@2x.webp', 'narrow', 0),
    'dama/title': ('dama/title@2x.webp', 'crop', 600),
    **{f'dama/{n}': (f'dama/pieces/{p}@2x.webp', 'square', 160) for n, p in (('man-white', 'wM'), ('king-white', 'wK'), ('man-black', 'bM'), ('king-black', 'bK'))},

    'chess/background': ('chess/background@2x.webp', 'narrow', 0),
    'morris/background': ('morris/background@2x.webp', 'narrow', 0),
    # the 24 studs on a 7 × 7 grid with an 8.1 % margin (MorrisFactory.BOARD_MARGIN, measured on this board)
    'morris/board': ('morris/board@2x.webp', 'full', 1024),
    'morris/title': ('morris/title@2x.webp', 'crop', 600),
    **{f'morris/piece-{c}': (f'morris/pieces/{c}@2x.webp', 'square', 160) for c in ('white', 'black')},
    'laurel-pass/background': ('laurel-pass/background@2x.webp', 'narrow', 0),
    # Табла: rows of points along the top and bottom edge – a cut would break them, so the whole picture (cover-fit)
    'tabla/background': ('tabla/background@2x.webp', 'full', 1024),
    **{f'{g}/background': (f'gold/games/{g}/background@2x.webp', 'narrow', 0) for g in GOLD_GAMES},
}


def visible(im: Image.Image) -> Image.Image:
    """The picture cut to the pixels that are not (almost) transparent."""
    box = im.getchannel('A').point(lambda a: 255 if a > ALPHA_CUT else 0).getbbox()
    return im.crop(box) if box else im


def narrow(im: Image.Image) -> Image.Image:
    """Takes a strip out of the middle so width / height ≈ PHONE; the seam is cross-faded over FEATHER px."""
    a = np.asarray(im.convert('RGB'), dtype=np.float32)
    h, w = a.shape[:2]
    cut = w - round(PHONE * h) - FEATHER
    if cut <= 0:
        return im.convert('RGB')
    start = (w - cut) // 2
    left, right = a[:, :start], a[:, start + cut:]
    t = np.linspace(0, 1, FEATHER, dtype=np.float32)[None, :, None]
    seam = left[:, -FEATHER:] * (1 - t) + right[:, :FEATHER] * t
    out = np.concatenate([left[:, :-FEATHER], seam, right[:, FEATHER:]], axis=1)
    return Image.fromarray(np.clip(out + 0.5, 0, 255).astype(np.uint8))


def prepare(im: Image.Image, how: str, size: int) -> Image.Image:
    if how == 'narrow':
        return narrow(im)
    if how == 'full':
        im = im.convert('RGB')
    elif how == 'canvas':
        im = im.convert('RGBA')
    else:
        im = visible(im.convert('RGBA'))
    if how == 'square':
        side = max(im.size)
        canvas = Image.new('RGBA', (side, side), (0, 0, 0, 0))
        canvas.paste(im, ((side - im.width) // 2, (side - im.height) // 2))
        im = canvas
    scale = size / max(im.size)
    return im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS) if scale < 1 else im


def main(source: Path, only: str = '') -> None:
    for code, (file, how, size) in PICTURES.items():
        if not code.startswith(only):
            continue
        src = source / f'{code}.png'
        if not src.exists():
            print(f'– missing {src}')
            continue
        out = PACKS / file
        out.parent.mkdir(parents=True, exist_ok=True)
        im = prepare(Image.open(src), how, size)
        im.save(out, 'WEBP', quality=84 if how in ('full', 'narrow') else 88, method=6)
        print(f'✓ {code:28s} {im.size[0]:4d} × {im.size[1]:<4d} {out.stat().st_size // 1024:4d} KB')


if __name__ == '__main__':
    main(Path(sys.argv[1] if len(sys.argv) > 1 else ROOT.parent / 'ai-team' / 'data' / 'assets' / 'gpt'), sys.argv[2] if len(sys.argv) > 2 else '')
