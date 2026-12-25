"""Cuts the staff member out of the open-door picture, for the island-wide picture."""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
src = Image.open("public/home-staff-open-door-v2.webp").convert("RGBA")
P = [(828,209),(838,209),(848,213),(855,220),(859,231),(859,245),(861.5,247),(861,255),(858,262),(855,262),(853,274),(858,274.5),(861,277),(867,284),(880,290),(898,300),(903,305),(912,325),(920,343),(923,352),(924.5,359),(920,361),(925,365),(932,365),(940,360),(944,355),(943.5,350),(945,343),(950,340),(955,339.5),(962,343),(965,350),(966,354),(963,363),(957,369),(953,365),(946,365),(945,384),(938,391),(925,395),(915,392),(906,382),(897,368),(893,365),(890,366),(888,385),(890,405),(888,420),(891,435),(890,455),(892,465),(891,472),(892,500),(890,508),(891.5,525),(891,575),(894,590),(898,630),(897.5,680),(899.5,690),(896,702),(895.5,725),(892,735),(880,740),(865,739),(858,733),(860,722),(866,712),(866,702),(862,692),(860,640),(857,610),(850,570),(846,555),(843,548),(839.5,537),(837,548),(836.5,565),(832,583),(833,605),(831,640),(829,658),(835,670),(831,680),(831,693),(833.5,705),(833,714),(825,717),(808,719),(790,723),(768,722),(761.5,713),(764,704),(780,701),(787,690),(793,688),(795,675),(791.5,662),(795,630),(791.5,605),(790,570),(786.5,545),(784,520),(785,465),(783,460),(787,440),(791,425),(789,410),(792,385),(791,370),(789,361),(785,367),(777,375),(765,384),(757,386),(740,380),(722,370),(706,357),(696,350),(688,349),(675,342),(664,332),(654,323),(654,319),(657,317),(664,317),(672,321),(682,325),(686,325),(682,314),(684,310),(689,317),(695,326),(700,335),(703,338),(722,348),(740,354),(755,356.5),(756,352),(759,346),(770,322),(778,312),(783,303),(790,298),(807,291),(818,283),(819,277),(815,270),(811,261),(809,257),(806.5,248),(808,244),(808,230),(811,221),(819,213)]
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
pale[690:] = 0  # the soles really are pale
mask = np.where(core, mask, mask * (1 - pale)) * a[..., 3] / 255
# Edge pixels take their colour from just inside, so no light rim is left
solid = (np.asarray(m.filter(ImageFilter.MinFilter(5))) > 200)
rgb2, w = rgb * solid[..., None], solid.astype(float)
blur = lambda z: sum(np.roll(z, (dy, dx), (0, 1)) for dy in range(-3, 4) for dx in range(-3, 4)) / 49
W = blur(w)
near = np.dstack([blur(rgb2[..., k]) for k in range(3)]) / np.maximum(W, 1e-4)[..., None]
rgb = np.where((solid | (W < 0.01))[..., None], rgb, near * 0.7 + rgb * 0.3)
out = Image.fromarray(np.dstack([rgb, mask * 255]).clip(0, 255).astype("uint8"))
out.crop((640, 195, 978, 756)).save("design/delivery/staff.png")
