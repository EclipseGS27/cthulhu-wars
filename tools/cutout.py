import sys, cv2, numpy as np
src, dst = sys.argv[1], sys.argv[2]
im = cv2.imread(src)                                  # BGR uint8
h, w = im.shape[:2]
bg = np.median(np.concatenate([im[:8].reshape(-1,3), im[-8:].reshape(-1,3), im[:, :8].reshape(-1,3), im[:, -8:].reshape(-1,3)]), axis=0)
diff = np.abs(im.astype(np.int16) - bg.astype(np.int16)).max(axis=2)
near = (diff < 26).astype(np.uint8)
n, lab = cv2.connectedComponents(near, connectivity=4)
border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
bgmask = np.isin(lab, list(border)).astype(np.uint8)
# enclosed gaps (between limbs, tentacles): flat background-coloured pockets not touching the border
tight = (diff < 12).astype(np.uint8)
n3, lab3, st3, _ = cv2.connectedComponentsWithStats(tight, connectivity=4)
for i in range(1, n3):
    if st3[i, cv2.CC_STAT_AREA] > 600: bgmask[lab3 == i] = 1
fg = 1 - bgmask
fg = cv2.morphologyEx(fg, cv2.MORPH_OPEN, np.ones((5,5), np.uint8))   # drop specks
# keep the largest blobs only (the figure), drop tiny islands
n2, lab2, stats, _ = cv2.connectedComponentsWithStats(fg, connectivity=8)
keep = np.zeros_like(fg)
if n2 > 1:
    big = stats[1:, cv2.CC_STAT_AREA].max()
    for i in range(1, n2):
        if stats[i, cv2.CC_STAT_AREA] > big * 0.02: keep[lab2 == i] = 1
fg = cv2.erode(keep, np.ones((3,3), np.uint8))
alpha = cv2.GaussianBlur((fg * 255).astype(np.uint8), (0, 0), 1.6)
ys, xs = np.where(alpha > 8)
y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
out = np.dstack([im, alpha])[y0:y1, x0:x1]
scale = 640 / out.shape[0]
out = cv2.resize(out, (max(1, int(out.shape[1] * scale)), 640), interpolation=cv2.INTER_AREA)
cv2.imwrite(dst, out, [cv2.IMWRITE_WEBP_QUALITY, 88] if dst.endswith('.webp') else [])
print(dst, out.shape)
