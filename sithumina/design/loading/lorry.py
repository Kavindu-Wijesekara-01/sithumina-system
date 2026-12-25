"""The open lorry on its own: the staff member and the right-hand door are taken out."""
import numpy as np
from PIL import Image, ImageFilter
a = np.asarray(Image.open("public/home-staff-open-door-v2.webp").convert("RGBA")).astype(float)
rail = a[330:372, 547:646].copy()
a[:, 772:, :] = 0                                  # the door and everything right of the body
a[514:, 758:, 3] = 0                               # his trouser leg
# His arm crossed the inside wall and the door frame. Each column is blended from the clean rows
# above and below, and the strap rail is continued from the clean part beside it.
top, bottom = a[300:308, 646:772].mean(0), a[394:402, 646:772].mean(0)
t = np.linspace(0, 1, 86)[:, None, None]
a[308:394, 646:772] = top[None] * (1 - t) + bottom[None] * t
dark = rail[..., :3].mean(-1) < 128
rows = np.arange(42)[:, None]
first, last = np.where(dark, rows, 99).min(0), np.where(dark, rows, -1).max(0)
inside = (rows >= first) & (rows <= last)
wall = a[328:370, 646:745]
wall[inside] = rail[inside]
under = a[514:560, 664:760]                       # a scrap of studio white below the body
under[(under[..., :3].min(-1) > 215), 3] = 0
out = Image.fromarray(a.clip(0, 255).astype("uint8"))
out.save("design/loading/lorry.png")
