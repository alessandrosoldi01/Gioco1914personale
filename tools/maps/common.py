"""Shared helpers for the map pipeline: Web Mercator tile maths and PMTiles output."""
import io
import math
import os
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image
from pmtiles.tile import Compression, TileType, zxy_to_tileid
from pmtiles.writer import Writer

Image.MAX_IMAGE_PIXELS = None
TILE = 512
RAW = os.environ.get("MAP_RAW", "/tmp/map-raw")
OUT = os.path.join(os.path.dirname(__file__), "..", "..", "public", "maps")


def tile_x(lon, z):
    return (lon + 180) / 360 * 2**z


def tile_y(lat, z):
    return (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * 2**z


def lons(x0, n, z):
    """Longitude of pixel centres, x0 in tiles, n in pixels."""
    return (x0 + (np.arange(n) + 0.5) / TILE) / 2**z * 360 - 180


def lats(y0, n, z):
    t = (y0 + (np.arange(n) + 0.5) / TILE) / 2**z
    return np.degrees(np.arctan(np.sinh(math.pi * (1 - 2 * t))))


def tile_range(bounds, z):
    """Tiles touching bounds (west, south, east, north), as x0, y0, x1, y1 exclusive."""
    w, s, e, n = bounds
    top = 2**z
    return (
        max(0, int(tile_x(w, z))),
        max(0, int(tile_y(n, z))),
        min(top, int(math.ceil(tile_x(e, z)))),
        min(top, int(math.ceil(tile_y(s, z)))),
    )


def write_pmtiles(name, tiles, bounds):
    """tiles: dict (z, x, y) -> WebP bytes."""
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, name)
    zooms = [k[0] for k in tiles]
    with open(path, "wb") as f:
        w = Writer(f)
        for (z, x, y), data in sorted(tiles.items(), key=lambda kv: zxy_to_tileid(*kv[0])):
            w.write_tile(zxy_to_tileid(z, x, y), data)
        west, south, east, north = bounds
        w.finalize(
            {
                "tile_type": TileType.WEBP,
                "tile_compression": Compression.NONE,
                "min_zoom": min(zooms),
                "max_zoom": max(zooms),
                "min_lon_e7": int(west * 1e7),
                "min_lat_e7": int(south * 1e7),
                "max_lon_e7": int(east * 1e7),
                "max_lat_e7": int(north * 1e7),
                "center_zoom": min(zooms),
                "center_lon_e7": int((west + east) / 2 * 1e7),
                "center_lat_e7": int((south + north) / 2 * 1e7),
            },
            {},
        )
    print(f"{name}: {len(tiles)} tiles, {os.path.getsize(path) / 1e6:.1f} MB")


def webp(array, **options):
    buffer = io.BytesIO()
    Image.fromarray(array).save(buffer, "WEBP", **options)
    return buffer.getvalue()


def cut(array, x0, y0, z, **options):
    """Cut an array aligned to tile (x0, y0) into encoded tiles."""
    jobs = {}
    with ThreadPoolExecutor(4) as pool:
        for j in range(array.shape[0] // TILE):
            for i in range(array.shape[1] // TILE):
                part = array[j * TILE : (j + 1) * TILE, i * TILE : (i + 1) * TILE]
                if part.shape[-1] == 4 and not part[..., 3].any():
                    continue
                jobs[(z, x0 + i, y0 + j)] = pool.submit(webp, np.ascontiguousarray(part), **options)
    return {k: v.result() for k, v in jobs.items()}


def terrarium(height):
    """Encode metres (whole metres are enough for the mesh) as Terrarium RGB."""
    v = np.clip(np.rint(height), -500, 9000).astype(np.int32) + 32768
    return np.stack([v >> 8, v & 255, np.zeros_like(v)], -1).astype(np.uint8)
