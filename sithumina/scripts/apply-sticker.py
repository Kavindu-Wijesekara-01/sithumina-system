"""
Sticks the real Sithumina Transport banner onto the cargo box of every lorry picture
in public/vehicles, so customers see the same sticker the real lorries carry.

    python scripts/apply-sticker.py

For each picture it finds the sticker that is already on the box (the large yellow area),
paints that old sticker out, measures how much box is left around it on each side, and fits
the banner inside the box with a small margin all round, in the box's perspective, with a
thin shadow and a faint vinyl sheen so it looks stuck on. The untouched pictures are kept
in design/vehicles-before-sticker/ the first time it runs, and every later run starts from
those, so running it again never stacks stickers.

Needs: Python 3 with Pillow, numpy and scipy.
"""
import glob
import os
import shutil
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
PUBLIC = os.path.join(ROOT, "public", "vehicles")
ORIGINALS = os.path.join(ROOT, "design", "vehicles-before-sticker")
STICKER = os.path.join(ROOT, "design", "sticker.png")
SCALE = 3  # the sticker is drawn at 3x and shrunk, so its edges and small text stay clean


def find_patch(rgba: np.ndarray):
    """Corners (TL, TR, BR, BL) of the sticker already on the box, or None."""
    r, g, b = (rgba[..., i].astype(int) for i in range(3))
    opaque = rgba[..., 3] > 200
    yellow = opaque & (r > 205) & (g > 150) & (b < 110) & (r - b > 120)
    blue = opaque & (b > 110) & (r < 80) & (g < 130) & (b - r > 70)
    joined = ndimage.binary_dilation(yellow | blue, iterations=3)
    labels, count = ndimage.label(joined)
    if count == 0:
        return None
    yellow_per = ndimage.sum(yellow, labels, index=range(1, count + 1))
    best = int(np.argmax(yellow_per)) + 1
    ys, xs = np.nonzero((labels == best) & (yellow | blue))
    if len(xs) < 800:
        return None
    s, d = xs + ys, xs - ys
    tl, br = np.argmin(s), np.argmax(s)
    tr, bl = np.argmax(d), np.argmin(d)
    corners = np.array([[xs[tl], ys[tl]], [xs[tr], ys[tr]], [xs[br], ys[br]], [xs[bl], ys[bl]]], dtype=float)
    return corners, (labels == best) & (yellow | blue)


def grow(corners: np.ndarray, pixels: float) -> np.ndarray:
    """Pushes each corner outwards from the middle, so the new sticker covers the old one's edge."""
    centre = corners.mean(axis=0)
    out = []
    for c in corners:
        v = c - centre
        out.append(c + v / (np.linalg.norm(v) or 1) * pixels)
    return np.array(out)


def perspective_coeffs(dst: np.ndarray, src_size) -> list:
    """PIL wants, for each output pixel, where to read in the source: map dst quad -> src rectangle."""
    w, h = src_size
    src = np.array([[0, 0], [w, 0], [w, h], [0, h]], dtype=float)
    rows, rhs = [], []
    for (x, y), (u, v) in zip(dst, src):
        rows.append([x, y, 1, 0, 0, 0, -u * x, -u * y])
        rows.append([0, 0, 0, x, y, 1, -v * x, -v * y])
        rhs += [u, v]
    return list(np.linalg.solve(np.array(rows), np.array(rhs)))


def rounded(img: Image.Image, radius: int) -> Image.Image:
    mask = Image.new("L", img.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, img.width - 1, img.height - 1], radius=radius, fill=255)
    out = img.convert("RGBA")
    out.putalpha(mask)
    return out


MARGIN = 0.030  # least gap between the sticker and the box edge, as a share of the sticker's width
BASE_INSET = 0.018  # the sticker is always at least this far inside the old one's edge


def paint_out_old_sticker(rgba: np.ndarray, corners: np.ndarray, found: np.ndarray) -> np.ndarray:
    """
    Removes the old sticker by copying, for every pixel it covered, the nearest pixel outside it.
    That fills the box with the box's own colour and leaves empty background where the old sticker
    hung over the edge, so what is left is the real shape of the box.
    """
    h, w = rgba.shape[:2]
    area = Image.new("L", (w, h), 0)
    ImageDraw.Draw(area).polygon([tuple(c) for c in grow(corners, 5.0)], fill=255)
    # Any stray yellow, red or blue of the old sticker near it (soft edges, a darker rim) goes too
    wide = Image.new("L", (w, h), 0)
    ImageDraw.Draw(wide).polygon([tuple(c) for c in grow(corners, 24.0)], fill=255)
    r, g, b = (rgba[..., i].astype(int) for i in range(3))
    strays = (
        (np.array(wide) > 0)
        & (rgba[..., 3] > 128)
        & (((r > 170) & (g > 110) & (b < 130) & (r - b > 80)) | ((b > 90) & (b - r > 50) & (r < 90)) | ((r > 170) & (g < 90) & (b < 90)))
    )
    gone = (np.array(area) > 0) | ndimage.binary_dilation(found | strays, iterations=6)
    _, (iy, ix) = ndimage.distance_transform_edt(gone, return_indices=True)
    return rgba[iy, ix]


def edge_normals(corners: np.ndarray):
    """For top, right, bottom, left: a point on the edge and the unit normal pointing inward."""
    centre = corners.mean(axis=0)
    edges = []
    for i in range(4):
        a, b = corners[i], corners[(i + 1) % 4]
        d = (b - a) / (np.linalg.norm(b - a) or 1)
        n = np.array([-d[1], d[0]])
        if np.dot(centre - (a + b) / 2, n) < 0:
            n = -n
        edges.append((a, b, n))
    return edges


def clearances(clean: np.ndarray, corners: np.ndarray) -> list:
    """How far the box goes beyond each edge of the old sticker: the least over several points along it."""
    h, w = clean.shape[:2]
    box_like = clean[..., 3] > 128
    ys, xs = np.nonzero(box_like)
    # What colour the box is, from the pixels right beside the old sticker
    ring = Image.new("L", (w, h), 0)
    ImageDraw.Draw(ring).polygon([tuple(c) for c in grow(corners, 14.0)], fill=255)
    inner = Image.new("L", (w, h), 0)
    ImageDraw.Draw(inner).polygon([tuple(c) for c in grow(corners, 4.0)], fill=255)
    near = (np.array(ring) > 0) & (np.array(inner) == 0) & box_like
    ref = np.median(clean[near][:, :3], axis=0) if near.sum() > 20 else np.array([220.0, 220.0, 220.0])
    result = []
    for a, b, n in edge_normals(corners):
        worst = 80.0
        for t in (0.15, 0.3, 0.5, 0.7, 0.85):
            p = a + (b - a) * t
            reach = 0.0
            for step in range(0, 80):
                q = p - n * step  # outward
                x, y = int(round(q[0])), int(round(q[1]))
                if not (0 <= x < w and 0 <= y < h):
                    break
                px = clean[y, x]
                if px[3] <= 128 or np.linalg.norm(px[:3].astype(float) - ref) > 85:
                    break
                reach = step
            worst = min(worst, reach)
        result.append(worst)
    return result


def line_cross(p1, d1, p2, d2) -> np.ndarray:
    m = np.array([d1, -d2], dtype=float).T
    t = np.linalg.solve(m, p2 - p1)
    return p1 + d1 * t[0]


def inset_quad(corners: np.ndarray, clear: list) -> np.ndarray:
    """Moves each edge inwards: always a little, and more where the box is narrow beside it."""
    width = float(np.linalg.norm(corners[1] - corners[0]))
    lines = []
    for (a, b, n), room in zip(edge_normals(corners), clear):
        shift = width * BASE_INSET + max(0.0, width * MARGIN - room)
        d = (b - a) / (np.linalg.norm(b - a) or 1)
        lines.append((a + n * shift, d))
    top, right, bottom, left = lines
    return np.array(
        [
            line_cross(*top, *left),
            line_cross(*top, *right),
            line_cross(*bottom, *right),
            line_cross(*bottom, *left),
        ]
    )


def stick(picture: Image.Image, sticker: Image.Image):
    rgba = np.array(picture)
    patch = find_patch(rgba)
    if patch is None:
        return None
    corners, found = patch
    clean = paint_out_old_sticker(rgba, corners, found)
    quad = inset_quad(corners, clearances(clean, corners)) * SCALE
    picture = Image.fromarray(clean, "RGBA")
    w, h = picture.size
    big = (w * SCALE, h * SCALE)

    # Size the sticker to the patch before bending it, so the bend does not alias
    width = float(np.linalg.norm(quad[1] - quad[0]))
    face = sticker.copy()
    face = face.resize((max(2, int(width)), max(2, int(width * sticker.height / sticker.width))), Image.LANCZOS)
    face = rounded(face, max(2, int(face.width * 0.012)))
    coeffs = perspective_coeffs(quad, face.size)
    warped = face.transform(big, Image.PERSPECTIVE, coeffs, Image.BICUBIC)

    canvas = picture.resize(big, Image.LANCZOS).convert("RGBA")
    # A thin shadow underneath, so the sticker sits on the box rather than inside it
    shadow_alpha = warped.getchannel("A").point(lambda a: int(a * 0.30))
    shadow = Image.new("RGBA", big, (20, 16, 8, 0))
    shadow.putalpha(shadow_alpha.filter(ImageFilter.GaussianBlur(1.6 * SCALE / 2)))
    shadow = ImageChopsOffset(shadow, int(0.8 * SCALE), int(1.4 * SCALE))
    canvas.alpha_composite(shadow)

    # Vinyl sheen: a faint diagonal highlight across the sticker only
    ys, xs = np.mgrid[0:big[1], 0:big[0]]
    t = (xs - quad[:, 0].min()) / max(1.0, quad[:, 0].max() - quad[:, 0].min())
    band = np.clip(1 - np.abs(t - 0.28) * 3.2, 0, 1) * 34
    sheen = Image.fromarray(band.astype(np.uint8), "L")
    highlight = Image.new("RGBA", big, (255, 255, 255, 0))
    highlight.putalpha(Image.fromarray((np.array(sheen) * (np.array(warped.getchannel("A")) / 255.0)).astype(np.uint8), "L"))
    warped.alpha_composite(highlight)

    canvas.alpha_composite(warped)
    # The picture keeps its own transparent background
    return canvas.resize((w, h), Image.LANCZOS)


def ImageChopsOffset(img: Image.Image, dx: int, dy: int) -> Image.Image:
    out = Image.new(img.mode, img.size, (0, 0, 0, 0))
    out.paste(img, (dx, dy))
    return out


def main() -> int:
    if not os.path.exists(STICKER):
        print(f"Put the banner picture at {STICKER} first.")
        return 1
    os.makedirs(ORIGINALS, exist_ok=True)
    sticker = Image.open(STICKER).convert("RGBA")
    failed = 0
    for path in sorted(glob.glob(os.path.join(PUBLIC, "*.webp"))):
        name = os.path.basename(path)
        keep = os.path.join(ORIGINALS, name)
        if not os.path.exists(keep):
            shutil.copy2(path, keep)
        picture = Image.open(keep).convert("RGBA")
        result = stick(picture, sticker)
        if result is None:
            print(f"{name}: no box sticker found, left as it was")
            failed += 1
            continue
        result.save(path, "WEBP", quality=92, method=6)
        print(f"{name}: sticker fitted")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
