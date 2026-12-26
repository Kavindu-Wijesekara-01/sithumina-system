"""
Puts the real banner on a lorry photo and cuts the lorry out of its white studio background.
Used by chilled.py, moving.py, large.py and parcels.py.
"""
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
sticker_tools = __import__("apply-sticker")

K = 2  # the photos are worked on at twice their size, so the phone numbers stay sharp


def polygon(size, points):
    mask = Image.new("L", (size[0] * 2, size[1] * 2), 0)
    ImageDraw.Draw(mask).polygon([(x * K * 2, y * K * 2) for x, y in points], fill=255)
    return np.asarray(mask.resize(size, Image.BOX)) / 255.0


def put_banner(photo, corners):
    """Sticks the real banner on, at corners TL, TR, BR, BL in photo pixels."""
    quad = np.array(corners) * K
    face = Image.open(os.path.join(ROOT, "design", "sticker.png")).convert("RGB")
    over = 4
    big = (photo.width * over // 2, photo.height * over // 2)
    warped = face.convert("RGBA").transform(
        big, Image.PERSPECTIVE, sticker_tools.perspective_coeffs(quad * over / 2, face.size), Image.BICUBIC
    ).resize(photo.size, Image.BOX)
    # The daylight on the box is a little softer than a print file's pure colours
    rgb = np.asarray(warped).astype(float)
    rgb[..., :3] = rgb[..., :3] * 0.93 + 6
    warped = Image.fromarray(rgb.clip(0, 255).astype(np.uint8), "RGBA")
    edge = Image.new("RGBA", photo.size, (30, 30, 34, 0))
    edge.putalpha(warped.getchannel("A").filter(ImageFilter.GaussianBlur(1.4)).point(lambda a: int(a * 0.35)))
    out = photo.convert("RGBA")
    out.alpha_composite(edge)
    out.alpha_composite(warped)
    return out.convert("RGB")


def cut_out(photo, ground, gap, white_from=246):
    """
    ground: 0..1 for every pixel, how much of it is floor or wall seen as shadow rather than an object.
    white_from: how light a pixel must be to count as background; a number, or one per pixel.
    gap: where background is shut in by the lorry, such as beside the open door.
    """
    rgb = np.asarray(photo).astype(float)
    light = rgb.min(axis=2)

    # Background: the near-white that reaches the picture's edge, and the gaps by the open door
    white = (light > white_from) & (ground < 0.5)
    white |= gap & (light > 232)
    labels, _ = ndimage.label(white)
    border = np.unique(np.concatenate([labels[0], labels[:, 0], labels[:, -1], labels[-1], labels[gap]]))
    back = np.isin(labels, border[border > 0])

    solid = ndimage.binary_opening(~back, iterations=3)
    # Take the pale rim off the edge, then carry the lorry's own colour out to it
    alpha = np.clip(ndimage.gaussian_filter(solid.astype(float), 0.9) * 2 - 1, 0, 1)
    alpha = np.where(ground > 0, np.minimum(alpha, 1 - ground), alpha)
    inner = ndimage.binary_erosion(solid, iterations=2)
    _, (iy, ix) = ndimage.distance_transform_edt(~inner, return_indices=True)
    colour = np.where((inner | (ground > 0))[..., None], rgb, rgb[iy, ix])

    # Shadow, the aerial and other hair-thin parts: black, as strong as the photo is dark
    dark = np.clip((251 - rgb.mean(axis=2)) / 251, 0, 1)
    near = ndimage.binary_dilation(~back & ~solid, iterations=2)
    thin = dark * np.where(near & ~solid, 1.0, 0.0)
    shade = np.where(ground > 0, dark, thin)
    total = alpha + shade * (1 - alpha)
    colour = colour * (alpha / np.maximum(total, 1e-6))[..., None]
    return Image.fromarray(np.dstack([colour, total * 255]).clip(0, 255).round().astype(np.uint8), "RGBA")


def floor_weight(rgb, top, keep):
    """Below the line `top` (or inside that polygon), pale colourless pixels are floor, except in `keep`."""
    height, width = rgb.shape[:2]
    light = rgb.min(axis=2)
    ground = np.clip((light - 110) / 60, 0, 1) * np.clip((36 - np.ptp(rgb, axis=2)) / 16, 0, 1)
    if isinstance(top, (int, float)):
        ground[: int(top * K)] = 0
    else:
        ground *= polygon((width, height), top)
    for points in keep:
        ground *= 1 - polygon((width, height), points)
    return ground


def save_framed(picture, crop, name):
    """Fades the last trace of floor before the photo ends, crops to the page's 4:3 frame and saves."""
    alpha = np.asarray(picture.getchannel("A")).astype(float)
    alpha *= np.clip((picture.height - 1 - np.arange(picture.height)) / (50 * K), 0, 1)[:, None]
    picture.putalpha(Image.fromarray(alpha.round().astype(np.uint8), "L"))
    picture = picture.crop([v * K for v in crop]).resize((1920, 1440), Image.LANCZOS)
    picture.save(os.path.join(ROOT, "public", name), "WEBP", quality=90, method=6)
    print(name, picture.size)
