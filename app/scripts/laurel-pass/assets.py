"""Turn Martin's pictures for „Лавровият проход“ into the files of the `laurel-pass` asset pack.

    python3 -I app/scripts/laurel-pass/assets.py <folder with the originals> app/public/asset-packs/laurel-pass
    python3 -I app/scripts/laurel-pass/assets.py --route <map picture>      (needs scikit-image)

The second form traces the road of a new map and prints the route in map units (600 wide) for `config.ts`:
road-coloured pixels → the biggest piece → skeleton → the path from its top end to its bottom end → simplified
(4 px). Add the start inside the gate and the end on the map's edge by hand, then check it on the picture.

The originals (ChatGPT pictures, Dec 2026) are matched by name:
  Fantasy Valley Path…              → board.webp            the map (941 x 1672, kept as it is)
  Armoured Archer Watchtower…       → tower-archer.webp     single-target tower
  Golden Ballista Watchtower…       → tower-ballista.webp   the slowing tower
  Red-Haired Celtic Warrior Run…    → celt-run.webp         8 frames, walking towards the viewer (down the map)
  Celtic Warrior Walking Cycle…     → celt-walk.webp        12 frames, walking to the right (flipped for left)
  ChatGPT Image …                   → celt-heavy.webp       the heavy warrior (one picture)
  Medieval Advisor and … Build Pads → advisor.webp, build-pad.webp
  (made here)                       → water.webp (the running part of the stream on the left), water-flow.webp
                                      (a tileable displacement map that makes it flow)

What it cleans: the walk sheet's fake half-transparent white ground, the advisor sheet's painted checkerboard,
the red halo some pictures have around their figures. Sheets are cut into equal cells, every frame is cropped to
the same box (so the figure does not jump) and the frames are put in one row.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as ndi

FRAME_HEIGHT = 240
TOWER_HEIGHT = 360
HEAVY_HEIGHT = 300


def find(folder: Path, start: str) -> Path:
    for path in folder.iterdir():
        if path.name.startswith(start):
            return path
    raise SystemExit(f'missing original: {start}…')


def rgba(path: Path) -> np.ndarray:
    return np.array(Image.open(path).convert('RGBA')).astype(np.float32)


def save(arr: np.ndarray, path: Path, quality: int = 86) -> None:
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), 'RGBA' if arr.shape[2] == 4 else 'RGB')
    img.save(path, 'WEBP', quality=quality, method=6)
    print(f'{path.name}: {img.size[0]} x {img.size[1]}, {path.stat().st_size // 1024} KB')


def drop_red_halo(a: np.ndarray) -> np.ndarray:
    """Half-transparent reddish pixels around a figure are a generator artefact: make them transparent, then
    pull the edge in by one pixel so no coloured rim is left."""
    r, g, b, al = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    halo = (al < 235) & (r > g * 1.45) & (r > b * 1.45)
    al = np.where(halo, 0, al)
    eroded = ndi.minimum_filter(al, size=3)
    a[..., 3] = np.where(al < 255, np.minimum(al, eroded + 40), al)
    return a


def crop_alpha(a: np.ndarray, pad: int = 2) -> np.ndarray:
    ys, xs = np.nonzero(a[..., 3] > 10)
    return a[max(0, ys.min() - pad): ys.max() + pad + 1, max(0, xs.min() - pad): xs.max() + pad + 1]


def resize(a: np.ndarray, height: int) -> np.ndarray:
    img = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA')
    width = round(img.width * height / img.height)
    # premultiplied resize, so transparent pixels do not bleed their colour into the edge
    pre = np.array(img).astype(np.float32)
    pre[..., :3] *= pre[..., 3:4] / 255
    small = np.array(Image.fromarray(pre.astype(np.uint8), 'RGBA').resize((width, height), Image.LANCZOS)).astype(np.float32)
    alpha = np.maximum(small[..., 3:4], 1)
    small[..., :3] = np.where(small[..., 3:4] > 0, small[..., :3] * 255 / alpha, 0)
    return small


def sheet(frames: list[np.ndarray], height: int) -> np.ndarray:
    """Crop every frame to the box that holds all of them, scale, and put them in one row."""
    boxes = [np.argwhere(f[..., 3] > 20) for f in frames]
    top = min(b[:, 0].min() for b in boxes)
    bottom = max(b[:, 0].max() for b in boxes)
    left = min(b[:, 1].min() for b in boxes)
    right = max(b[:, 1].max() for b in boxes)
    cells = [resize(f[top: bottom + 1, left: right + 1], height) for f in frames]
    return np.concatenate(cells, axis=1)


def cells(a: np.ndarray, columns: int, rows: int) -> list[np.ndarray]:
    h, w = a.shape[:2]
    return [a[round(r * h / rows): round((r + 1) * h / rows), round(c * w / columns): round((c + 1) * w / columns)] for r in range(rows) for c in range(columns)]


def walk_sheet(path: Path) -> np.ndarray:
    """The walk sheet lies on a half-transparent white ground (alpha 106–200); the figures are ~252."""
    a = rgba(path)
    al = np.clip((a[..., 3] - 205) / (250 - 205), 0, 1)
    # cut the light ground off the edges: whitish pixels at the rim of the figure
    light = (a[..., :3].min(axis=2) > 225) & (al < 1)
    al = np.where(light, 0, al)
    al = ndi.minimum_filter(al, size=3) * 0.35 + al * 0.65
    a[..., 3] = al * 255
    return a


def checker_cutout(rgb: np.ndarray) -> np.ndarray:
    """A figure painted on a checkerboard: the board is light and grey; flood it from the rim, stop at the outline.
    Only the biggest piece stays (specks of the board that the flood did not reach go)."""
    lum = rgb.mean(axis=2)
    sat = rgb.max(axis=2) - rgb.min(axis=2)
    ground = (lum > 190) & (sat < 26)
    lab, _ = ndi.label(ground)
    rim = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    figure = ~np.isin(lab, list(rim))
    pieces, count = ndi.label(figure)
    if count > 1:
        sizes = ndi.sum(figure, pieces, range(1, count + 1))
        figure = pieces == (np.argmax(sizes) + 1)
    figure = ndi.binary_fill_holes(figure)
    alpha = ndi.gaussian_filter(figure.astype(np.float32), 0.7)
    return np.dstack([rgb, alpha * 255])


def glow_cutout(rgb: np.ndarray, ground: float = 230.0, glow: float = 190.0) -> np.ndarray:
    """A glowing pad on a white / grey checkerboard. The board is neutral, so a pixel's saturation tells how much
    glow it holds (alpha = saturation / the glow's own); the disc inside the glowing ring is solid. The colour is
    then un-mixed from an average board grey."""
    sat = rgb.max(axis=2) - rgb.min(axis=2)
    alpha = np.clip((sat - 6) / glow, 0, 1)
    ring = ndi.binary_closing(alpha > 0.45, iterations=4)
    lab, count = ndi.label(ring)
    if count:
        sizes = ndi.sum(ring, lab, range(1, count + 1))
        ring = lab == (np.argmax(sizes) + 1)
    disc = ndi.binary_erosion(ndi.binary_fill_holes(ring), iterations=3)
    alpha = np.maximum(alpha, ndi.gaussian_filter(disc.astype(np.float32), 1.0))
    safe = np.maximum(alpha, 0.04)[..., None]
    colour = (rgb - (1 - safe) * ground) / safe
    return np.dstack([np.clip(colour, 0, 255), alpha * 255])


def trace_route(path: Path) -> None:
    from collections import deque

    from skimage.morphology import skeletonize

    img = np.array(Image.open(path).convert('RGB')).astype(int)
    r, g, b = img[..., 0], img[..., 1], img[..., 2]
    road = (r > 200) & (g > 145) & (g < 215) & (b > 60) & (b < 140) & (r - g > 35) & (g - b > 55)
    road = ndi.binary_closing(ndi.binary_opening(road, iterations=2), iterations=6)
    lab, count = ndi.label(road)
    road = ndi.binary_fill_holes(lab == (np.argmax(ndi.sum(road, lab, range(1, count + 1))) + 1))
    points = np.argwhere(skeletonize(ndi.binary_opening(road, iterations=8)))
    on = set(map(tuple, points))
    start, end = tuple(points[points[:, 0].argmin()]), tuple(points[points[:, 0].argmax()])
    prev = {start: None}
    queue = deque([start])
    while queue:
        p = queue.popleft()
        if p == end:
            break
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                n = (p[0] + dy, p[1] + dx)
                if n in on and n not in prev:
                    prev[n] = p
                    queue.append(n)
    line, p = [], end
    while p:
        line.append((p[1], p[0]))
        p = prev[p]
    line = np.array(line[::-1], float)

    def simplify(pts: np.ndarray, eps: float) -> np.ndarray:
        a, z = pts[0], pts[-1]
        ab, v = z - a, pts - a
        d = np.abs(ab[0] * v[:, 1] - ab[1] * v[:, 0]) / max(np.hypot(*ab), 1e-9)
        i = int(d.argmax())
        if len(pts) > 2 and d[i] > eps:
            return np.vstack([simplify(pts[: i + 1], eps)[:-1], simplify(pts[i:], eps)])
        return np.array([a, z])

    k = 600 / img.shape[1]
    print([{'x': round(x * k), 'y': round(y * k)} for x, y in simplify(line, 4)])


def water(board: np.ndarray, out: Path, region=(540, 1420, 0, 360), calm_from: int = 790) -> None:
    """The running part of the stream on the left of the map, saved as `water.webp`: the water's own colours with
    alpha = where it may ripple. Inside `region` (y0, y1, x0, x1 in picture pixels) that is the blue water, but
    - not the waterfall and its foamy pool (above `calm_from`, faded in over 40 px) – falling water ripples wrong,
    - not white foam (at the bridge), with a margin,
    - not the last pixels at the banks (eroded), so trees and rocks beside it never move.
    Where the alpha is low the colour is the nearest water's, so a ripple never drags a tree's colour into the
    water. Prints the box in map units for `config.ts`. Also writes the flow map: two channels of smooth noise
    that wrap around, stretched along the stream (down), so a scrolling displacement reads as running water."""
    r, g, b = board[..., 0], board[..., 1], board[..., 2]
    blue = (b > r + 30) & (g > r) & (b > 70)
    foam = (r > 185) & (g > 200) & (b > 205) & ((np.max(board, axis=2) - np.min(board, axis=2)) < 70)
    inside = np.zeros_like(blue)
    y0, y1, x0, x1 = region
    inside[y0:y1, x0:x1] = True
    water_px = ndi.binary_closing(ndi.binary_opening(blue & inside, iterations=1), iterations=3)
    lab, count = ndi.label(water_px)
    sizes = ndi.sum(water_px, lab, range(1, count + 1))
    water_px = np.isin(lab, [i + 1 for i, size in enumerate(sizes) if size > 400])
    calm = ndi.binary_dilation(foam, iterations=7)
    mask = ndi.binary_erosion(water_px & ~calm, iterations=3)
    alpha = ndi.gaussian_filter(mask.astype(np.float32), 2.0)
    rows = np.arange(board.shape[0])[:, None]
    alpha *= np.clip((rows - calm_from) / 40, 0, 1)
    # every pixel takes the colour of the nearest water pixel (water pixels keep their own)
    _, (iy, ix) = ndi.distance_transform_edt(~water_px, return_indices=True)
    surface = board[iy, ix].astype(np.float32)
    ys, xs = np.nonzero(alpha > 0.02)
    top, bottom, left, right = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    save(np.dstack([surface[top:bottom, left:right], alpha[top:bottom, left:right] * 255]), out / 'water.webp', quality=88)
    k = 600 / board.shape[1]
    print(f'water area (map units): x {left * k:.1f}, y {top * k:.1f}, width {(right - left) * k:.1f}, height {(bottom - top) * k:.1f}')

    rng = np.random.default_rng(7)
    size = 256
    channels = []
    for _ in range(2):
        noise = ndi.gaussian_filter(rng.standard_normal((size, size)), sigma=(10, 4), mode='wrap')
        noise = (noise - noise.mean()) / (noise.std() * 3)
        channels.append(np.clip(128 + noise * 127, 0, 255))
    flow = np.dstack([channels[0], channels[1], np.full((size, size), 128.0), np.full((size, size), 255.0)])
    Image.fromarray(flow.astype(np.uint8), 'RGBA').save(out / 'water-flow.webp', 'WEBP', lossless=True)
    print('water-flow.webp: 256 x 256 (lossless)')


def main(src: Path, out: Path) -> None:
    out.mkdir(parents=True, exist_ok=True)

    board = Image.open(find(src, 'Fantasy Valley Path')).convert('RGB')
    board.save(out / 'board.webp', 'WEBP', quality=82, method=6)
    print(f'board.webp: {board.width} x {board.height}, {(out / "board.webp").stat().st_size // 1024} KB')
    water(np.array(board).astype(np.int32), out)

    for name, start in (('tower-archer', 'Armoured Archer'), ('tower-ballista', 'Golden Ballista')):
        save(resize(crop_alpha(drop_red_halo(rgba(find(src, start)))), TOWER_HEIGHT), out / f'{name}.webp')

    save(resize(crop_alpha(drop_red_halo(rgba(find(src, 'ChatGPT Image')))), HEAVY_HEIGHT), out / 'celt-heavy.webp')

    run = drop_red_halo(rgba(find(src, 'Red-Haired Celtic Warrior Run')))
    save(sheet(cells(run, 8, 1), FRAME_HEIGHT), out / 'celt-run.webp')

    walk = walk_sheet(find(src, 'Celtic Warrior Walking'))
    save(sheet(cells(walk, 6, 2), FRAME_HEIGHT), out / 'celt-walk.webp')

    sheet_rgb = np.array(Image.open(find(src, 'Medieval Advisor')).convert('RGB')).astype(np.float32)
    advisor = checker_cutout(sheet_rgb[0:592, 0:700])
    save(resize(crop_alpha(advisor), 300), out / 'advisor.webp')
    pad = glow_cutout(sheet_rgb[60:350, 720:1180])
    save(resize(crop_alpha(pad), 150), out / 'build-pad.webp')


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    if sys.argv[1] == '--route':
        trace_route(Path(sys.argv[2]))
    else:
        main(Path(sys.argv[1]), Path(sys.argv[2]))
