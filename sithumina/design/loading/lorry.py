"""
Takes the near side of each fleet lorry (cab, chassis, wheels) out of its picture and works out
how that flat side maps to metres, so render.mjs can stand it beside a body drawn from behind.
"""
import json
import numpy as np
from PIL import Image, ImageDraw
# corners: the body's side in the picture, front-top, rear-top, rear-bottom, front-bottom; size: length, height (m)
LORRIES = {
    1: dict(src="leyland-large", corners=[(518, 5), (893, 103), (893, 357), (518, 368)], size=(5.4, 2.4), wheels=[(420, 547), (775, 497)],
            keep=[[(322, 106), (322, 400), (328, 455), (365, 480), (365, 520), (400, 548), (440, 546), (470, 510), (493, 507), (500, 450), (742, 440), (750, 497), (790, 497), (806, 466), (815, 445), (815, 359), (518, 368), (500, 368), (468, 335), (455, 330), (437, 160), (430, 119), (375, 113)]]),
    2: dict(src="maximo-box", corners=[(478, 12), (885, 55), (880, 358), (478, 386)], size=(2.5, 1.55), wheels=[(370, 549), (735, 507)],
            keep=[[(345, 133), (430, 138), (447, 190), (455, 388), (478, 386), (795, 364), (798, 450), (775, 450), (770, 490), (735, 508), (700, 495), (690, 455), (600, 442), (450, 457), (420, 460), (415, 505), (385, 548), (340, 545), (305, 510), (300, 480), (255, 480), (235, 440), (228, 325), (262, 290), (305, 160)]]),
    3: dict(src="freezer-box", corners=[(475, 12), (888, 72), (885, 355), (475, 374)], size=(4.4, 2.05), wheels=[(358, 526), (737, 487)],
            keep=[[(280, 152), (395, 155), (412, 200), (420, 376), (475, 374), (790, 360), (788, 450), (770, 470), (735, 488), (705, 480), (695, 448), (440, 461), (428, 468), (405, 490), (375, 526), (340, 526), (305, 500), (290, 470), (264, 440), (268, 300)]]),
    4: dict(src="heavy-20ft-box-v2", corners=[(515, 10), (893, 103), (893, 397), (515, 408)], size=(6.0, 2.45), wheels=[(435, 601), (780, 538)],
            keep=[[(342, 126), (400, 129), (455, 135), (470, 170), (478, 384), (515, 408), (815, 399), (815, 505), (805, 520), (790, 538), (760, 535), (738, 500), (530, 497), (500, 545), (480, 560), (455, 601), (420, 601), (385, 585), (362, 540), (350, 520), (342, 455)]]),
}
TYRES = {1: [(433, 466, 46, 81), (775, 435, 38, 62)], 2: [(370, 487, 50, 62), (735, 450, 44, 57)],
         3: [(361, 465, 49, 61), (740, 430, 40, 57)], 4: [(440, 520, 50, 81), (780, 478, 40, 60)]}
def homography(frm, to):
    A, y = [], []
    for (u, v), (x, z) in zip(frm, to):
        A += [[u, v, 1, 0, 0, 0, -x * u, -x * v], [0, 0, 0, u, v, 1, -z * u, -z * v]]; y += [x, z]
    return np.append(np.linalg.solve(A, y), 1).reshape(3, 3)
out = {}
for k, l in LORRIES.items():
    im = Image.open(f"public/vehicles/{l['src']}.webp").convert("RGBA")
    n, h = l["size"]
    H = homography([(n, h), (0, h), (0, 0), (n, 0)], l["corners"])       # (metres from the rear, above the floor) -> picture
    inv = np.linalg.inv(H)
    w = [(lambda q: (q[:2] / q[2]).round(2).tolist())(inv @ [*p, 1]) for p in l["wheels"]]
    m = Image.new("L", (im.width * 4, im.height * 4))
    for poly in l["keep"]: ImageDraw.Draw(m).polygon([(x * 4, y * 4) for x, y in poly], fill=255)
    a = np.asarray(im).copy()
    a[..., 3] = (a[..., 3] * (np.asarray(m.resize(im.size, Image.LANCZOS)) / 255.0)).astype("uint8")
    lum, sat = a[..., :3].mean(-1), a[..., :3].max(-1).astype(int) - a[..., :3].min(-1)
    low = np.arange(im.height)[:, None] > min(p[1] for p in l["corners"][2:]) + 62
    a[low & (lum > 185) & (sat < 14) & (np.arange(im.width)[None] > 420) & (np.arange(im.width)[None] < 690), 3] = 0   # floor seen between the wheels
    if k == 1: a[(np.arange(im.height)[:, None] < 372) & (np.arange(im.width)[None] > 425) & (sat > 60) & (a[..., 0] > a[..., 2] + 60) & (a[..., 1] < 90), 3] = 0   # container paint
    yy, xx = np.mgrid[0:im.height, 0:im.width]
    for cx, cy, rx, ry in TYRES[k]:                                       # nothing but tyre below the axles
        a[(yy > cy) & (abs(xx - cx) < 95) & (((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2 > 1) & (yy > cy + ry * .25), 3] = 0
    Image.fromarray(a).save(f"design/loading/side-{k}.png")
    out[k] = dict(H=(H / H[2, 2]).T.flatten().round(6).tolist(), size=[im.width, im.height], wheels=w)
    print(k, l["src"], "wheels (from rear, above floor):", w)
json.dump(out, open("design/loading/sides.json", "w"))
