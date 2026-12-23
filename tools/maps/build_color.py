"""NASA Blue Marble (August) to world.pmtiles (z0-5) and europe.pmtiles (z6-7)."""
import sys
from multiprocessing import Process

import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates

from common import RAW, TILE, cut, lats, lons, tile_range, write_pmtiles

SRC = f"{RAW}/nasa/world.topo.bathy.200408.3x21600x"
EUROPE = (-12.0, 33.0, 46.0, 63.0)


def grade(rgb):
    """Lift the very dark ocean and add a little contrast on land."""
    f = rgb.astype(np.float32) / 255
    sea = np.clip((f[..., 2] - np.maximum(f[..., 0], f[..., 1] * 0.8)) * 7 - 0.15, 0, 1)[..., None]
    land = np.clip(f * 1.12, 0, 1) ** 0.9
    grey = f.mean(-1, keepdims=True)
    ocean = (grey + (f - grey) * 0.55) * np.array([0.62, 0.92, 0.92], np.float32) + 0.012
    return (np.clip(land * (1 - sea) + ocean * sea, 0, 1) * 255).astype(np.uint8)


def sample(src, west, north, step, x0, y0, nx, ny, z):
    cols = (lons(x0, nx, z) - west) / step - 0.5
    rows = (north - lats(y0, ny, z)) / step - 0.5
    grid = np.meshgrid(rows, cols, indexing="ij")
    out = np.empty((ny, nx, 3), np.uint8)
    for c in range(3):
        out[..., c] = map_coordinates(src[..., c], grid, order=1, mode="nearest")
    return grade(out)


def world():
    img = Image.open(SRC + "10800.jpg")
    tiles = {}
    for z in range(6):
        size = min(21600, max(2048, TILE * 2**z * 2))
        src = np.asarray(img.resize((size, size // 2), Image.BOX) if size < 21600 else img)
        for y in range(2**z):
            strip = sample(src, -180, 90, 360 / size, 0, y, TILE * 2**z, TILE, z)
            tiles |= cut(strip, 0, y, z, quality=80, method=4)
    write_pmtiles("world.pmtiles", tiles, (-180, -85.05, 180, 85.05))


def europe():
    # Both source squares cover 90 degrees; keep only the part around Europe.
    n = 21600 / 90
    w, s, e, nn = -16, 30, 50, 66
    left = Image.open(SRC + "21600.B1.jpg").crop((int((w + 90) * n), int((90 - nn) * n), 21600, int((90 - s) * n)))
    right = Image.open(SRC + "21600.C1.jpg").crop((0, int((90 - nn) * n), int(e * n), int((90 - s) * n)))
    src = np.concatenate([np.asarray(left), np.asarray(right)], 1)
    tiles = {}
    for z in (6, 7):
        x0, y0, x1, y1 = tile_range(EUROPE, z)
        if z == 6:
            half = np.asarray(Image.fromarray(src).resize((src.shape[1] // 2, src.shape[0] // 2), Image.BOX))
            arr = sample(half, w, nn, 2 / n, x0, y0, (x1 - x0) * TILE, (y1 - y0) * TILE, z)
        else:
            arr = sample(src, w, nn, 1 / n, x0, y0, (x1 - x0) * TILE, (y1 - y0) * TILE, z)
        tiles |= cut(arr, x0, y0, z, quality=80, method=4)
    write_pmtiles("europe.pmtiles", tiles, EUROPE)


if __name__ == "__main__":
    jobs = [Process(target=job) for job in (world, europe)]
    for job in jobs:
        job.start()
    for job in jobs:
        job.join()
    sys.exit(any(job.exitcode for job in jobs))
