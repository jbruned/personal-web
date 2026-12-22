"""
Builds the eye layers used by the "eyes follow the pointer" effect on the about card.

For each eye it writes two small PNGs (84x42 px, in the coordinates of the original photo):
  eye-<l|r>-plate.png  the eye opening with the iris painted out; its alpha is the shape of
                       the opening, so it is also used as a CSS mask
  eye-<l|r>-iris.png   the iris, pupil and catchlight alone, on a transparent background

script.js slides the iris layer around inside the mask, so it disappears under the eyelids.
At rest the layers reproduce the photo exactly.

The eye outlines below are in pixels of assets/img/jbruned_leaning.webp (1200x1195). If the
photo changes they must be measured again: 'box' is the top-left corner of the 84x42 layer,
'c' and 'r' the centre and radius of the iris, 'up' and 'lo' the upper and lower edges of the
visible eye opening, and the percentages in style.css (.about-eye-l / .about-eye-r) follow
from 'box'.

Dev tool only: it needs numpy and Pillow, which are not in requirements.txt.
Usage: python build_eye_layers.py [photo] [output_dir]
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
PHOTO = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'assets/img/jbruned_leaning.webp'
OUT = Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / 'assets/img/eyes'
BW, BH, SS = 84, 42, 8   # layer size, supersampling for anti-aliased masks

EYES = {
    'l': dict(box=(503, 252), c=(541.9, 270.2), r=12.0,
              up=[(514.2, 271.9), (520, 267.8), (525, 265.3), (530, 263.6), (535, 262.8), (540, 262.4), (545, 262.4),
                  (550, 263), (555, 265.3), (560, 268.6), (565, 271.9), (570, 276), (574.2, 279.4)],
              lo=[(570, 279), (565, 279.4), (560, 279.8), (555, 280.5), (550, 281), (545, 281.5), (540, 281.7),
                  (535, 281.3), (530, 280.3), (525, 278.6), (520, 276.7), (515.8, 274.4)]),
    'r': dict(box=(626, 258), c=(665.8, 276.3), r=12.7,
              up=[(635.5, 283.8), (640.5, 280), (645.5, 276.7), (650.5, 274.2), (655.5, 272), (661.3, 270.4),
                  (667.2, 269.6), (673, 270.4), (678, 272), (682.2, 274.2), (686.3, 277), (690.5, 280.4),
                  (694.7, 283.3), (698.8, 285.4)],
              lo=[(690.5, 285.8), (686.3, 287.5), (681.3, 288.8), (676.3, 289.2), (669.7, 289.2), (663, 288.8),
                  (658, 287.9), (653, 286.7), (648, 285.4), (643, 284.6), (638, 284.2)]),
}


def poly_mask(pts, box, blur=0.55):
    m = Image.new('L', (BW * SS, BH * SS), 0)
    ImageDraw.Draw(m).polygon([((x - box[0]) * SS, (y - box[1]) * SS) for x, y in pts], fill=255)
    return m.resize((BW, BH), Image.BOX).filter(ImageFilter.GaussianBlur(blur))


def circ_mask(c, r, box, feather):
    m = Image.new('L', (BW * SS, BH * SS), 0)
    cx, cy, rr = (c[0] - box[0]) * SS, (c[1] - box[1]) * SS, r * SS
    ImageDraw.Draw(m).ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill=255)
    return m.resize((BW, BH), Image.BOX).filter(ImageFilter.GaussianBlur(feather))


def build(photo, name, e):
    x0, y0 = e['box']
    arr = np.asarray(photo.crop((x0, y0, x0 + BW, y0 + BH)).convert('RGB')).astype(float)
    outline = e['up'] + e['lo']
    P = poly_mask(outline, e['box'])
    hard = np.asarray(poly_mask(outline, e['box'], 0.0)).astype(float) / 255
    yy, xx = np.mgrid[0:BH, 0:BW]
    cx, cy = e['c'][0] - x0, e['c'][1] - y0
    d = np.hypot(xx + .5 - cx, yy + .5 - cy)
    lum = arr @ np.array([.299, .587, .114])

    # Sclera colour per row, from the bright pixels of the eye opening outside the iris
    inner = np.asarray(P.filter(ImageFilter.MinFilter(3))).astype(float) / 255 > 0.9
    samples = inner & (d > e['r'] + 1.5) & (lum > 110)
    rows = np.full((BH, 3), np.nan)
    for y in range(BH):
        if samples[y].sum() >= 3:
            rows[y] = np.median(arr[y][samples[y]], axis=0)
    good, idx = ~np.isnan(rows[:, 0]), np.arange(BH)
    base = np.array([np.interp(idx, idx[good], rows[good, c]) for c in range(3)]).T
    occupied = np.where(hard.any(1))[0]
    top, bottom = occupied.min(), occupied.max()
    t = np.clip((idx - top) / (0.5 * (bottom - top)), 0, 1)
    shade = (0.58 + 0.42 * t * t * (3 - 2 * t))[:, None]          # darker towards the upper lid
    fill = np.where(good[:, None], base, base * shade)
    fill = np.array([np.convolve(np.pad(fill[:, c], 2, mode='edge'), np.ones(5) / 5, mode='valid')
                     for c in range(3)]).T
    fill = np.repeat(fill[:, None, :], BW, axis=1)

    # Plate: photo with the iris area replaced by sclera, alpha = shape of the eye opening
    around_iris = np.asarray(circ_mask(e['c'], e['r'] + 2.4, e['box'], 1.0)).astype(float)[..., None] / 255
    plate = Image.fromarray(np.clip(arr * (1 - around_iris) + fill * around_iris, 0, 255).astype('uint8')).convert('RGBA')
    plate.putalpha(P)

    # Iris: photo inside the opening, plain iris colour where the lids hide it (so it can slide into view)
    iris_px = (d < e['r'] - 2) & (lum < 70) & (hard > 0.5)
    iris_col = np.median(arr[iris_px], axis=0) if iris_px.sum() > 20 else np.array([40, 25, 20])
    inside = hard[..., None]
    iris = Image.fromarray(np.clip(arr * inside + iris_col * 0.85 * (1 - inside), 0, 255).astype('uint8')).convert('RGBA')
    iris.putalpha(circ_mask(e['c'], e['r'] + 0.6, e['box'], 0.9))

    plate.save(OUT / f'eye-{name}-plate.png')
    iris.save(OUT / f'eye-{name}-iris.png')


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    photo = Image.open(PHOTO).convert('RGBA')
    for name, eye in EYES.items():
        build(photo, name, eye)
    print('Wrote eye layers to', OUT)
