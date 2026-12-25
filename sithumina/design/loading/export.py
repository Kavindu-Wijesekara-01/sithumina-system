"""Fades the road shadow out before the picture's edge and saves the pictures for the site."""
import numpy as np
from PIL import Image
for n in ["moving", "parcels", "chilled", "large"]:
    a = np.asarray(Image.open(f"design/loading/{n}.png").convert("RGBA").crop((106, 60, 1154, 815))).astype(float)
    h, w = a.shape[:2]
    y, x = np.mgrid[0:h, 0:w]
    fade = np.clip(np.minimum(np.minimum(x, w - 1 - x), h - 1 - y) / 70, 0, 1)
    shadow = (a[..., 3] < 140) & (a[..., :3].max(-1) < 60)
    a[..., 3] = np.where(shadow, a[..., 3] * fade, a[..., 3])
    Image.fromarray(a.astype("uint8")).save(f"public/loading-{n}-v2.webp", quality=88, method=6)
