"""
Makes the "Frozen and chilled food" picture on the About page (public/loading-chilled-v4.webp).

    python design/loading/chilled.py

Takes chilled-photo.jpg, puts the real Sithumina banner (design/sticker.png) over the wrong
one on the side of the box, and cuts the white background away. The shadow on the ground is
kept as see-through black, so the lorry stands on whatever colour is behind it.

Needs: Python 3 with Pillow, numpy and scipy.
"""
import os

import numpy as np
from PIL import Image

from cutout import K, cut_out, polygon, put_banner

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
CROP = (200, 36, 1160, 756)  # 4:3, like the frame on the page

# Where the banner goes, in photo pixels: TL, TR, BR, BL. It follows the lines of the box and
# reaches past every edge of the wrong sticker (809,238 994,268 994,380 809,374).
BANNER = [(806.5, 231.0), (996.5, 263.0), (996.5, 386.5), (806.5, 380.5)]

# Everything below this line is ground, and what is dark there is shadow
GROUND = [
    (0, 530), (269.5, 530), (269.5, 655), (320, 662), (346, 660), (348, 664), (404, 671.5), (430, 668),
    (432, 676), (502, 683), (534, 676), (537, 681), (596, 690), (669, 674), (670.5, 612),
    (676, 578), (724, 584), (724, 600), (744, 606), (752, 622), (770, 629), (806, 634), (828, 627),
    (844, 610), (853, 576), (857, 562), (880, 560), (940, 552), (965, 556), (1002, 563), (1010, 577),
    (1027, 585), (1045, 578), (1058, 555), (1064, 528), (1344, 528), (1344, 756), (0, 756),
]

# Small gaps between things where the white floor or wall shows through: left, top, right, bottom
PEEPS = [(340, 527, 478, 546), (452, 498, 478, 546), (264, 530, 273, 662), (660, 568, 684, 613), (936, 540, 968, 562)]


def main():
    photo = Image.open(os.path.join(HERE, "chilled-photo.jpg")).convert("RGB")
    photo = put_banner(photo.resize((photo.width * K, photo.height * K), Image.LANCZOS), BANNER)
    rgb = np.asarray(photo).astype(float)
    light = rgb.min(axis=2)
    ground = polygon(photo.size, GROUND)
    pale = np.clip((light - 120) / 90, 0, 1) * (np.ptp(rgb, axis=2) < 26)
    for x0, y0, x1, y1 in PEEPS:
        spot = np.s_[int(y0 * K):int(y1 * K), int(x0 * K):int(x1 * K)]
        ground[spot] = np.maximum(ground[spot], pale[spot])
    gap = np.zeros(light.shape, bool)
    gap[150 * K:500 * K, 385 * K:393 * K] = True
    picture = cut_out(photo, ground, gap).crop([v * K for v in CROP])
    picture.save(os.path.join(ROOT, "public", "loading-chilled-v4.webp"), "WEBP", quality=90, method=6)
    print(picture.size)


if __name__ == "__main__":
    main()
