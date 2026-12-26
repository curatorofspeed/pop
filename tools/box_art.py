"""Box art for a set checklist: the product shot trimmed to the box, on a transparent background.

    ~/Claude/Hitl/.venv/bin/python -I tools/box_art.py <slug> <downloaded image> [<slug> <image> ...]

Writes img/sets/<slug>.webp (at most 760px on the long side, like F1 Card Index's). A shot on a white
backdrop gets the backdrop cut away, flood-filled in from the image edges so white inside the box stays
(TOL=10 by default: how far from pure white still counts as backdrop). Then add the set to
tools/data/set-boxes.js (size / ox / oy on its colour panel) and run tools/build.sh.
Needs Pillow (with webp) and numpy: the Hitl venv has both. Keep downloads in their own folder.
"""
import os
import sys
from collections import deque

import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOL = int(os.environ.get('TOL', '10'))


def cut_white(im):
    """transparent where a pixel is near-white and connected to the image's edge"""
    a = np.asarray(im.convert('RGB')).astype(np.int16)
    h, w, _ = a.shape
    near = (255 - a).max(axis=2) <= TOL
    seen = np.zeros((h, w), bool)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if near[y, x] and not seen[y, x]:
                seen[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if near[y, x] and not seen[y, x]:
                seen[y, x] = True
                q.append((y, x))
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and near[ny, nx] and not seen[ny, nx]:
                seen[ny, nx] = True
                q.append((ny, nx))
    alpha = Image.fromarray(np.where(seen, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.7))   # soft edge
    out = im.convert('RGBA')
    out.putalpha(alpha)
    return out


def box_art(slug, src):
    im = Image.open(src).convert('RGBA')
    if (np.asarray(im.getchannel('A')) < 250).mean() < 0.02:     # no real transparency: a white backdrop
        im = cut_white(im)
    else:                                                        # a soft shadow fades out before the crop, not at a hard edge
        im.putalpha(im.getchannel('A').point(lambda v: max(0, v - 12) * 255 // 243))
    im = im.crop(im.getchannel('A').point(lambda v: 255 if v > 12 else 0).getbbox())
    im.thumbnail((760, 760), Image.LANCZOS)
    dst = os.path.join(ROOT, 'img', 'sets', slug + '.webp')
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    im.save(dst, 'WEBP', quality=86, method=6)
    print(f'{slug}: {im.size[0]}x{im.size[1]} (aspect {im.size[0] / im.size[1]:.2f}), {os.path.getsize(dst) // 1024} KB -> {os.path.relpath(dst, ROOT)}')


if __name__ == '__main__':
    args = sys.argv[1:]
    if not args or len(args) % 2:
        sys.exit(__doc__)
    for i in range(0, len(args), 2):
        box_art(args[i], args[i + 1])
