"""
Imports the GPT pictures of the gold-skin board games and puzzles (Судоку, Миночистач, Скъпоценности,
Пъзел 15, Бесеница, Го, Пет в редица, Реверси, Манкала, Точки и квадратчета, Змии и стълби) into the
`gold` pack: every picture is cut to its visible part (alpha > 16), pieces are centred on a square,
scaled to the size the game needs (about 3 × the size on a phone) and saved as WebP under
`app/public/asset-packs/gold/games/<game>/<name>@2x.webp`. The dice of Табла are copied for Змии и стълби.

The source is the delivery folder of GPT (`docs/gpt-assets/delivered/<game>/<name>.png`, codes of
`docs/gpt-assets/`). Board geometry measured on these pictures is kept in the game factories.

    python3 -I app/scripts/gold-games/import.py docs/gpt-assets/delivered
"""
import shutil
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public' / 'asset-packs' / 'gold' / 'games'
TABLA_DICE = ROOT / 'public' / 'asset-packs' / 'tabla' / 'dice'

# code → (how to cut, longest side in px). `crop` = cut to the visible part; `square` = cut, then centre
# on a transparent square (pieces of a set get the same size and centre); `full` = an opaque picture as it is.
PICTURES = {
    'sudoku/board': ('crop', 1024),
    'sudoku/box-done': ('crop', 384),
    'minesweeper/tray': ('crop', 768),
    'minesweeper/tile': ('crop', 128),
    'minesweeper/tile-open': ('crop', 128),
    'minesweeper/flag': ('square', 128),
    'minesweeper/flag-wrong': ('square', 128),
    'minesweeper/mine': ('square', 128),
    'minesweeper/mine-hit': ('square', 128),
    'jewels/tray': ('crop', 1024),
    'jewels/ruby': ('square', 160),
    'jewels/emerald': ('square', 160),
    'jewels/sapphire': ('square', 160),
    'jewels/topaz': ('square', 160),
    'jewels/amethyst': ('square', 160),
    'jewels/star': ('square', 160),
    'jewels/selected': ('square', 192),
    'fifteen/tray': ('crop', 1024),
    'fifteen/tile': ('crop', 256),
    'fifteen/tile-home': ('crop', 256),
    'hangman/key': ('crop', 144),
    'hangman/key-hit': ('crop', 144),
    'hangman/key-miss': ('crop', 144),
    **{f'hangman/stage-{n}': ('full', 768) for n in range(8)},
    'hangman/won': ('full', 768),
    'go/board': ('crop', 1024),
    'go/stone-black': ('square', 160),
    'go/stone-white': ('square', 160),
    'gomoku/board': ('crop', 1024),
    'reversi/board': ('crop', 1024),
    'reversi/disc-black': ('square', 160),
    'reversi/disc-white': ('square', 160),
    'reversi/disc-flip': ('crop', 160),
    'mancala/board': ('crop', 1280),
    **{f'mancala/seed-{n}': ('square', 48) for n in range(1, 7)},
    'dots/board': ('crop', 1024),
    'dots/dot': ('square', 64),
    'dots/line-red': ('line', 24),
    'dots/line-blue': ('line', 24),
    'dots/box-red': ('crop', 192),
    'dots/box-blue': ('crop', 192),
    'ladders/board': ('full', 1024),
    'ladders/pawn-red': ('square', 160),
    'ladders/pawn-blue': ('square', 160),
}

ALPHA_CUT = 16


def visible(im: Image.Image) -> Image.Image:
    """The picture cut to the pixels that are not (almost) transparent."""
    box = im.getchannel('A').point(lambda a: 255 if a > ALPHA_CUT else 0).getbbox()
    return im.crop(box) if box else im


def prepare(im: Image.Image, how: str, size: int) -> Image.Image:
    if how == 'full':
        im = im.convert('RGB')
        return im.resize((size, round(im.height * size / im.width)), Image.LANCZOS) if im.width > size else im
    im = visible(im.convert('RGBA'))
    if how == 'square':
        side = max(im.size)
        canvas = Image.new('RGBA', (side, side), (0, 0, 0, 0))
        canvas.paste(im, ((side - im.width) // 2, (side - im.height) // 2))
        im = canvas
    if how == 'line':
        # a bar across: `size` px high (its round ends stay round when the game stretches it as a nine-slice)
        return im.resize((round(im.width * size / im.height), size), Image.LANCZOS)
    scale = size / max(im.size)
    return im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS) if scale < 1 else im


def main(source: Path) -> None:
    for code, (how, size) in PICTURES.items():
        src = source / f'{code}.png'
        if not src.exists():
            print(f'– missing {src}')
            continue
        game, name = code.split('/')
        out = OUT / game / f'{name}@2x.webp'
        out.parent.mkdir(parents=True, exist_ok=True)
        im = prepare(Image.open(src), how, size)
        im.save(out, 'WEBP', quality=84 if how == 'full' else 88, method=6)
        print(f'✓ {code:24s} {im.size[0]:4d} × {im.size[1]:<4d} {out.stat().st_size // 1024:4d} KB')
    dice = OUT / 'ladders'
    for n in range(1, 7):
        shutil.copyfile(TABLA_DICE / f'die-{n}@2x.webp', dice / f'die-{n}@2x.webp')
    print('✓ ladders/die-1…6 (copied from Табла)')


if __name__ == '__main__':
    main(Path(sys.argv[1] if len(sys.argv) > 1 else ROOT.parent / 'docs' / 'gpt-assets' / 'delivered'))
