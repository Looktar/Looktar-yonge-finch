# Weathering masks -> dist/tex/wear.webp, one 1024 px tile whose channels are sampled at their own real-world size:
#   R  old asphalt seen from above (30 m): cracks, sealed seams, patches; mean 0.5, multiplied over the road
#   G  worn-paint / blotch mask (2 to 6 m): 1 where the paint or render has gone; lane markings and wall stains
#   B  rain streaks running down a wall (8 m): 0 clean .. 1 dirty
# Sources are CC0 scans from Poly Haven (aerial_asphalt_01, painted_concrete); the streaks are drawn here.
#   python3 -I tools/build_wear.py <dir with the *_diff jpgs named after the asset> dist/tex
import sys, os
import numpy as np
from PIL import Image
src, out = sys.argv[1:3]; S = 1024
def load(n): return np.asarray(Image.open(os.path.join(src, n + '.jpg')).convert('RGB').resize((S, S), Image.LANCZOS)).astype('f4') / 255
def blur(a, r):  # wraps around, so the tile stays seamless
    f = np.fft.fftfreq(S) * S; g = np.exp(-2 * (np.pi * r / S) ** 2 * (f[:, None] ** 2 + f[None, :] ** 2)); return np.fft.ifft2(np.fft.fft2(a) * g).real
a = load('aerial_asphalt_01') @ np.array([.3, .59, .11], 'f4'); a = blur(a / blur(a, 220), .7); r = np.clip(.5 + (a - 1) * 1.15, 0, 1)
p = load('painted_concrete'); green = p[..., 1] - np.maximum(p[..., 0], p[..., 2]); g = 1 - np.clip((green - .02) / .12, 0, 1); g = g - .8 * (blur(g, 90) - g.mean()); g = np.clip(.75 * g + .25 * blur(g, 6), 0, 1)
rng = np.random.default_rng(11); b = np.zeros((S, S), 'f4'); y = np.arange(S)
for i in range(620):  # each run: a random start, widest near the top, wandering slightly, fading out downwards
    x0, y0, ln, w, amp = rng.uniform(0, S), rng.integers(0, S), rng.uniform(60, 620) * rng.uniform(.4, 1), rng.uniform(.8, 7) ** 1.15, rng.uniform(.15, .75)
    t = np.arange(int(ln)); wander = np.cumsum(rng.normal(0, .05, len(t))); fade = (1 - t / ln) ** 1.3 * np.minimum(1, t / min(60, ln * .3)); xs = np.arange(-24, 25)
    for k, tt in enumerate(t):
        ix = (int(x0) + xs) % S; c = np.exp(-((xs - wander[k] - x0 % 1) / (w * (.55 + .45 * fade[k]))) ** 2) * amp * fade[k]; b[(y0 + tt) % S, ix] = 1 - (1 - b[(y0 + tt) % S, ix]) * (1 - c)
grain = rng.normal(0, 1, (S, S)).astype('f4'); b = np.clip(b * (1 + .25 * blur(grain, 1.2) / .24), 0, 1)
for n, c in zip('RGB', (r, g, b)): print(n, 'mean %.3f sd %.3f' % (c.mean(), c.std()))
im = Image.fromarray((np.stack([r, g, b], -1) * 255 + .5).astype('u1')); f = os.path.join(out, 'wear.webp'); im.save(f, quality=82, method=6); print(os.path.getsize(f))
