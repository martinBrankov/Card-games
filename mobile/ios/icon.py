"""The iPhone app's icon and start screen from the lobby's logo (GPT's picture): python3 mobile/ios/icon.py, after lobby-logo.webp changes."""
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
DARK = (7, 7, 9)

logo = Image.open(HERE.parent.parent / 'lobby/banners/lobby-logo.webp').convert('RGBA')
for name, side, part in (('icon', 1024, 0.86), ('splash', 1366, 0.34)):  # of the start screen a phone shows the middle 46 %
    width = round(side * part)
    picture = Image.new('RGB', (side, side), DARK)  # no transparency: the App Store refuses it
    small = logo.resize((width, round(logo.height * width / logo.width)), Image.LANCZOS)
    picture.paste(small, ((side - small.width) // 2, (side - small.height) // 2), small)
    picture.save(HERE / f'{name}.png', optimize=True)
