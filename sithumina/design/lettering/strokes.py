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
SLANT, THICK, THIN, WORD_GAP = .13, 43, 16, -45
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
raw, shift = [], 0
for o in ORDER:
    if o is None: shift += WORD_GAP; continue
    q = E[int(o.rstrip("r"))][2]; q = q[::-1] if o.endswith("r") else q
    q, length = resample(q); ends = q[[0, -1]].copy(); q = smooth(q, 2.2); q[[0, -1]] = ends
    q = q + [shift, 0]; q[:, 0] -= SLANT * (q[:, 1] - 370)
    raw.append((q, length))
x0, y0 = np.min([q.min(0) for q, _ in raw], 0) - 24; x1, y1 = np.max([q.max(0) for q, _ in raw], 0) + 24
out = []
for q, length in raw:
    q = q - [x0, y0]; t = np.gradient(smooth(q, 2), axis=0); t /= np.hypot(*t.T)[:, None] + 1e-9
    nrm = np.c_[-t[:, 1], t[:, 0]]
    # a flat brush held at 40 degrees: heavy across it, thin along it; it lands quickly and lifts slowly
    w = THIN + (THICK - THIN) * np.abs(t @ [math.sin(math.radians(-40)), math.cos(math.radians(-40))]) ** 1.1
    s = np.linspace(0, length, len(q))
    w = smooth(w, 3) * np.minimum(1, .55 + s / 45) * np.minimum(1, .22 + (length - s) / 95)
    rough = lambda: smooth(rng.normal(0, 1, len(q)), 1.2) * 1.3
    a, b = q + nrm * (w / 2 + rough())[:, None], q - nrm * (w / 2 + rough())[:, None]
    cap = q[0] - t[0] * w[0] * .45; tip = q[-1] + t[-1] * w[-1] * 1.2
    ring = np.vstack([cap[None], a, tip[None], b[::-1], cap[None]])
    line = np.vstack([q[0] - t[0] * 22, q[::3], q[-1] + t[-1] * 22])
    out.append(dict(shape=curve(ring[np.r_[0, 1:len(ring) - 1:2, -1]]) + "Z", line=curve(line), length=round(float(np.hypot(*np.diff(line, axis=0).T).sum()))))
data = dict(width=round(float(x1 - x0)), height=round(float(y1 - y0)), strokes=out)
json.dump(data, open("src/components/footer/lettering.json", "w"), separators=(",", ":"))
print(data["width"], data["height"], len(out), "strokes, length", sum(o["length"] for o in out))
