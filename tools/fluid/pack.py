"""Packs the solver's raw tiles into 8 x 8 atlases for the game: python tools/fluid/pack.py RAWDIR"""
import sys, numpy as np, os
from PIL import Image
CROP = {'blast': (32, 26), 'dust': (32, 60)}                             # these two leave a wide margin
for k in ('blast', 'dust', 'jet', 'ink', 'splash'):
    a = np.fromfile(f'{sys.argv[1]}/{k}.raw', np.uint8).reshape(64, 256, 256, 4); out = Image.new('RGBA', (1536, 1536))
    for i in range(64):
        t = Image.fromarray(a[i]); t = t.crop((*CROP[k], CROP[k][0] + 192, CROP[k][1] + 192)) if k in CROP else Image.merge('RGBA', [c.resize((192, 192), Image.LANCZOS) for c in t.split()])
        out.paste(t, (i % 8 * 192, i // 8 * 192))
    os.makedirs('client/public/fx', exist_ok=True); out.save(f'client/public/fx/{k}.webp', quality=82, alpha_quality=88, exact=True, method=5); print(k, os.path.getsize(f'client/public/fx/{k}.webp') // 1024, 'KB')
