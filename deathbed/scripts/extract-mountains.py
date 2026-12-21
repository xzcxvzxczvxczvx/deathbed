"""
Splits the landing background into two PNGs:
- public/landing-sky.png — original image (sky stays visible)
- public/landing-mountains.png — mountain silhouette with transparent sky

Uses a horizon-detection approach: scans each column top-down and finds where
brightness drops sharply (where sky meets ridge), then makes everything above
that line transparent. Smooths the horizon line for nicer edges.
"""

import sys
from pathlib import Path
from PIL import Image, ImageFilter
import numpy as np

SRC  = Path("public/landing-bg.jpg")
DST_MOUNTAINS = Path("public/landing-mountains.png")
DST_SKY       = Path("public/landing-sky.png")

img = Image.open(SRC).convert("RGBA")
arr = np.array(img)
h, w, _ = arr.shape

# Luminance per pixel
lum = (0.2126 * arr[:, :, 0] + 0.7152 * arr[:, :, 1] + 0.0722 * arr[:, :, 2])

# For each column, find horizon = first row where luminance drops below 60% of column's top-row luminance
horizon = np.full(w, h, dtype=np.int32)
for x in range(w):
    col = lum[:, x]
    top_lum = float(np.mean(col[:5]))      # average top 5 pixels = sky brightness
    threshold = top_lum * 0.55              # tweak: 0.5–0.7 controls sensitivity
    drops = np.where(col < threshold)[0]
    if drops.size > 0:
        horizon[x] = int(drops[0])

# Smooth the horizon line so we don't get jagged single-pixel artifacts
horizon = np.convolve(horizon, np.ones(15) / 15, mode="same").astype(np.int32)

# Build alpha mask: above horizon = transparent (sky), below = opaque (mountains)
alpha = np.zeros((h, w), dtype=np.uint8)
for x in range(w):
    y = max(0, min(h - 1, horizon[x]))
    alpha[y:, x] = 255

# Soften the horizon edge with a small blur for natural feathering
alpha_img = Image.fromarray(alpha).filter(ImageFilter.GaussianBlur(radius=2))

mountains = arr.copy()
mountains[:, :, 3] = np.array(alpha_img)

Image.fromarray(mountains).save(DST_MOUNTAINS)
print(f"saved {DST_MOUNTAINS}")

# Sky version = original (we just reuse the JPEG for the sky layer)
Image.open(SRC).convert("RGB").save(DST_SKY)
print(f"saved {DST_SKY}")
