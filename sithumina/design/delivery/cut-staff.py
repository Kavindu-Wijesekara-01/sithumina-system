"""Cuts the staff member (holding boxes) out of the unloading picture, for the island-wide picture."""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
src = Image.open("public/home-staff-unloading-v2.webp").convert("RGBA")
P = [(744,159),(753,160.5),(760,164),(765.5,170),(768,180),(768,195),(770.3,199),(769,206),(766,210),(762.5,209.5),(761.5,220),(763,222.5),(768,223),(772,227),(774.5,232.5),(783,237),(793,243),(802,249),(808,257),(812,267),(815,282),(815.5,303),(815.5,311),(814.5,312),(814.5,325),(812.5,340),(808,345),(800,350),(798,355),(797,364),(794,366),(793,375),(794,390),(795,398),(797.5,415),(797,440),(798.5,452),(797,463),(799.5,480),(800,493),(805,505),(808,520),(811,540),(813,560),(819,574),(820.5,588),(820,600),(822.5,610),(820,620),(817,630),(812,634),(795,635),(787.5,630),(788,620),(793,610),(794,600),(789,585),(789,575),(780,557),(774,537),(765,508),(758,487),(753,470),(749,460),(747,470),(745.5,490),(742.5,508),(743.5,530),(743,560),(744,570),(748.5,585),(745,594),(745,605),(747.5,618),(746,625),(738,628),(722,628),(712,632),(695,633),(686,630),(682.5,624),(686,616),(700,613),(706,604),(711,599),(712,588),(708,577),(709.5,560),(710.5,553),(707,535),(705,510),(703.5,485),(701,460),(700,430),(701,405),(700.5,391.5),(621.8,387.5),(622.5,326.8),(634.5,326),(633.8,268.3),(697,266.2),(696,262),(697,256),(702,250),(712,245),(723,239),(727,233),(731,229),(731,220),(726,212),(723,208),(721,203),(719.8,197),(722,194),(721,182),(722,172),(727,165),(735,160.5)]
K = 4
m = Image.new("L", (src.width * K, src.height * K))
ImageDraw.Draw(m).polygon([(x * K, y * K) for x, y in P], fill=255)
m = m.resize(src.size, Image.LANCZOS)
a = np.asarray(src).astype(float)
mask = np.asarray(m) / 255
core = np.asarray(m.filter(ImageFilter.MinFilter(7))) > 200
rgb = a[..., :3]
light, sat = rgb.min(-1), rgb.max(-1) - rgb.min(-1)
# Near the outline, whatever is as pale and grey as the door behind is not him
pale = np.clip((light - 95) / 60, 0, 1) * np.clip((45 - sat) / 20, 0, 1)
pale[600:] = 0  # the soles really are pale
mask = np.where(core, mask, mask * (1 - pale)) * a[..., 3] / 255
# Edge pixels take their colour from just inside, so no light rim is left
solid = (np.asarray(m.filter(ImageFilter.MinFilter(5))) > 200)
rgb2, w = rgb * solid[..., None], solid.astype(float)
blur = lambda z: sum(np.roll(z, (dy, dx), (0, 1)) for dy in range(-3, 4) for dx in range(-3, 4)) / 49
W = blur(w)
near = np.dstack([blur(rgb2[..., k]) for k in range(3)]) / np.maximum(W, 1e-4)[..., None]
rgb = np.where((solid | (W < 0.01))[..., None], rgb, near * 0.7 + rgb * 0.3)
out = Image.fromarray(np.dstack([rgb, mask * 255]).clip(0, 255).astype("uint8"))
out.crop((616, 152, 830, 642)).save("design/delivery/staff.png")
