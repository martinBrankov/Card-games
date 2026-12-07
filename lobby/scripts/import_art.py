"""
Brings Martin's pictures into the lobby: banners, game logos and the header's scenes from GPT, as WebP in lobby/banners/.

    python3 -I lobby/scripts/import_art.py banner <picture> <game id> <wide|tall|square|panorama|tower>
    python3 -I lobby/scripts/import_art.py logo   <picture> <game id>
    python3 -I lobby/scripts/import_art.py header <folder>      # GPT's delivery: header-<scene>-back / -front, spark, divider

banner – full size, RGB, quality 84 → <game>-<kind>.webp. Kinds: wide 3:2, tall 2:3, square 1:1,
         panorama 2:1, tower 1:2; a picture of another shape is cut to the kind's shape around its middle
         (GPT may only make 3:2 / 2:3 – ask it to keep everything in the middle band).
logo   – a picture with real transparency (a crest with the name); cut to what is visible (alpha > 6,
         plus a few px for the glow), at most 960 px wide, transparency kept → <game>-logo.webp.
header – every `header-<scene>-back.png` (the scene, opaque) → `header-<scene>-panorama.webp` and
         `header-<scene>-front.png` (its front objects, transparent, same canvas) → `header-<scene>-front.webp`,
         both cut to 2:1 the same way (so they stay on top of each other); `spark.png` → `lobby-spark.webp`
         (cut to what is visible, 256 px) and `divider.png` → `lobby-divider.webp` (cut, at most 2048 px wide).
         Then `python3 lobby/scripts/small.py` for the half-size copies. The scenes are listed in lobby.json → header.
The build finds them by name (lobby/build.mjs). Run with `python3 -I` on files from outside.
"""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image

BANNERS = Path(__file__).resolve().parent.parent / 'banners'
ASPECT = {'wide': 3 / 2, 'tall': 2 / 3, 'square': 1, 'panorama': 2, 'tower': 1 / 2}
LOGO_MAX_WIDTH = 960
LOGO_MARGIN = 8
HEADER_SIZE = (2048, 1024)
SPARK_SIZE = 256
DIVIDER_MAX_WIDTH = 2048


def banner(src: Path, game: str, kind: str) -> Path:
    image = Image.open(src).convert('RGB')
    target = ASPECT[kind]
    aspect = image.width / image.height
    if abs(aspect / target - 1) > 0.03:
        if aspect > target:
            w = round(image.height * target)
            box = ((image.width - w) // 2, 0, (image.width - w) // 2 + w, image.height)
        else:
            h = round(image.width / target)
            box = (0, (image.height - h) // 2, image.width, (image.height - h) // 2 + h)
        print(f'  ~ {src.name}: {image.width} x {image.height} cut to {kind} {box[2] - box[0]} x {box[3] - box[1]}')
        image = image.crop(box)
    out = BANNERS / f'{game}-{kind}.webp'
    image.save(out, 'WEBP', quality=84, method=6)
    return out


def visible(image: Image.Image, name: str) -> Image.Image:
    """The picture cut to what is visible (alpha > 6), plus a few px for the glow."""
    alpha = np.asarray(image)[:, :, 3]
    ys, xs = np.nonzero(alpha > 6)
    if not len(xs):
        raise SystemExit(f'{name}: no visible pixels (no transparency?)')
    box = (max(0, xs.min() - LOGO_MARGIN), max(0, ys.min() - LOGO_MARGIN), min(image.width, xs.max() + 1 + LOGO_MARGIN), min(image.height, ys.max() + 1 + LOGO_MARGIN))
    return image.crop(box)


def logo(src: Path, game: str) -> Path:
    image = visible(Image.open(src).convert('RGBA'), src.name)
    if image.width > LOGO_MAX_WIDTH:
        image = image.resize((LOGO_MAX_WIDTH, round(image.height * LOGO_MAX_WIDTH / image.width)), Image.LANCZOS)
    out = BANNERS / f'{game}-logo.webp'
    image.save(out, 'WEBP', quality=88, method=6)
    return out


def two_to_one(image: Image.Image) -> Image.Image:
    """Cut to 2:1 around the middle (a 3:2 picture loses its top and bottom) and scaled to HEADER_SIZE."""
    w, h = image.size
    if w / h < 2:
        band = round(w / 2)
        image = image.crop((0, (h - band) // 2, w, (h - band) // 2 + band))
    elif w / h > 2.02:
        width = 2 * h
        image = image.crop(((w - width) // 2, 0, (w - width) // 2 + width, h))
    return image.resize(HEADER_SIZE, Image.LANCZOS) if image.size != HEADER_SIZE else image


def header(folder: Path) -> list[Path]:
    """GPT's header delivery: the scenes (back + front), the glint and the ornament."""
    done = []
    for src in sorted(folder.glob('header-*-back.png')):
        scene = src.stem[len('header-'):-len('-back')]
        out = BANNERS / f'header-{scene}-panorama.webp'
        two_to_one(Image.open(src).convert('RGB')).save(out, 'WEBP', quality=84, method=6)
        done.append(out)
        front = folder / f'header-{scene}-front.png'
        if front.exists():
            out = BANNERS / f'header-{scene}-front.webp'
            two_to_one(Image.open(front).convert('RGBA')).save(out, 'WEBP', quality=88, method=6, exact=True)
            done.append(out)
    spark = folder / 'spark.png'
    if spark.exists():
        image = visible(Image.open(spark).convert('RGBA'), spark.name)
        side = max(image.size)
        square = Image.new('RGBA', (side, side), (0, 0, 0, 0))
        square.paste(image, ((side - image.width) // 2, (side - image.height) // 2))
        out = BANNERS / 'lobby-spark.webp'
        square.resize((SPARK_SIZE, SPARK_SIZE), Image.LANCZOS).save(out, 'WEBP', quality=90, method=6, exact=True)
        done.append(out)
    divider = folder / 'divider.png'
    if divider.exists():
        image = visible(Image.open(divider).convert('RGBA'), divider.name)
        if image.width > DIVIDER_MAX_WIDTH:
            image = image.resize((DIVIDER_MAX_WIDTH, round(image.height * DIVIDER_MAX_WIDTH / image.width)), Image.LANCZOS)
        out = BANNERS / 'lobby-divider.webp'
        image.save(out, 'WEBP', quality=88, method=6, exact=True)
        done.append(out)
    return done


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument('what', choices=['banner', 'logo', 'header'])
    parser.add_argument('picture', type=Path)
    parser.add_argument('game', nargs='?')
    parser.add_argument('kind', nargs='?', choices=list(ASPECT))
    args = parser.parse_args()
    if args.what == 'header':
        for out in header(args.picture):
            with Image.open(out) as done:
                print(f'  {out.name}: {done.width} x {done.height}, {out.stat().st_size // 1024} KB')
        return
    if not args.game:
        raise SystemExit('banner / logo need a game id')
    if args.what == 'banner':
        if not args.kind:
            raise SystemExit('banner needs a kind: wide, tall or square')
        out = banner(args.picture, args.game, args.kind)
    else:
        out = logo(args.picture, args.game)
    with Image.open(out) as done:
        print(f'  {out.name}: {done.width} x {done.height}, {out.stat().st_size // 1024} KB')


if __name__ == '__main__':
    main()
