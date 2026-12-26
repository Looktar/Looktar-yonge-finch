# Wall scans -> dist/tex/{brick,stucco,precast,granite}_{col,nor}.jpg, 512 px seamless tiles for phones, *_1k.jpg for desktops.
#   _col  colour; slow brightness changes are flattened so that the repeat does not show
#   _nor  R, G = OpenGL normal x, y (z is rebuilt in the shader), B = roughness
# Sources, all CC0: Poly Haven red_brick_03, white_stucco; ambientCG Concrete047A (acid-etched concrete), Granite001A.
#   python3 -I tools/build_walls.py <dir with <layer>_{col,nor,rgh}.jpg> dist/tex
import sys, os
import numpy as np
from PIL import Image
src, out = sys.argv[1:3]; S = 1024
def load(n, mode='RGB'): return np.asarray(Image.open(os.path.join(src, n + '.jpg')).convert(mode).resize((S, S), Image.LANCZOS)).astype('f4') / 255
def blur(a, r):  # wraps around, so the tile stays seamless
    f = np.fft.fftfreq(S) * S; g = np.exp(-2 * (np.pi * r / S) ** 2 * (f[:, None] ** 2 + f[None, :] ** 2)); return np.fft.ifft2(np.fft.fft2(a) * g).real.astype('f4')
# flat: how much of the slow colour change to remove; sat: colour kept; con: contrast; bump: normal strength; rough: (mean, spread)
CFG = {
    'brick':   dict(flat=.7, sat=1.0, con=1.0, bump=1.0, rough=(.80, .9)),
    'stucco':  dict(flat=1., sat=.3, con=1.6, bump=1.5, rough=(.88, 2.)),
    'precast': dict(flat=.9, sat=.25, con=.75, bump=.8, rough=(.76, 1.)),
    'granite': dict(flat=.8, sat=.8, con=.8, bump=1.0, rough=(.36, 1.2)),
}
for n, c in CFG.items():
    a = load(n + '_col'); m = a.mean((0, 1))
    for i in range(3): a[..., i] += c['flat'] * (m[i] - blur(a[..., i], 90))
    g = a.mean(2, keepdims=True); a = g + (a - g) * c['sat']; m = a.mean((0, 1)); a = np.clip(m + (a - m) * c['con'], 0, 1)
    k = load(n + '_nor')[..., :2] * 2 - 1; k -= k.mean((0, 1)); r = load(n + '_rgh', 'L'); r = c['rough'][0] + (r - r.mean()) * c['rough'][1]
    p = np.clip(np.dstack([k * c['bump'] * .5 + .5, r]), 0, 1)
    for size, tail in ((1024, '_1k'), (512, '')):
        for x, t, q, sub in ((a, 'col', 82, 2), (p, 'nor', 84, 0)):
            f = os.path.join(out, f'{n}_{t}{tail}.jpg'); im = Image.fromarray((x * 255 + .5).astype('u1')); im = im if size == S else im.resize((size, size), Image.BOX)
            im.save(f, quality=q, subsampling=sub, optimize=True); print(f, os.path.getsize(f), 'mean', x.mean((0, 1)).round(3), 'sd', x.std((0, 1)).round(3))
