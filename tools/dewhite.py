# Removes leftover white from painted cut-outs: pockets the outer mask missed (holes between tentacles, torn cloth)
# and the pale fringe around them. Also clears the faint box line at the edge of the square icons.
#   python tools/dewhite.py            (run from the repo root, rewrites client/public in place; run it once on fresh cut-outs)
import glob
import cv2
import numpy as np
D = 'client/public/hud/'

def dewhite(im, lo=105, hi=225, reach=9):
    rgb, a = im[..., :3].astype(np.float32), im[..., 3].astype(np.float32) / 255
    mn, mx = rgb.min(2), rgb.max(2)
    core = ((mn > 200) & (mx - mn < 30)).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(core, connectivity=8)
    for i in range(1, n):
        if st[i, cv2.CC_STAT_AREA] < 5: core[lab == i] = 0            # painted sparkles stay
    near = cv2.dilate(core, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (reach, reach)))
    grey = np.clip(1 - (mx - mn - 25) / 45, 0, 1)                      # warm bronze is not fringe
    w = np.clip((mn - lo) / (hi - lo), 0, 1) * near * grey             # how much of the pixel is white backing
    keep = np.maximum(1 - w, 1e-3)[..., None]
    out = np.where(w[..., None] > 0, np.clip((rgb - 255 * w[..., None]) / keep, 0, 255), rgb)
    # outer rim: semi-transparent pixels carry white too
    rim = (a > 0) & (a < 0.98) & (mn > 90)
    out[rim] *= 0.45
    return np.dstack([out, a * (1 - w) * 255]).round().astype(np.uint8)

PALE = {'FlyingPolyp', 'YS-Acolyte', 'Fungi', 'Ghoul', 'Undead', 'KingInYellow', 'BG-Acolyte', 'Byakhee', 'Nyarlathotep', 'Nightgaunt'}  # light paint of their own: clean by hand

KEEP = {'Shoggoth': (80, 45, 345, 640), 'ShubNiggurath': (140, 265, 195, 320), 'HuntingHorror': (120, 60, 345, 420)}  # x0 y0 x1 y1: painted highlights, not backdrop

def pockets(im, bg):
    """Standees: flat patches of the painting's own backdrop left between limbs, wings and tentacles."""
    rgb = im[..., :3].astype(np.float32); d = np.abs(rgb - bg).max(2)
    g = cv2.cvtColor(im[..., :3], cv2.COLOR_BGR2GRAY).astype(np.float32)
    flat = ((d < 42) & (rgb.max(2) - rgb.min(2) < 14) & (im[..., 3] > 60)).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(flat, connectivity=8)
    m = np.isin(lab, [i for i in range(1, n) if st[i, cv2.CC_STAT_AREA] >= 5]).astype(np.uint8)
    near = cv2.dilate(m, np.ones((7, 7), np.uint8))
    w = np.clip((g - g[m > 0].mean() * .42) / (g[m > 0].mean() * .5), 0, 1) * near if m.any() else np.zeros_like(g)
    w = np.maximum(w, m); out = im.copy()
    out[..., :3] = np.where((near > 0)[..., None], np.clip((rgb - bg * w[..., None]) / np.maximum(1 - w, .15)[..., None], 0, 255), rgb).astype(np.uint8)
    out[..., 3] = (im[..., 3] * (1 - w)).astype(np.uint8)
    return out, int(m.sum())

if __name__ == '__main__':
    import os
    for p in sorted(glob.glob('client/public/units/*.webp')):
        n = os.path.basename(p)[:-5]; s = cv2.imread(f'art-source/{n}.png')
        if n in PALE: continue
        bg = np.median(np.concatenate([s[:8].reshape(-1, 3), s[-8:].reshape(-1, 3), s[:, :8].reshape(-1, 3)]), axis=0)
        src = cv2.imread(p, cv2.IMREAD_UNCHANGED); im, k = pockets(src, bg.astype(np.float32)); print(n, k)
        if n in KEEP: x0, y0, x1, y1 = KEEP[n]; im[y0:y1, x0:x1] = src[y0:y1, x0:x1]
        if k: cv2.imwrite(p, im, [cv2.IMWRITE_WEBP_QUALITY, 90])
    for n in ['altar', 'banner', 'divider', 'socket']:
        p = f'{D}ui/{n}.webp'
        cv2.imwrite(p, dewhite(cv2.imread(p, cv2.IMREAD_UNCHANGED)), [cv2.IMWRITE_WEBP_QUALITY, 90])
    for p in sorted(glob.glob(D + '*.png')):
        im = cv2.imread(p, cv2.IMREAD_UNCHANGED)
        if im is None or im.shape[2] < 4 or p.endswith('CC.png'): continue
        a = im[..., 3].astype(np.float32)
        a = np.clip((a - 24) / (255 - 24), 0, 1) * 255                 # drop the ghost haze
        f = 5; a[:f] = a[-f:] = 0; a[:, :f] = a[:, -f:] = 0            # and the crop box
        im[..., 3] = a.round().astype(np.uint8); cv2.imwrite(p, im)
