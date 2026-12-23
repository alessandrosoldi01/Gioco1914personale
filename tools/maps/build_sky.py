"""Clouds (simulated) over a sea mask (Natural Earth), stacked in one grey image: sky.webp."""
import json
import os

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, map_coordinates

from common import OUT, RAW

W, H = 2048, 1024


def field(rng, sigma):
    noise = gaussian_filter(rng.standard_normal((H, W)), sigma, mode=("nearest", "wrap"))
    return noise / noise.std()


def clouds():
    rng = np.random.default_rng(1914)
    lat = np.linspace(90, -90, H)[:, None]
    stretch = 1 / np.maximum(np.cos(np.radians(lat)), 0.2)
    # Wind: jets along the parallels plus eddies, stronger in the storm belts.
    storm = np.exp(-(((np.abs(lat) - 50) / 16) ** 2))
    psi = field(rng, 34) * (0.35 + storm) * 30 + field(rng, 14) * storm * 5
    wind_x = np.gradient(psi, axis=0) + storm * 1.6 - 0.8 * np.exp(-((lat / 14) ** 2))
    wind_y = -np.gradient(psi, axis=1)
    density = 0.50 * field(rng, 22) + 0.34 * field(rng, 9) + 0.22 * field(rng, 5)
    rows, cols = np.mgrid[0:H, 0:W].astype(np.float32)
    y, x = rows.copy(), cols.copy()
    for _ in range(26):  # trace every pixel back along the wind: this draws the spirals
        at = [np.clip(y, 0, H - 1), x % W]
        x -= map_coordinates(wind_x, at, order=1, mode="wrap") * stretch * 1.1
        y -= map_coordinates(wind_y, at, order=1, mode="wrap") * 1.1
    density = map_coordinates(density, [np.clip(y, 0, H - 1), x % W], order=1, mode="wrap")
    density = gaussian_filter(density, 0.9) + 0.13 * field(rng, 2.6) + 0.07 * field(rng, 1.1)
    # Typical cover: equatorial belt and storm belts cloudy, subtropical deserts clear.
    cover = 0.55 * np.exp(-(((lat - 6) / 9) ** 2)) + 0.75 * storm - 0.85 * np.exp(-(((np.abs(lat) - 24) / 11) ** 2))
    cloud = np.clip((density + cover - 0.30) / 2.0, 0, 1)
    cloud *= np.clip((76 - np.abs(lat)) / 14, 0, 1)  # the projection pinches the poles
    return (cloud**0.8 * 255).astype(np.uint8)


def sea():
    img = Image.new("L", (W * 2, H * 2), 255)
    draw = ImageDraw.Draw(img)
    with open(f"{RAW}/ne/ne_50m_land.geojson") as f:
        land = json.load(f)
    for feature in land["features"]:
        geom = feature["geometry"]
        for poly in geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]:
            for k, ring in enumerate(poly):
                draw.polygon([((p[0] + 180) / 360 * W * 2, (90 - p[1]) / 180 * H * 2) for p in ring], fill=255 if k else 0)
    return np.asarray(img.resize((W, H), Image.BOX))


if __name__ == "__main__":
    path = os.path.join(OUT, "sky.webp")
    Image.fromarray(np.concatenate([clouds(), sea()])).save(path, "WEBP", quality=82, method=5)
    print(f"sky.webp: {os.path.getsize(path) / 1e3:.0f} KB")
