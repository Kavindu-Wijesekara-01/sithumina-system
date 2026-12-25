"""
Turns the words into brush strokes: finds the middle line of every letter, joins it into the long
strokes a hand would make, and gives each a brush's thick and thin. Writes src/components/footer/lettering.json.
"""
import json, math
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from skimage.morphology import skeletonize
im = np.asarray(Image.open("design/lettering/words.png").convert("L")) < 128
sk = skeletonize(nd.gaussian_filter(im.astype(float), 3) > .5)
S = nd.generate_binary_structure(2, 2)
pts = set(zip(*np.nonzero(sk)))
nb = lambda p: [(p[0] + a, p[1] + b) for a in (-1, 0, 1) for b in (-1, 0, 1) if (a or b) and (p[0] + a, p[1] + b) in pts]
deg = {p: len(nb(p)) for p in pts}
# junction pixels, merged into nodes
J = np.zeros_like(sk)
for p in pts:
    if deg[p] > 2: J[p] = 1
lab, n = nd.label(J, S)
cen = nd.center_of_mass(J, lab, range(1, n + 1)) if n else []
edges, seen = [], set()
def walk(start, first, node):
    path = [start, first] if start else [first]; seen.add(first); cur = first
    while True:
        nx = [q for q in nb(cur) if q not in seen and not lab[q]]
        end = [lab[q] for q in nb(cur) if lab[q] and not (len(path) < 5 and lab[q] == node)]
        if end: return path, end[0]
        if not nx: return path, 0
        cur = nx[0]; seen.add(cur); path.append(cur)
for p in sorted(pts, key=lambda p: p[1]):
    if lab[p]:
        for q in nb(p):
            if not lab[q] and q not in seen:
                path, e = walk(None, q, lab[p]); edges.append([lab[p], e, path])
for p in sorted(pts, key=lambda p: p[1]):
    if deg[p] == 1 and p not in seen and not lab[p]:
        path, e = walk(None, p, 0); edges.append([0, e, path])
for p in sorted(pts, key=lambda p: (p[1])):
    if p not in seen and not lab[p]:
        path, e = walk(None, p, 0); path.append(path[0]); edges.append([0, 0, path])
E = []
for a, e, path in edges:
    q = [cen[a - 1]] * bool(a) + path + [cen[e - 1]] * bool(e)
    if (a == 0 or e == 0) and len(path) < 16 and (a or e): continue          # spurs
    E.append([a, e, np.array(q, float)[:, ::-1]])
# join edges that run straight on through a junction
def heading(q, end):
    k = min(16, len(q) - 1); v = q[k] - q[0] if end == 0 else q[-1 - k] - q[-1]
    return v / (np.hypot(*v) + 1e-9)
while True:
    best = None
    for i in range(len(E)):
        for j in range(i, len(E)):
            for x in (0, 1):
                for y in (0, 1):
                    if (i == j) or not E[i][x] or E[i][x] != E[j][y]: continue
                    c = float(heading(E[i][2], x) @ heading(E[j][2], y))
                    if c < -.35 and (best is None or c < best[0]): best = (c, i, j, x, y)
    if not best: break
    _, i, j, x, y = best
    A, B = E[i], E[j]
    qa = A[2] if x == 1 else A[2][::-1]; qb = B[2] if y == 0 else B[2][::-1]
    new = [A[1 - x], B[1 - y], np.vstack([qa, qb[1:]])]
    E = [e for k, e in enumerate(E) if k not in (i, j)] + [new]
# The order and direction of a hand writing the words ("r": drawn from the other end); None lifts to the next word
ORDER = ["11r", "0", "13", "9", "15", "18r", None, "5", "10", "8", "2r", "1r", "14r", "19", None, "12", "3", "16", "6", "17r", "4", "7"]
# Poster lettering: a broad flat brush, tall leaning letters that climb a little, dry streaks and a sweep underneath
STYLE = dict(slant=.26, thick=62, thin=18, angle=50, tall=1.35, climb=.035, word_gap=-20, open=.62)
for a in __import__("sys").argv[2:]: k, v = a.split("="); STYLE[k] = float(v)
SLANT, THICK, THIN, WORD_GAP = STYLE["slant"], STYLE["thick"], STYLE["thin"], STYLE["word_gap"]
rng = np.random.default_rng(4)
def resample(q, step=7):
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]
    t = np.linspace(0, d[-1], max(4, int(d[-1] / step)))
    return np.c_[np.interp(t, d, q[:, 0]), np.interp(t, d, q[:, 1])], d[-1]
def smooth(v, s): return nd.gaussian_filter1d(v, s, axis=0, mode="nearest")
def curve(q):
    """Quadratic curves through the midpoints."""
    f = lambda p: f"{p[0]:.0f} {p[1]:.0f}"
    return "M" + f(q[0]) + "".join(f"Q{f(q[k])} {f((q[k] + q[k + 1]) / 2)}" for k in range(1, len(q) - 1)) + "L" + f(q[-1])
OUT = __import__("sys").argv[1] if len(__import__("sys").argv) > 1 else "src/components/footer/lettering.json"
raw, shift = [], 0
for o in ORDER:
    if o is None: shift += WORD_GAP; continue
    q = E[int(o.rstrip("r"))][2]; q = q[::-1] if o.endswith("r") else q
    if o in ("18r", "19"):                                    # open up the small loop on top of the vowel sign
        top = q[:, 1] < 160; base = q[np.argmin(np.abs(q[:, 1] - 160))]
        q[top] = base + (q[top] - base) * 1.75
    q, length = resample(q); ends = q[[0, -1]].copy(); q = smooth(q, 2.2); q[[0, -1]] = ends
    q = q + [shift, 0]; q[:, 1] = 370 + (q[:, 1] - 370) * STYLE["tall"]
    q[:, 0] -= SLANT * (q[:, 1] - 370); q[:, 1] -= STYLE["climb"] * q[:, 0]
    raw.append((q, float(np.hypot(*np.diff(q, axis=0).T).sum())))
# the sweep: out from under the last letter, back beneath the words
right = max(q[:, 0].max() for q, _ in raw); left = min(q[:, 0].min() for q, _ in raw)
u = np.linspace(0, 1, 260); sx = left + 330 + u * (right - left - 420)
sweep = np.c_[sx, 478 - STYLE["climb"] * sx - 34 * np.sin(u * math.pi) + 10 * np.sin(u * math.pi * 2)]
raw.append((sweep, float(np.hypot(*np.diff(sweep, axis=0).T).sum())))
x0, y0 = np.min([q.min(0) for q, _ in raw], 0) - 40; x1, y1 = np.max([q.max(0) for q, _ in raw], 0) + 40
out = []
for n, (q, length) in enumerate(raw):
    under = n == len(raw) - 1
    q = q - [x0, y0]; t = np.gradient(smooth(q, 2), axis=0); t /= np.hypot(*t.T)[:, None] + 1e-9
    nrm = np.c_[-t[:, 1], t[:, 0]]
    # a flat brush held at 40 degrees: heavy across it, thin along it; it lands quickly and lifts slowly
    w = THIN + (THICK - THIN) * np.abs(t @ [math.sin(math.radians(-STYLE["angle"])), math.cos(math.radians(-STYLE["angle"]))]) ** 1.1
    s = np.linspace(0, length, len(q))
    if not under:                                              # never so broad that a curl fills up
        arc = np.abs(s[:, None] - s[None]); near = np.hypot(*(q[:, None] - q[None]).transpose(2, 0, 1))
        near[arc < 2.2 * near + 30] = 999
        room = near.min(1)
        for m, (other, _) in enumerate(raw[:-1]):
            if m == n: continue
            d = np.hypot(*(q[:, None] - (other - [x0, y0])[None]).transpose(2, 0, 1)).min(1)
            room = np.minimum(room, np.where(d < 34, 999, d))     # touching strokes are joins, not curls
        w = np.minimum(w, np.maximum(STYLE["open"] * nd.minimum_filter1d(room, 5), 20))
    w = smooth(w, 3) * np.minimum(1, .55 + s / 45) * np.minimum(1, .22 + (length - s) / 95)
    if under: w = 60 * (1 - .82 * (s / length)) * np.minimum(1, .5 + s / 60) + 3
    rough = lambda: smooth(rng.normal(0, 1, len(q)), 1.2) * 1.7
    a, b = q + nrm * (w / 2 + rough())[:, None], q - nrm * (w / 2 + rough())[:, None]
    cap = q[0] - t[0] * w[0] * .45; tip = q[-1] + t[-1] * w[-1] * 1.2
    ring = np.vstack([cap[None], a, tip[None], b[::-1], cap[None]])
    line = np.vstack([q[0] - t[0] * 22, q[::3], q[-1] + t[-1] * 22])
    shape = curve(ring[np.r_[0, 1:len(ring) - 1:2, -1]]) + "Z"
    # where the paint runs dry the bristles leave slits, wound the other way so that they stay open
    if length > 420:
        for off, lo, hi in ([(.16, .45, .93), (-.14, .62, .97), (.02, .2, .5)] if under else [(rng.uniform(.08, .2), .74, .93)]):
            k = np.arange(int(lo * len(q)), int(hi * len(q)), 2)
            if len(k) < 5: continue
            e = np.sin(np.linspace(0, math.pi, len(k))) * (2 + rng.uniform(0, 1.2)); m = q[k] + nrm[k] * (w[k] * off)[:, None]
            shape += curve(np.vstack([m - nrm[k] * e[:, None], (m + nrm[k] * e[:, None])[::-1]])) + "Z"
    out.append(dict(shape=shape, line=curve(line), length=round(float(np.hypot(*np.diff(line, axis=0).T).sum()))))
data = dict(width=round(float(x1 - x0)), height=round(float(y1 - y0)), strokes=out)
json.dump(data, open(OUT, "w"), separators=(",", ":"))
print(data["width"], data["height"], len(out), "strokes, length", sum(o["length"] for o in out))
