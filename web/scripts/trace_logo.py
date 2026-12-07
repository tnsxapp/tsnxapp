"""Trace the red mountain of the original logo into simplified polygons (SVG path data).

Usage: python trace_logo.py <logo.png> <out.json>
Outputs the polygon list in a 1000x1000 coordinate space (red = mountain, holes = snow).
"""
import json, sys
import cv2
import numpy as np

src, out = sys.argv[1], sys.argv[2]
img = cv2.imread(src, cv2.IMREAD_COLOR)  # BGR
h, w = img.shape[:2]
b, g, r = [img[:, :, i].astype(int) for i in range(3)]
# Brand red is (255, 15, 87): strong red, low green. Blurred crest pixels are blended with the pink sky,
# so threshold on the green channel distance relative to the local background.
mask = ((r > 200) & (g < 120) & (b < 170)).astype(np.uint8) * 255
mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
contours, hierarchy = cv2.findContours(mask, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
scale = 1000.0 / w
polys = []
for i, c in enumerate(contours):
    area = cv2.contourArea(c)
    if area < 400:
        continue
    eps = 0.0035 * cv2.arcLength(c, True)
    approx = cv2.approxPolyDP(c, eps, True)
    pts = [[round(float(p[0][0]) * scale, 1), round(float(p[0][1]) * scale, 1)] for p in approx]
    is_hole = hierarchy[0][i][3] != -1
    polys.append({"hole": bool(is_hole), "area": area * scale * scale, "points": pts})
json.dump({"size": 1000, "polygons": polys}, open(out, "w"), indent=1)
print(len(polys), "polygons", [ (p["hole"], len(p["points"]), int(p["area"])) for p in polys])
