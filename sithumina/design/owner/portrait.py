"""The owner's photo without its background, with the company bird on his shirt. Only the light is
retouched (softer sun, less noise): his features are left as they are."""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
Z = 5
photo = Image.open("design/owner/photo.png").convert("RGB")
W, H = photo.width * Z, photo.height * Z
big = photo.resize((W, H), Image.LANCZOS)
EDGE = [(0, 166), (0, 112), (6, 109), (18, 103.5), (30, 98), (28, 90), (28, 86), (33.5, 81.5), (32.5, 74), (29, 70), (28.5, 64.5), (32, 62), (31.5, 54), (30, 46), (31, 38),
        (36.5, 31), (45, 26), (54, 22.5), (64, 23), (72, 26), (76, 32), (77.5, 41), (77.5, 53), (77, 62), (79.5, 65), (79.5, 71), (76.5, 76), (75.5, 85),
        (82, 90), (85, 97), (86, 102.5), (98, 106), (108, 112), (115, 119), (122, 131), (129, 146), (138, 166)]
def curve(p, n=8):
    p = np.array(p, float); out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1:i + 3]
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return [tuple(p[0])] + [tuple(q) for q in out] + [tuple(p[-2]), tuple(p[-1])]
mask = Image.new("L", (W, H)); ImageDraw.Draw(mask).polygon([(x * Z, y * Z) for x, y in curve(EDGE)], fill=255)
mask = mask.filter(ImageFilter.GaussianBlur(3.2))
# light: calm the JPEG noise, then bring the sun's glare and the shadows it threw nearer to each other
px = np.asarray(big.filter(ImageFilter.GaussianBlur(1.6))).astype(float) / 255
lum = px @ [.3, .59, .11]
soft = np.asarray(Image.fromarray((lum * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(26))) / 255.
yy, xx = np.mgrid[0:H, 0:W]
face = np.asarray(Image.fromarray(((((xx / Z - 55) / 25) ** 2 + ((yy / Z - 70) / 36) ** 2 < 1) * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(22))) / 255.
mean = (soft * face).sum() / face.sum()
gain = 1 + ((mean * 1.12 / np.maximum(soft, .12)) ** .34 - 1) * face
px = px * gain[..., None]
grey = (px @ [.3, .59, .11])[..., None]; px = grey + (px - grey) * (1 - .14 * face[..., None])     # less sunburnt red
big = Image.fromarray((px.clip(0, 1) * 255).astype("uint8")).filter(ImageFilter.UnsharpMask(6, 55, 2))
# shirt: paint over the old mark with the cloth above and below it, then add the bird
a = np.asarray(big).astype(float); y0, y1, x0, x1 = 134 * Z, 147 * Z, 72 * Z, 95 * Z
top, bot = a[y0 - 6:y0, x0:x1].mean(0), a[y1:y1 + 6, x0:x1].mean(0)
t = np.linspace(0, 1, y1 - y0)[:, None, None]; patch = top[None] * (1 - t) + bot[None] * t
f = np.zeros((y1 - y0, x1 - x0)); f[8:-8, 8:-8] = 1
f = np.asarray(Image.fromarray((f * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(4))) / 255.
a[y0:y1, x0:x1] = a[y0:y1, x0:x1] * (1 - f[..., None]) + patch * f[..., None]
shirt = Image.fromarray(a.clip(0, 255).astype("uint8")).convert("RGBA")
bird = np.asarray(Image.open("public/logo.png").convert("RGBA")).copy()
yy, xx = np.mgrid[0:bird.shape[0], 0:bird.shape[1]]
bird[(xx > 560) & (yy > 505), 3] = 0                                           # without the LIVE tag
bird = Image.fromarray(bird); w = 21 * Z
bird = bird.resize((w, bird.height * w // bird.width), Image.LANCZOS).rotate(-3, Image.BICUBIC, expand=True).filter(ImageFilter.GaussianBlur(.7))
bird.putalpha(bird.getchannel("A").point(lambda v: int(v * .93)))
shirt.alpha_composite(bird, (73 * Z, 131 * Z))
# a little less of the van's blue along the edge of the hair
out = np.asarray(shirt).copy(); m = np.asarray(mask).astype(float) / 255
rgb = out[..., :3].astype(float); rim = ((m < .97) & (m > 0) & (np.arange(H)[:, None] < 80 * Z))[..., None]
rgb = np.where(rim, rgb * .45 + rgb.mean(-1, keepdims=True) * .5, rgb)
Image.fromarray(np.dstack([rgb, m * 255]).clip(0, 255).astype("uint8")).crop((0, 90, 700, 825)).save("public/owner-ajith-rohana-v2.webp", quality=90, method=6)
