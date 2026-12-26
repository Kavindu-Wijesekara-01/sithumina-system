"""
Makes the "Large loads" picture on the About page (public/loading-large-v4.webp).

    python design/loading/large.py

Takes large-photo.jpg, puts the real Sithumina banner (design/sticker.png) over the one in the
photo, whose small print is garbled, and cuts the white background away, keeping the shadow.

Needs: Python 3 with Pillow, numpy and scipy.
"""
import os

import numpy as np
from PIL import Image

from cutout import K, cut_out, floor_weight, put_banner, save_framed

HERE = os.path.dirname(os.path.abspath(__file__))
CROP = (95, -50, 1275, 835)  # 4:3, like the frame on the page; it reaches past the photo
# Where the banner goes, in photo pixels: TL, TR, BR, BL; just past the edges of the one there
BANNER = [(292.3, 256.0), (660.2, 183.0), (660.2, 435.4), (292.3, 443.6)]

# The floor and the wall behind the wheels: everything below the container's bottom edge
FLOOR = [
    (0, 497), (262, 497), (262, 504), (660, 514), (775, 521), (812, 522), (1040, 515), (1062, 514),
    (1062, 505), (1344, 505), (1344, 756), (0, 756),
]


def oval(x, y, rx, ry):
    return [(x + rx * np.cos(a), y + ry * np.sin(a)) for a in np.linspace(0, 2 * np.pi, 40)]


# Pale things below that edge that are not floor
KEEP = [
    [(170, 440), (262, 440), (262, 503), (215, 503), (208, 520), (200, 553), (186, 555), (170, 550)],  # cab
    oval(232, 569, 20, 37),  # wheel rims
    oval(541, 597, 29, 47),
    [(831, 527), (846, 527), (846, 554), (831, 554)],  # lamps
    [(987, 521), (1002, 521), (1002, 546), (987, 546)],
    [(865, 554), (965, 549), (1065, 555), (1066, 672), (970, 682), (865, 674)],  # crate
    [(1151, 601), (1169, 601), (1169, 625), (1151, 625)],  # label
]


def build():
    """The cut-out at K times the photo's size."""
    photo = Image.open(os.path.join(HERE, "large-photo.jpg")).convert("RGB")
    photo = put_banner(photo.resize((photo.width * K, photo.height * K), Image.LANCZOS), BANNER)
    rgb = np.asarray(photo).astype(float)
    light = rgb.min(axis=2)
    ground = floor_weight(rgb, FLOOR, KEEP)

    gap = np.zeros(light.shape, bool)
    gap[145 * K:497 * K, 1057 * K:1063 * K] = True  # beside the open door
    gap[348 * K:430 * K, 168 * K:186 * K] = True  # inside the mirror's arm
    gap &= np.ptp(rgb, axis=2) < 20

    # The container is greyer than the background, the cab nearly as white
    white_from = np.full(light.shape, 246.0)
    white_from[:, 265 * K:] = 238

    return cut_out(photo, ground, gap, white_from)


if __name__ == "__main__":
    save_framed(build(), CROP, "loading-large-v4.webp")
