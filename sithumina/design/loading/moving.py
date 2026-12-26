"""
Makes the "House and office moving" picture on the About page (public/loading-moving-v5.webp).

    python design/loading/moving.py

Takes moving-photo.jpg, puts the real Sithumina banner (design/sticker.png) over the one in the
photo, whose small print is garbled, and cuts the white background away. The shadow on the ground is kept as
see-through black, so the lorry stands on whatever colour is behind it.

Needs: Python 3 with Pillow, numpy and scipy.
"""
import os

import numpy as np
from PIL import Image

from cutout import K, cut_out, floor_weight, put_banner, save_framed

HERE = os.path.dirname(os.path.abspath(__file__))
CROP = (100, -41, 1264, 832)  # 4:3, like the frame on the page; it reaches past the photo
# Where the banner goes, in photo pixels: TL, TR, BR, BL; just past the edges of the one there
BANNER = [(762.3, 199.0), (1101.7, 247.3), (1101.7, 431.8), (762.3, 433.8)]
FLOOR = 498  # below this line, what is pale and has no colour is floor or shadow

# Pale things below that line that are not floor, in photo pixels
KEEP = [
    [(1126, 440), (1213, 440), (1214, 500), (1211, 523), (1194, 523), (1192, 536), (1186, 546), (1176, 530), (1160, 490), (1126, 488)],  # cab
    [(154, 612), (160, 605), (190, 602), (240, 604), (249, 612), (240, 618), (190, 619), (156, 618)],  # front seat
    [(192, 598), (205, 593), (245, 592), (252, 596), (252, 602), (192, 603)],  # back seat
    [(240, 530), (290, 532), (325, 528), (336, 540), (335, 548), (329, 558), (290, 562), (240, 560), (229, 551), (229, 540)],  # wrapped bundle
    [(368, 628), (385, 622), (410, 616), (422, 615), (428, 620), (455, 624), (458, 630), (458, 684), (452, 688), (405, 694), (370, 687), (367, 680)],  # parcel
    [(405, 517), (417, 517), (417, 537), (405, 537)],  # lamps
    [(577, 524), (589, 524), (589, 547), (577, 547)],
    [(519, 598), (570, 598), (570, 612), (519, 612)],  # mudflaps
    [(734, 584), (794, 584), (794, 627), (734, 627)],
    [(738, 494), (750, 494), (750, 508), (738, 508)],  # door bolt
]


def build():
    """The cut-out at K times the photo's size."""
    photo = Image.open(os.path.join(HERE, "moving-photo.jpg")).convert("RGB")
    photo = put_banner(photo.resize((photo.width * K, photo.height * K), Image.LANCZOS), BANNER)
    rgb = np.asarray(photo).astype(float)
    light = rgb.min(axis=2)

    ground = floor_weight(rgb, FLOOR, KEEP)

    gap = np.zeros(light.shape, bool)
    gap[150 * K:FLOOR * K, 341 * K:348 * K] = True  # beside the open door
    gap[314 * K:398 * K, 1196 * K:1228 * K] = True  # inside the mirror's arm
    gap &= np.ptp(rgb, axis=2) < 20

    # The box is red, so anything pale around it is background; the cab is white and needs care
    white_from = np.full(light.shape, 246.0)
    white_from[:, : 1124 * K] = 200

    return cut_out(photo, ground, gap, white_from)


if __name__ == "__main__":
    save_framed(build(), CROP, "loading-moving-v5.webp")
