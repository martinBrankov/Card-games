"""The app's icon from the lobby's logo (GPT's picture): python3 mobile/android/icon.py, after lobby-logo.webp changes."""
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
SIDE = 432   # 108 dp at xxxhdpi, of which the launcher shows a circle of 66–72 dp
WIDTH = 288  # 72 dp

logo = Image.open(HERE.parent.parent / 'lobby/banners/lobby-logo.webp').convert('RGBA')
logo = logo.resize((WIDTH, round(logo.height * WIDTH / logo.width)), Image.LANCZOS)
icon = Image.new('RGBA', (SIDE, SIDE))
icon.alpha_composite(logo, ((SIDE - logo.width) // 2, (SIDE - logo.height) // 2))
for name in ('ic_launcher_foreground',):
    icon.save(HERE / 'res/mipmap-xxxhdpi' / f'{name}.png', optimize=True)
