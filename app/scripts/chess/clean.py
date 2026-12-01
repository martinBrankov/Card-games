"""Clean chess piece cutouts: remove board residue left by automatic segmentation.
usage: python3 -I clean.py <in_dir> <out_dir>"""
import sys, numpy as np
from PIL import Image
from scipy import ndimage
src, dst = sys.argv[1], sys.argv[2]

def hsv(a):
    rgb = a[..., :3].astype(float) / 255
    mx, mn = rgb.max(-1), rgb.min(-1)
    s = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
    return mx, s, rgb

def remove_brown(a):
    """Dark-wood board pixels: reddish, saturated, mid value."""
    v, s, rgb = hsv(a)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    brown = (r > g * 1.35) & (g >= b * 0.8) & (s > 0.5) & (v > 0.18) & (v < 0.62)
    return brown

def flood_from_border(a, candidate):
    """Candidate pixels connected to the transparent outside."""
    outside = a[..., 3] < 20
    region = candidate | outside
    lab, _ = ndimage.label(region)
    border_labels = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    return np.isin(lab, list(border_labels)) & candidate

BARRIER = float(sys.argv[3]) if len(sys.argv) > 3 else 0.7
CLOSE = int(sys.argv[4]) if len(sys.argv) > 4 else 3

def keep_largest(alpha):
    """Drop specks: keep every piece of the figure bigger than 4 % of the largest."""
    lab, n = ndimage.label(alpha > 30)
    if n <= 1: return alpha
    sizes = ndimage.sum(alpha > 30, lab, range(1, n + 1))
    keep = np.isin(lab, [i + 1 for i, size in enumerate(sizes) if size >= 0.04 * sizes.max()])
    keep = ndimage.binary_dilation(keep, iterations=2)
    return np.where(keep, alpha, 0)

for name in ['white_king','white_queen','white_rook','white_bishop','white_knight','white_pawn','black_king','black_queen','black_rook','black_bishop','black_knight','black_pawn']:
    a = np.array(Image.open(f'{src}/{name}.png').convert('RGBA'))
    kill = flood_from_border(a, remove_brown(a))
    if name == 'white_queen':
        # light-square residue: flat beige without the piece's dark outline – flood from outside over near-board colours
        # light-square residue sits outside the piece's darker outline: flood from outside, stop at the outline
        v, s, rgb = hsv(a)
        barrier = ndimage.binary_dilation(v < BARRIER, iterations=1)
        residue = flood_from_border(a, ~barrier & (a[..., 3] > 0))
        # the flood leaks through gaps in the outline: the piece is what is left, closed and with its holes filled
        piece = (a[..., 3] > 0) & ~residue
        piece = ndimage.binary_fill_holes(ndimage.binary_closing(piece, iterations=CLOSE))
        kill |= (a[..., 3] > 0) & ~piece
    a[..., 3] = np.where(kill, 0, a[..., 3])
    if name == 'white_pawn':
        # a 1–2 px strip of the board's edge stays left of the pawn: thin lines don't survive an opening
        solid = ndimage.binary_opening(a[..., 3] > 30, iterations=2)
        a[..., 3] = np.where(ndimage.binary_dilation(solid, iterations=1), a[..., 3], 0)
    # soften the cut edge
    alpha = keep_largest(a[..., 3])
    edge = ndimage.binary_erosion(alpha > 0, iterations=1) ^ (alpha > 0)
    a[..., 3] = np.where(edge, (alpha * 0.6).astype(np.uint8), alpha)
    Image.fromarray(a).save(f'{dst}/{name}.png')
    print(name, int((kill).sum()), 'px removed')
