"""
Imports the GPT pictures of „Морска битка“ (codes `battleship/*` of `docs/gpt-assets/board.md`) into the
`battleship` pack: every object is cut to its visible part (alpha > 16), scaled to about 3 × its size on a
phone and saved as WebP (`@2x`) in `app/public/asset-packs/battleship/`.

  - background: GPT draws 2 : 3, a phone is ≈ 1 : 2, and the screen covers it, so the corner engravings
    and the side ropes would be cut off. Two strips of the plain felt (between the engravings, away from
    the little ship in the middle of the bottom) are taken out and the edges cross-faded → ≈ 1 : 2;
  - ships: cut to the hull, `SHIP_CELL` px per cell (the board draws them N cells × 0.9 cell);
  - frame and fire button: cut to the visible part (the 9-slice edges are set in `BattleshipFactory`).

The source is the delivery folder of GPT (`docs/gpt-assets/delivered/battleship/<name>.png`).

    python3 -I app/scripts/battleship/import.py docs/gpt-assets/delivered/battleship
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public' / 'asset-packs' / 'battleship'
ALPHA_CUT = 16
SHIP_CELL = 96
# picture → (output file, how, longest side px)
PICTURES = {
    'ocean': ('ocean@2x.webp', 'full', 768),
    'frame': ('frame@2x.webp', 'crop', 512),
    'fire-button': ('fire-button@2x.webp', 'crop', 752),
    'hit': ('hit@2x.webp', 'square', 160),
    'miss': ('miss@2x.webp', 'square', 160),
    'target': ('target@2x.webp', 'square', 160),
    **{f'ship-{n}': (f'ships/ship-{n}@2x.webp', 'crop', n * SHIP_CELL) for n in (2, 3, 4, 5)},
}
# strips of plain felt taken out of the background: [from, to) in px of the 1024 px wide picture
BACKGROUND_CUTS = [(365, 435), (575, 705)]
FEATHER = 30


def visible(im: Image.Image) -> Image.Image:
    """The picture cut to the pixels that are not (almost) transparent."""
    box = im.getchannel('A').point(lambda a: 255 if a > ALPHA_CUT else 0).getbbox()
    return im.crop(box) if box else im


def prepare(im: Image.Image, how: str, size: int) -> Image.Image:
    if how == 'full':
        im = im.convert('RGB')
    else:
        im = visible(im.convert('RGBA'))
    if how == 'square':
        side = max(im.size)
        canvas = Image.new('RGBA', (side, side), (0, 0, 0, 0))
        canvas.paste(im, ((side - im.width) // 2, (side - im.height) // 2))
        im = canvas
    scale = size / max(im.size)
    return im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS) if scale < 1 else im


def narrow(im: Image.Image, cuts: list[tuple[int, int]], feather: int) -> Image.Image:
    """Takes the strips `cuts` out of the picture; each seam is cross-faded over `feather` px."""
    a = np.asarray(im.convert('RGB'), dtype=np.float32)
    for start, end in sorted(cuts, reverse=True):
        left, right = a[:, :start], a[:, end:]
        t = np.linspace(0, 1, feather, dtype=np.float32)[None, :, None]
        seam = left[:, -feather:] * (1 - t) + right[:, :feather] * t
        a = np.concatenate([left[:, :-feather], seam, right[:, feather:]], axis=1)
    return Image.fromarray(np.clip(a + 0.5, 0, 255).astype(np.uint8))


def main(source: Path) -> None:
    for name, (file, how, size) in PICTURES.items():
        src = source / f'{name}.png'
        if not src.exists():
            print(f'– missing {src}')
            continue
        out = OUT / file
        out.parent.mkdir(parents=True, exist_ok=True)
        im = prepare(Image.open(src), how, size)
        im.save(out, 'WEBP', quality=84 if how == 'full' else 88, method=6)
        print(f'✓ {name:12s} {im.size[0]:4d} × {im.size[1]:<4d} {out.stat().st_size // 1024:4d} KB')
    src = source / 'background.png'
    if src.exists():
        im = narrow(Image.open(src), BACKGROUND_CUTS, FEATHER)
        out = OUT / 'background@2x.webp'
        im.save(out, 'WEBP', quality=84, method=6)
        print(f'✓ background   {im.size[0]:4d} × {im.size[1]:<4d} {out.stat().st_size // 1024:4d} KB')


if __name__ == '__main__':
    main(Path(sys.argv[1] if len(sys.argv) > 1 else ROOT.parent / 'docs' / 'gpt-assets' / 'delivered' / 'battleship'))
