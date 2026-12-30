"""Turns design/map-src/*.png into public/map/*.webp: clean alpha, trimmed, standing on the bottom edge of a 256 px square."""
import glob, os, sys
from PIL import Image

SIZE = 256
src = sys.argv[1] if len(sys.argv) > 1 else 'design/map-src'
os.makedirs('public/map', exist_ok=True)
for f in sorted(glob.glob(src + '/*.png')):
    im = Image.open(f).convert('RGBA')
    a = im.getchannel('A').point(lambda v: 0 if v < 24 else v)
    im.putalpha(a)
    im = im.crop(a.point(lambda v: 255 if v > 90 else 0).getbbox())
    k = SIZE / max(im.size)
    im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
    out = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
    out.paste(im, ((SIZE - im.width) // 2, SIZE - im.height))
    name = os.path.splitext(os.path.basename(f))[0]
    out.save(f'public/map/{name}.webp', 'WEBP', quality=86, method=6)
    print(name, im.size)
