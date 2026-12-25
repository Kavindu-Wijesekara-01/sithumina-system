"""Turns the white patch of floor under three lorry cutouts into a plain see-through shadow."""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

# Where the floor may start, left to right: (x, y) steps that stay below bumpers, tanks and rails
FLOOR = {
    "isuzu-box-14ft": [(0, 420), (225, 420), (226, 378), (900, 378)],
    "hino-box-17ft": [(0, 436), (260, 436), (261, 402), (450, 402), (451, 385), (900, 385)],
    "freezer-box": [(0, 472), (300, 472), (301, 462), (700, 440), (900, 420)],
}
for name, line in FLOOR.items():
    im = Image.open(f"public/vehicles/{name}.webp").convert("RGBA")
    a = np.asarray(im).astype(float)
    lum, sat = a[..., :3].mean(-1), a[..., :3].max(-1) - a[..., :3].min(-1)
    m = Image.new("L", im.size)
    ImageDraw.Draw(m).polygon(line + [(900, im.height), (0, im.height)], fill=255)
    area = np.asarray(m) > 0
    grey = area & ((a[..., 3] < 250) | ((sat < 16) & (lum > 70)))
    # Only what connects to the empty space below: rims stay, their tyres close them off
    f = Image.fromarray((grey * 255).astype("uint8")).convert("L")
    f = Image.fromarray(np.pad(np.asarray(f), ((0, 2), (0, 0)), constant_values=255)).copy()
    ImageDraw.floodfill(f, (0, f.height - 1), 128)
    floor = (np.asarray(f)[:-2] == 128)
    print(name, im.size, int(floor.sum()), int((floor & (a[..., 3] > 250)).sum()))
    soft = np.asarray(Image.fromarray((floor * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(0.8))) / 255
    shade = np.clip((246 - lum) / 246, 0, 1) * a[..., 3] / 255 * 0.85
    alpha = a[..., 3] / 255 * (1 - soft) + shade * soft
    rgb = a[..., :3] * (1 - soft[..., None]) + np.array([24, 22, 18]) * soft[..., None]
    Image.fromarray(np.dstack([rgb, alpha * 255]).clip(0, 255).astype("uint8")).save(f"public/vehicles/{name}-v2.webp", quality=90, method=6)
