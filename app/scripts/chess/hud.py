"""Chess pack pictures from the design's cutouts.
- felt: the sample has part of the settings button in its top-right corner → only the clean part.
- title: cut out on its own felt, so its edges fade out (no rectangle on the table).
usage: python3 -I hud.py <felt.jpg> <title.png> <out dir>"""
import sys
import numpy as np
from PIL import Image
felt, title, out = sys.argv[1:4]
Image.open(felt).crop((0, 210, 512, 512)).save(f'{out}/felt.webp', 'WEBP', quality=88)
t = Image.open(title).convert('RGBA')
a = np.array(t).astype(float)
h, w = a.shape[:2]
fade = 26
ramp = lambda n: np.clip(np.minimum(np.arange(n), np.arange(n)[::-1]) / fade, 0, 1)
a[..., 3] *= np.outer(ramp(h), ramp(w))
Image.fromarray(a.astype(np.uint8)).save(f'{out}/title@2x.webp', 'WEBP', quality=90)
