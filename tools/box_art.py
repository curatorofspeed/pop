"""Box art for a set checklist: the product shot trimmed to the box, on a transparent background.

    ~/Claude/Hitl/.venv/bin/python -I tools/box_art.py <slug> <downloaded image> [<slug> <image> ...]

Writes img/sets/<slug>.webp (at most 760px on the long side, like F1 Card Index's). A shot on a white
backdrop gets the backdrop cut away, flood-filled in from the image edges so white inside the box stays
(TOL=10 by default: how far from pure white still counts as backdrop), and what it bled into the box's
edge taken out. Then add the set to tools/data/set-boxes.js (size / ox / oy on its colour panel), or for a
release without a set page name the file in its RACES entry's "art" (hub.html), and run tools/build.sh.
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
    seen |= specks(~seen)
    rgb, alpha = clean_edge(a.astype(np.float32), seen)
    out = Image.fromarray(rgb.round().astype(np.uint8)).convert('RGBA')
    out.putalpha(Image.fromarray((alpha * 255).round().astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.5)))   # soft edge
    return out


def specks(kept, r=3):
    """stray dots of a photo's noise left standing in the cut-away backdrop: too few kept pixels around them to be the box"""
    c = np.pad(np.pad(kept.astype(np.int32), r), ((1, 0), (1, 0))).cumsum(axis=0).cumsum(axis=1)
    d = 2 * r + 1
    return kept & (c[d:, d:] - c[:-d, d:] - c[d:, :-d] + c[:-d, :-d] < 15)


def clean_edge(rgb, seen, width=3):
    """the white backdrop bleeds into the box's outermost pixels, which draws a pale line round a dark box on a dark
    page: those pixels take the box's own colour from just inside, and as much see-through as they held white"""
    def near(mask):                                     # the mask grown by one pixel, corners included
        m = np.pad(mask, 1)
        return np.logical_or.reduce([m[1 + y:m.shape[0] - 1 + y, 1 + x:m.shape[1] - 1 + x] for y in (-1, 0, 1) for x in (-1, 0, 1)])
    rings, grown = [], seen
    for _ in range(width):
        more = near(grown)
        rings.append(more & ~grown)
        grown = more
    own, known = rgb.copy(), ~grown
    for ring in reversed(rings):                        # from the inside out, each ring takes its inner neighbours' mean
        c, k = np.pad(own * known[..., None], ((1, 1), (1, 1), (0, 0))), np.pad(known.astype(np.float32), 1)
        cut = lambda m, y, x: m[1 + y:m.shape[0] - 1 + y, 1 + x:m.shape[1] - 1 + x]
        total = sum(cut(c, y, x) for y in (-1, 0, 1) for x in (-1, 0, 1))
        count = sum(cut(k, y, x) for y in (-1, 0, 1) for x in (-1, 0, 1))
        ok = ring & (count > 0)
        own[ok] = total[ok] / count[ok][:, None]
        known = known | ok
    alpha = np.where(seen, 0.0, 1.0).astype(np.float32)
    edge = (grown & ~seen) & known
    dark = 255 - own                                    # how far the box's own colour is from white
    share = ((255 - rgb) * dark).sum(axis=2) / np.maximum((dark ** 2).sum(axis=2), 1)
    fix = edge & (dark.mean(axis=2) > 40) & (share < 0.97)      # a pale edge can't be told from the backdrop: left alone
    alpha[fix] = np.clip(share[fix], 0, 1)
    out = rgb.copy()
    out[fix] = own[fix]
    return out, alpha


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
