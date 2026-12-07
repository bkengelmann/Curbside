#!/usr/bin/env python3
"""Draws the Curbside app icons into site/."""
from PIL import Image, ImageDraw
import math, pathlib, sys
root = pathlib.Path(__file__).resolve().parent.parent
S = 1024
im = Image.new('RGB', (S, S))
d = ImageDraw.Draw(im)
top, bot = (245, 195, 140), (247, 236, 214)
for y in range(S):
    t = min(1, y / (S * 0.6))
    d.line([(0, y), (S, y)], fill=tuple(int(top[i] + (bot[i] - top[i]) * t) for i in range(3)))
ink = (44, 36, 33)
# asphalt pad
d.rounded_rectangle([150, 330, 874, 900], 70, fill=(58, 53, 51), outline=ink, width=14)
for x in (330, 512, 694):
    for y0 in range(370, 870, 70):
        d.line([(x, y0), (x, y0 + 38)], fill=(234, 220, 191), width=10)
# cherry car facing up, in the middle lane
def car(cx, cy, w, h, col, dk):
    d.rounded_rectangle([cx - w/2 + 10, cy - h/2 + 16, cx + w/2 + 10, cy + h/2 + 16], 60, fill=(30, 26, 25))
    d.rounded_rectangle([cx - w/2, cy - h/2, cx + w/2, cy + h/2], 62, fill=col, outline=dk, width=12)
    d.rounded_rectangle([cx - w/2 + 26, cy - h/2 + 70, cx + w/2 - 26, cy - h/2 + 130], 22, fill=(47, 61, 71))
    d.rounded_rectangle([cx - w/2 + 30, cy - h/2 + 150, cx + w/2 - 30, cy + h/2 - 90], 30, fill=tuple(min(255, c + 40) for c in col))
    d.rounded_rectangle([cx - w/2 + 30, cy + h/2 - 78, cx + w/2 - 30, cy + h/2 - 40], 16, fill=(47, 61, 71))
    for sx in (-1, 1):
        d.ellipse([cx + sx * (w/2 - 34) - 20, cy - h/2 + 14, cx + sx * (w/2 - 34) + 20, cy - h/2 + 54], fill=(255, 246, 200), outline=dk, width=6)
car(512, 640, 200, 380, (214, 69, 61), (156, 44, 38))
# mustard starburst
cx, cy = 790, 220
for a in range(0, 360, 45):
    r = math.radians(a)
    d.line([(cx, cy), (cx + 120 * math.cos(r), cy + 120 * math.sin(r))], fill=(226, 169, 43), width=26)
d.ellipse([cx - 44, cy - 44, cx + 44, cy + 44], fill=(79, 179, 156), outline=ink, width=12)
# a waiting rider (mint) on the curb, top-left
rx, ry = 270, 240
d.rounded_rectangle([rx - 52, ry - 10, rx + 52, ry + 90], 46, fill=(214, 69, 61), outline=ink, width=12)
d.ellipse([rx - 36, ry - 92, rx + 36, ry - 20], fill=(243, 228, 207), outline=ink, width=12)
d.rectangle([rx - 56, ry - 98, rx + 56, ry - 84], fill=ink)
d.rounded_rectangle([rx - 32, ry - 140, rx + 32, ry - 86], 14, fill=ink)
for size, name in ((512, 'icon-512.png'), (192, 'icon-192.png'), (180, 'apple-touch-icon.png')):
    im.resize((size, size), Image.LANCZOS).save((pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else root / 'site') / name)
print('icons done')
