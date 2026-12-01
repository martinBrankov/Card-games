"""Chess board: the framed board has glitches in the h-file and the first rank; the clean 8 × 8 grid
(board_8x8_no_frame) is pasted into the frame. usage: python3 -I board.py <frame.png> <grid.png> <out> <x> <y> <size>"""
import sys
from PIL import Image
frame = Image.open(sys.argv[1]).convert('RGBA')
grid = Image.open(sys.argv[2]).convert('RGBA')
x, y = int(sys.argv[4]), int(sys.argv[5])
size = int(sys.argv[6])
grid = grid.resize((size, size), Image.LANCZOS)  # cover the frame's whole inside
frame.alpha_composite(grid, (x, y))
frame.save(sys.argv[3])
