# Turns the painted Higgsfield HUD sources (art-source/hud) into game assets (client/public/hud/ui)
import cv2, numpy as np, os, sys
S = 'art-source/hud/'; O = 'client/public/hud/ui/'; os.makedirs(O, exist_ok=True)
def save(n, im, q=88):
    cv2.imwrite(O + n + '.webp', im, [cv2.IMWRITE_WEBP_QUALITY, q]); print(n, im.shape)
def fit(im, w): return cv2.resize(im, (w, round(im.shape[0] * w / im.shape[1])), interpolation=cv2.INTER_AREA)
def dark_alpha(im, inner, outer=0, thr=22):
    """near-black regions: touching the edge -> outer alpha, enclosed -> inner alpha"""
    near = (im.max(2) < thr).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(near, connectivity=4)
    a = np.full(near.shape, 255, np.uint8)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    for i in range(1, n):
        if st[i, cv2.CC_STAT_AREA] < 2000: continue
        a[lab == i] = outer if i in edge else inner
    a = cv2.GaussianBlur(a, (0, 0), 1.5)
    return np.dstack([im, a])
def white_cut(im):
    diff = 255 - im.min(2)
    near = (im.min(2) > 225).astype(np.uint8)
    n, lab = cv2.connectedComponents(near, connectivity=4)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    fg = 1 - np.isin(lab, list(edge)).astype(np.uint8)
    fg = cv2.erode(fg, np.ones((5, 5), np.uint8))
    a = cv2.GaussianBlur(fg * 255, (0, 0), 1.6).astype(np.uint8)
    ys, xs = np.where(a > 8)
    return np.dstack([im, a])[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
r = lambda n: cv2.imread(S + n + '.png')
# panel frame (9-slice): translucent dark centre
save('frame', fit(dark_alpha(r('00frame'), 228), 900))
# Doom track channel
t = r('01track'); save('track', fit(t[360:960], 1600))
save('btn', fit(r('02btn'), 600)); save('btn-red', fit(r('03btnred'), 600))
p = r('06plaque'); h = p.shape[0]; save('plaque', fit(p[int(h * .16):int(h * .86)], 700))
c = r('08cartouche')[54:1293, 51:3008]; save('cartouche', fit(dark_alpha(c, 215, 0), 1100))
save('leather', fit(r('07leather'), 1600), 80)
for n, w in [('04token', 160), ('05skull', 160), ('10divider', 900), ('11book', 120)]:
    save(n[2:], fit(white_cut(r(n)), w))
# ring: cut white outside, clear the black centre completely so a seal can sit inside
ring = white_cut(r('09ring')); hh, ww = ring.shape[:2]
inner = (ring[:, :, :3].max(2) < 26).astype(np.uint8)
n, lab, st, cen = cv2.connectedComponentsWithStats(inner, connectivity=4)
big = 1 + st[1:, cv2.CC_STAT_AREA].argmax(); ring[lab == big, 3] = 0
save('ring', fit(ring, 200))
# --- redesign set (docs/ui-review.md section 5)
def black_cut(im):
    near = (im.max(2) < 28).astype(np.uint8)
    n, lab = cv2.connectedComponents(near, connectivity=4)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    fg = 1 - np.isin(lab, list(edge)).astype(np.uint8)
    fg = cv2.erode(fg, np.ones((5, 5), np.uint8))
    a = cv2.GaussianBlur(fg * 255, (0, 0), 1.6).astype(np.uint8)
    ys, xs = np.where(a > 8)
    return np.dstack([im, a])[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
save('table', fit(r('20table'), 2048), 82)
save('altar', fit(white_cut(r('21altar')), 1400))
save('seal', fit(white_cut(r('22seal')), 512))
save('socket', fit(white_cut(r('23socket')), 200))
save('vellum', fit(black_cut(r('24vellum')), 900))
save('banner', fit(white_cut(r('25banner')), 700))
d = r('26die'); g = cv2.cvtColor(d, cv2.COLOR_BGR2GRAY); ys, xs = np.where(g > 60)
save('die', fit(d[ys.min():ys.max() + 1, xs.min():xs.max() + 1], 160))
