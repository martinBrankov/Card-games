"""White queen: the cutout keeps light-square residue that has the piece's own colour, so its
silhouette is traced by hand (in the 86 × 85 crop at x 53, y 90) and used as the alpha mask.
usage: python3 -I queen.py <in white_queen.png> <out>"""
import sys
from PIL import Image, ImageDraw, ImageFilter
OUTLINE = [(10,26),(10,22),(13,19),(17,19),(20,21),(21,25),(24,34),(28,42),(30,48),(29,40),(27,30),(27,22),(28,15),(32,12),(36,14),(38,18),
           (39,26),(41,36),(42,43),(45,32),(48,22),(47,17),(48,12),(52,9),(56,11),(58,16),(57,24),(57,34),(58,45),(60,36),(62,26),(63,22),
           (63,17),(66,15),(70,16),(73,20),(72,25),(70,32),(69,42),(68,52),(66,60),(70,66),(74,72),(76,78),(76,82),(24,82),(24,76),(26,70),
           (26,63),(24,57),(21,48),(18,40),(14,33),(11,29)]
OX, OY, S = 53, 90, 4
src = Image.open(sys.argv[1]).convert('RGBA')
mask = Image.new('L', (src.width * S, src.height * S), 0)
ImageDraw.Draw(mask).polygon([((x + OX) * S, (y + OY) * S) for x, y in OUTLINE], fill=255)
mask = mask.filter(ImageFilter.GaussianBlur(S * 0.6)).resize(src.size, Image.LANCZOS)
r, g, b, a = src.split()
a = Image.fromarray(__import__('numpy').minimum(__import__('numpy').array(a), __import__('numpy').array(mask)))
Image.merge('RGBA', (r, g, b, a)).save(sys.argv[2])
