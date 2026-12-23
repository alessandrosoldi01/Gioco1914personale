"""Copernicus DEM to relief.pmtiles (Europe z4-7) and relief-isonzo.pmtiles (z8-11)."""
import os
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import rasterio
from rasterio.env import Env
from scipy.ndimage import gaussian_filter, map_coordinates

from common import RAW, TILE, cut, lats, lons, terrarium, tile_range, write_pmtiles

EUROPE = (-12.0, 33.0, 46.0, 63.0)
ALPS = (12.0, 45.2, 14.8, 46.95)
ISONZO = (13.1, 45.6, 14.0, 46.55)
N = 300  # samples per degree in the Europe mosaic


def name(res, lat, lon):
    ns = f"N{lat:02d}" if lat >= 0 else f"S{-lat:02d}"
    ew = f"E{lon:03d}" if lon >= 0 else f"W{-lon:03d}"
    n = {"90m": "30", "30m": "10"}[res]
    base = f"Copernicus_DSM_COG_{n}_{ns}_00_{ew}_00_DEM"
    return f"https://copernicus-dem-{res}.s3.amazonaws.com/{base}/{base}.tif"


def coarse(cell):
    lat, lon = cell
    try:
        with rasterio.open("/vsicurl/" + name("90m", lat, lon), overview_level=1) as src:
            return cell, src.read(1, out_shape=(N, N), resampling=rasterio.enums.Resampling.average)
    except rasterio.errors.RasterioIOError as err:
        if "404" not in str(err):
            raise
        return cell, None  # open sea: the archive has no file


def europe_mosaic():
    cache = f"{RAW}/europe_dem.npy"
    if os.path.exists(cache):
        return np.load(cache)
    w, s, e, n = -13, 32, 48, 64
    mosaic = np.zeros(((n - s) * N, (e - w) * N), np.float32)
    cells = [(lat, lon) for lat in range(s, n) for lon in range(w, e)]
    with Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_MAX_RETRY="5", GDAL_HTTP_RETRY_DELAY="1"):
        with ThreadPoolExecutor(32) as pool:
            for (lat, lon), data in pool.map(coarse, cells):
                if data is not None:
                    r, c = (n - 1 - lat) * N, (lon - w) * N
                    mosaic[r : r + N, c : c + N] = data
    np.save(cache, mosaic)
    return mosaic


def fine_mosaic():
    """GLO-30 for E12-E14, N45-N46 at full resolution (3600 samples per degree)."""
    rows = []
    for lat in (46, 45):
        row = []
        for lon in (12, 13, 14):
            with rasterio.open(f"{RAW}/glo30/N{lat}E{lon}.tif") as src:
                row.append(src.read(1))
        rows.append(np.concatenate(row, 1))
    return np.concatenate(rows, 0)


def sample(dem, west, north, per_deg, bounds, z):
    x0, y0, x1, y1 = tile_range(bounds, z)
    cols = (lons(x0, (x1 - x0) * TILE, z) - west) * per_deg - 0.5
    rows = (north - lats(y0, (y1 - y0) * TILE, z)) * per_deg - 0.5
    grid = np.meshgrid(rows, cols, indexing="ij")
    return map_coordinates(dem, grid, order=1, mode="nearest"), x0, y0


def main():
    tiles = {}
    dem = europe_mosaic()
    for z in (4, 5, 6, 7):
        blur = gaussian_filter(dem, 0.5 * 2 ** (7 - z)) if z < 7 else dem
        h, x0, y0 = sample(blur, -13, 64, N, EUROPE, z)
        step = 4 * 2 ** (7 - z)  # vertical rounding, far below what is visible here
        tiles |= cut(terrarium(np.rint(h / step) * step), x0, y0, z, lossless=True, method=4, quality=60)
    write_pmtiles("relief.pmtiles", tiles, EUROPE)
    tiles = {}
    dem = fine_mosaic()
    for z, bounds in ((8, ALPS), (9, ALPS), (10, ISONZO), (11, ISONZO)):
        blur = gaussian_filter(dem, 0.45 * 2 ** (11 - z)) if z < 11 else dem
        h, x0, y0 = sample(blur, 12, 47, 3600, bounds, z)
        tiles |= cut(terrarium(h), x0, y0, z, lossless=True, method=4, quality=60)
    write_pmtiles("relief-isonzo.pmtiles", tiles, ALPS)


if __name__ == "__main__":
    main()
