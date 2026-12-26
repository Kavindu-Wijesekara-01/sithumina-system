"""
Makes the "Goods and parcels" picture on the About page (public/loading-parcels-v4.webp).

    python design/loading/parcels.py

Starts from the home page's picture of our man unloading a lorry, puts a sharp copy of the real
banner on it, and stands two groups of parcels on the ground, taken from the moving and the
large-load photos.

Needs: Python 3 with Pillow, numpy and scipy.
"""
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from scipy import ndimage

import large
import moving
from cutout import K, ROOT, floor_weight, polygon, put_banner, save_framed

CROP = (-45, -72, 1015, 723)  # 4:3, like the frame on the page; it reaches past the picture
CANVAS = (1060, 760)
# Where the banner goes, in picture pixels: TL, TR, BR, BL; just past the edges of the one there
BANNER = [(175.3, 166.3), (397.6, 128.0), (398.6, 313.0), (175.0, 321.0)]

# The boxes and the tied parcel in the moving photo
BOXES = [(120 + x / 3, 440 + y / 3) for x, y in [
    (629, 320), (700, 313), (901, 322), (903, 485), (915, 491), (916, 531), (960, 543), (1006, 552),
    (1012, 570), (1013, 736), (998, 743), (835, 761), (770, 750), (742, 740), (738, 733), (722, 733),
    (721, 748), (570, 766), (455, 750), (455, 602), (471, 597), (471, 451), (550, 438), (629, 444),
]]
BOXES_AT = (486, 646, 1.03)  # left, bottom and size in the new picture
# The pallet of boxes in the large-load photo, from where the crate in front of it ends
PALLET = (1068, 530, 1290, 725)
PALLET_AT = (796, 640, 1.13)
# Right of his leg, where the pallet shows. It stands nearer than the lorry's bumper, but behind him
BESIDE_LEG = [
    (797, 425), (797.5, 459), (799.5, 480), (801, 499), (805, 514), (809, 541.6), (816, 572),
    (819.5, 597), (823.5, 612), (820, 634), (820, 760), (1060, 760), (1060, 425),
]


def scaled(img, size):
    return img.resize((round(img.width * size), round(img.height * size)), Image.LANCZOS)


def boxes():
    cut = moving.build()
    alpha = np.asarray(cut.getchannel("A")) * polygon(cut.size, BOXES)
    cut.putalpha(Image.fromarray(alpha.round().astype(np.uint8), "L"))
    return scaled(cut.crop(cut.getbbox()), BOXES_AT[2])


def shadow(size, outline, strength, blur):
    mask = Image.new("L", size, 0)
    ImageDraw.Draw(mask).polygon([(x * K, y * K) for x, y in outline], fill=round(255 * strength))
    out = Image.new("RGBA", size, (0, 0, 0, 0))
    out.putalpha(mask.filter(ImageFilter.GaussianBlur(blur * K)))
    return out


def main():
    lorry = Image.open(os.path.join(ROOT, "public", "home-staff-unloading-v2.webp")).convert("RGBA")
    lorry = lorry.resize((lorry.width * K, lorry.height * K), Image.LANCZOS)
    alpha = lorry.getchannel("A")
    white = Image.new("RGBA", lorry.size, "white")
    white.alpha_composite(lorry)

    # The old cut-out left a pale glow around his legs; turn it into plain floor
    rgb = np.asarray(white.convert("RGB")).astype(float)
    legs = [(738, 470), (840, 470), (840, 658), (738, 658)]
    glow = floor_weight(rgb, legs, [])
    solid = np.asarray(alpha) / 255 * (1 - glow)
    dark = np.clip((251 - rgb.mean(axis=2)) / 251, 0, 1) * glow
    # Close to him the floor's shade was lost with the glow: carry it in from further out
    clear = glow > 0.95
    far = clear & (ndimage.distance_transform_edt(clear) > 13 * K)
    around = ndimage.gaussian_filter(np.where(far, dark, 0), 14 * K) / np.maximum(ndimage.gaussian_filter(far.astype(float), 14 * K), 1e-4)
    dark = np.where(far, dark, np.clip(around, 0, 0.12) * glow)
    total = solid + dark * (1 - solid)

    colour = np.asarray(put_banner(lorry.convert("RGB"), BANNER)).astype(float)
    colour *= (solid / np.maximum(total, 1e-6))[..., None]
    lorry = Image.fromarray(np.dstack([colour, total * 255]).clip(0, 255).round().astype(np.uint8), "RGBA")

    size = (CANVAS[0] * K, CANVAS[1] * K)
    picture = Image.new("RGBA", size, (0, 0, 0, 0))

    picture.alpha_composite(lorry)

    pallet = scaled(large.build().crop([v * K for v in PALLET]), PALLET_AT[2])
    layer = Image.new("RGBA", size, (0, 0, 0, 0))
    layer.paste(pallet, (PALLET_AT[0] * K, PALLET_AT[1] * K - pallet.height))
    layer.putalpha(Image.fromarray((np.asarray(layer.getchannel("A")) * polygon(size, BESIDE_LEG)).round().astype(np.uint8), "L"))
    picture.alpha_composite(layer)
    foot = [(792, 628), (822, 628), (824, 635), (792, 637)]
    picture = Image.alpha_composite(shadow(size, foot, 0.5, 3), picture)

    x, bottom, _ = BOXES_AT
    group = boxes()
    wide = group.width / K
    picture.alpha_composite(shadow(size, [(x - 16, bottom - 30), (x + wide + 14, bottom - 30), (x + wide + 6, bottom + 2), (x + 40, bottom + 5), (x - 8, bottom - 4)], 0.24, 9))
    picture.alpha_composite(shadow(size, [(x, bottom - 14), (x + wide, bottom - 14), (x + wide - 2, bottom - 5), (x + wide * 0.68, bottom + 0.5), (x + wide * 0.2, bottom + 2), (x, bottom - 4)], 0.5, 2))
    picture.alpha_composite(group, (x * K, bottom * K - group.height))

    save_framed(picture, CROP, "loading-parcels-v4.webp")


if __name__ == "__main__":
    main()
