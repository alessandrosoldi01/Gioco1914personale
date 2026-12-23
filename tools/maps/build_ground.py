"""Generated 1914 ground for the Isonzo: three archives (z8-13), no modern imagery.

Relief drives everything: rivers come from flow accumulation, woods, meadows, rock and
fields from height, slope and distance to water. Noise is keyed on world coordinates,
so every zoom level shows the same fields and woods.
"""
import heapq
import json
import math
import os
import sys

import numba as nb
import numpy as np
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates

from build_relief import fine_mosaic
from common import RAW, TILE, cut, lats, lons, tile_range, write_pmtiles

REGION = (12.35, 45.35, 14.45, 46.8)
ISONZO = (13.2, 45.72, 13.88, 46.42)
VALLEY = (13.52, 46.10, 13.80, 46.35)
FOUNDED_LATER = {"Nova Gorica"}  # built after 1947


@nb.njit(cache=True)
def flow_accumulation(h):
    """Priority flood from the edges: returns drained cell count for each cell."""
    ny, nx = h.shape
    parent = np.full(ny * nx, -1, np.int64)
    done = np.zeros(ny * nx, np.bool_)
    order = np.empty(ny * nx, np.int64)
    heap = [(np.float32(0), np.int64(0))]
    heap.pop()
    for i in range(ny):
        for j in range(nx):
            if i in (0, ny - 1) or j in (0, nx - 1) or h[i, j] <= 0:
                k = i * nx + j
                done[k] = True
                if i in (0, ny - 1) or j in (0, nx - 1) or h[i - 1, j] > 0 or h[i + 1, j] > 0 or h[i, j - 1] > 0 or h[i, j + 1] > 0:
                    heapq.heappush(heap, (h[i, j], np.int64(k)))
    n = 0
    while heap:
        level, k = heapq.heappop(heap)
        order[n] = k
        n += 1
        i, j = k // nx, k % nx
        for di in (-1, 0, 1):
            for dj in (-1, 0, 1):
                a, b = i + di, j + dj
                if a < 0 or b < 0 or a >= ny or b >= nx:
                    continue
                m = a * nx + b
                if not done[m]:
                    done[m] = True
                    parent[m] = k
                    heapq.heappush(heap, (max(level, h[a, b]), np.int64(m)))
    acc = np.ones(ny * nx, np.float32)
    for q in range(n - 1, -1, -1):
        k = order[q]
        if parent[k] >= 0:
            acc[parent[k]] += acc[k]
    return acc.reshape(ny, nx)


@nb.njit
def _hash(x, y, seed):
    v = (x * 374761393 + y * 668265263 + seed * 2147483647) & 0xFFFFFFFF
    v = ((v ^ (v >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((v ^ (v >> 16)) & 0xFFFFFF) / 16777216.0


@nb.njit(parallel=True, cache=True)
def noise(xs, ys, cell, seed):
    """Smooth value noise in 0..1, coordinates and cell in metres."""
    out = np.empty((ys.size, xs.size), np.float32)
    for r in nb.prange(ys.size):
        fy = ys[r] / cell
        iy = int(math.floor(fy))
        ty = fy - iy
        ty = ty * ty * (3 - 2 * ty)
        for c in range(xs.size):
            fx = xs[c] / cell
            ix = int(math.floor(fx))
            tx = fx - ix
            tx = tx * tx * (3 - 2 * tx)
            a = _hash(ix, iy, seed) * (1 - tx) + _hash(ix + 1, iy, seed) * tx
            b = _hash(ix, iy + 1, seed) * (1 - tx) + _hash(ix + 1, iy + 1, seed) * tx
            out[r, c] = a * (1 - ty) + b * ty
    return out


@nb.njit(parallel=True, cache=True)
def parcels(xs, ys, warp, size, seed):
    """Narrow strip fields grouped in blocks that share an orientation. Returns id, edge."""
    ident = np.empty((ys.size, xs.size), np.float32)
    edge = np.empty((ys.size, xs.size), np.float32)
    for r in nb.prange(ys.size):
        for c in range(xs.size):
            x = xs[c] + warp[r, c] * 260
            y = ys[r] - warp[r, c] * 210
            bx, by = int(math.floor(x / size)), int(math.floor(y / size))
            best, second, mx, my = 1e18, 1e18, 0, 0
            for i in range(bx - 1, bx + 2):
                for j in range(by - 1, by + 2):
                    d = (x - (i + _hash(i, j, seed)) * size) ** 2 + (y - (j + _hash(i, j, seed + 1)) * size) ** 2
                    if d < best:
                        second, best, mx, my = best, d, i, j
                    elif d < second:
                        second = d
            angle = _hash(mx, my, seed + 2) * math.pi
            u = x * math.cos(angle) + y * math.sin(angle)
            v = -x * math.sin(angle) + y * math.cos(angle)
            su, sv = size * 0.13, size * 0.42
            pu, pv = int(math.floor(u / su)), int(math.floor(v / sv))
            ident[r, c] = _hash(pu * 7 + mx * 131, pv * 13 + my * 197, seed + 3)
            inner = min(u / su - pu, pu + 1 - u / su) * su
            edge[r, c] = min(inner, (math.sqrt(second) - math.sqrt(best)) * 0.5)
    return ident, edge


def smooth(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(base, color, amount):
    return base + (np.asarray(color, np.float32) - base) * amount[..., None]


def rivers():
    cache = f"{RAW}/flow.npz"
    if os.path.exists(cache):
        f = np.load(cache)
        return f["dem"], f["dist"], f["size"]
    dem = fine_mosaic()[::2, ::2]  # about 60 m
    acc = flow_accumulation(dem.astype(np.float32))
    cell = (111320 / 1800) * (111320 / 1800 * math.cos(math.radians(46))) / 1e6
    area = acc * cell  # square kilometres drained
    channel = (area > 6) & (dem > 0.3)
    dist, idx = distance_transform_edt(~channel, sampling=(61.8, 43.0), return_indices=True)
    size = area[idx[0], idx[1]]
    np.savez(cache, dem=dem, dist=dist.astype(np.float32), size=size.astype(np.float32))
    return dem, dist.astype(np.float32), size.astype(np.float32)


def towns(w, s, e, n):
    """Real settlements (GeoNames) as lon, lat, radius in metres. Sizes shrunk to 1914."""
    with open(f"{RAW}/geo/cities500.json") as f:
        cities = json.load(f).values()
    return [
        (c["longitude"], c["latitude"], min(1100.0, 95 + 5.2 * math.sqrt(max(c["population"], 60))))
        for c in cities
        if w < c["longitude"] < e and s < c["latitude"] < n and c["name"] not in FOUNDED_LATER
    ]


@nb.njit(parallel=True, cache=True)
def houses(xs, ys, tx, ty, tr, pixel):
    """Built ground 0..1, roof tone 0..1 and roof side, for small houses packed along lanes."""
    out = np.zeros((ys.size, xs.size, 3), np.float32)
    lot = max(17.0, pixel * 1.25)
    for r in nb.prange(ys.size):
        for c in range(xs.size):
            for t in range(tx.size):
                dx, dy = xs[c] - tx[t], ys[r] - ty[t]
                reach = tr[t] * 1.7
                if abs(dx) > reach or abs(dy) > reach:
                    continue
                turn = _hash(t, 3, 21) * math.pi
                u = dx * math.cos(turn) + dy * math.sin(turn)
                v = -dx * math.sin(turn) + dy * math.cos(turn)
                # Villages grow along the road: longer than wide, with ragged edges.
                wave = 0.75 + 0.5 * _hash(int(math.floor(math.atan2(v, u) * 4)), t, 22)
                d = math.sqrt((u / 1.35) ** 2 + (v * 1.25) ** 2) / (tr[t] * wave)
                if d > 1:
                    continue
                street = min(abs(v), abs(u - tr[t] * 0.18), abs(v - tr[t] * 0.5) + 2)
                iu, iv = int(math.floor(u / lot)), int(math.floor(v / lot))
                fu, fv = u / lot - iu, v / lot - iv
                full = _hash(iu, iv, 23 + t) < 0.92 - 0.75 * d
                inside = 0.12 < fu < 0.92 and 0.14 < fv < 0.90
                out[r, c, 0] = max(out[r, c, 0], 1 - d * d)
                if street < max(3.5, pixel * 0.5):
                    out[r, c, 1] = -1
                elif full and inside:
                    out[r, c, 1] = 0.25 + 0.75 * _hash(iu, iv, 24 + t)
                    out[r, c, 2] = 1.0 if fv > 0.5 else -1.0
    return out


def paint(fine, flow, x0, y0, nx, ny, z):
    lon, lat = lons(x0, nx, z), lats(y0, ny, z)
    k = math.cos(math.radians(46))
    xs, ys = lon * 111320 * k, lat * 111320
    pixel = 360 / 2**z / TILE * 111320 * k
    rows, cols = (47 - lat) * 3600 - 0.5, (lon - 12) * 3600 - 0.5
    grid = np.meshgrid(rows, cols, indexing="ij")
    h = map_coordinates(fine, grid, order=1, mode="nearest").astype(np.float32)
    h = gaussian_filter(h, {12: 1.4, 13: 2.8}.get(z, 0.6))
    gy, gx = np.gradient(h, pixel)
    slope = np.hypot(gx, gy)
    dem, dist, size = flow
    half = np.meshgrid((47 - lat) * 1800 - 0.5, (lon - 12) * 1800 - 0.5, indexing="ij")
    dist = map_coordinates(dist, half, order=1, mode="nearest")
    size = map_coordinates(size, half, order=0, mode="nearest")
    dist = gaussian_filter(dist, max(0.6, 45 / pixel))

    def n(cell, seed):
        return noise(xs, ys, cell, seed) if cell > pixel * 1.5 else np.full(h.shape, 0.5, np.float32)

    broad = n(5200, 1) * 0.6 + n(1900, 2) * 0.4
    medium = n(620, 3) * 0.6 + n(240, 4) * 0.4
    fine_n = n(90, 5) * 0.55 + n(38, 6) * 0.45

    crown = n(21, 8) * 0.6 + n(10.5, 9) * 0.4  # single tree tops, closest level only

    # Fields: hay, stubble, maize, ploughed earth, vines.
    ident, edge = parcels(xs, ys, n(900, 7) - 0.5, 760.0, 11)
    palette = np.array(
        [[122, 128, 74], [150, 142, 88], [98, 116, 62], [168, 153, 101], [86, 106, 60], [134, 116, 80], [110, 126, 70]],
        np.float32,
    )
    rgb = palette[(ident * len(palette)).astype(int)]
    rgb = rgb * (0.9 + 0.2 * broad + 0.10 * (fine_n - 0.5))[..., None]
    hedge = 1 - smooth(5, 16, edge)
    if pixel < 40:
        rgb = mix(rgb, [62, 80, 44], hedge * 0.55 * (medium > 0.35))

    # Pasture replaces fields as the ground steepens; upland pasture is drier.
    meadow = np.empty_like(rgb)
    meadow[:] = [112, 124, 72]
    meadow = mix(meadow, [148, 142, 94], smooth(1000, 2000, h))
    meadow *= (0.88 + 0.24 * medium)[..., None]
    rgb = rgb + (meadow - rgb) * smooth(0.07, 0.16, slope + 0.05 * (medium - 0.5))[..., None]

    # Karst plateau: thin grass over limestone.
    drift = 0.16 * (broad - 0.5) + 0.05 * (medium - 0.5)
    karst = smooth(13.49, 13.60, lon[None, :] + drift) * (1 - smooth(45.84, 45.96, lat[:, None] + drift))
    karst = karst.astype(np.float32) * smooth(25, 110, h)
    rgb = mix(rgb, [146, 142, 116], karst * (0.25 + 0.5 * medium))

    # Woods: on slopes, below the tree line, thinned by clearings.
    treeline = 1650 + 220 * (broad - 0.5)
    wood = smooth(0.12, 0.30, slope + 0.55 * (medium - 0.5) + 0.25 * (broad - 0.5))
    wood *= 1 - smooth(treeline - 180, treeline + 60, h + 260 * (fine_n - 0.5))
    wood *= 1 - 0.45 * karst
    copse = smooth(0.70, 0.76, medium) * (h > 4) * 0.85
    wood = np.maximum(wood, copse * (1 - smooth(0.10, 0.2, slope)))
    wood = smooth(0.35, 0.62, wood + 0.35 * (fine_n - 0.5))
    tree = np.empty_like(rgb)
    tree[:] = [58, 76, 42]
    tree = mix(tree, [40, 60, 44], smooth(700, 1300, h))
    tree *= (0.50 + 0.56 * fine_n + 0.44 * crown)[..., None]
    rgb = rgb + (tree - rgb) * (wood * 0.94)[..., None]

    # Bare rock and scree.
    rock = smooth(0.80, 1.15, slope + 0.35 * (medium - 0.5))
    rock = np.maximum(rock, smooth(1750, 2150, h + 500 * (medium - 0.5)) * smooth(0.25, 0.5, slope))
    stone = np.empty_like(rgb)
    stone[:] = [164, 160, 148]
    stone *= (0.65 + 0.40 * fine_n + 0.30 * crown)[..., None]
    rgb = rgb + (stone - rgb) * (rock * 0.9)[..., None]

    # Rivers: gravel bed where the plain is flat, water in the middle.
    width = 7 + 1.35 * np.sqrt(size)
    gentle = 1 - smooth(0.02, 0.12, slope)
    gravel = width * (1 + 2.6 * gentle * smooth(150, 700, size) * smooth(8, 40, h) * (0.4 + broad))
    soft = max(pixel * 0.8, 10)
    wobble = (medium - 0.5) * width * 1.2
    banks = 1 - smooth(gravel - soft, gravel + soft, dist + wobble)
    rgb = mix(rgb, [190, 186, 170], banks * 0.85 * (h > 0.3))
    strength = np.clip(width / pixel * 1.4, 0, 1)
    water = (1 - smooth(width - soft, width + soft, dist)) * strength * (h > 0.3)
    rgb = mix(rgb, [66, 116, 114], water * 0.9)

    # Towns and villages of the time: tiled roofs, lanes, gardens. No modern sprawl.
    if z >= 11:
        spots = towns(lon[0], lat[-1], lon[-1], lat[0])
        if spots:
            tx = np.array([p[0] * 111320 * k for p in spots])
            ty = np.array([p[1] * 111320 for p in spots])
            built = houses(xs, ys, tx, ty, np.array([p[2] for p in spots]), pixel)
            dry = (h > 0.3) * (1 - np.clip(water * 1.5, 0, 1))
            rgb = mix(rgb, [128, 122, 86], np.clip(built[..., 0] * 1.4, 0, 0.7) * dry)
            roof = built[..., 1]
            tone = np.empty_like(rgb)
            tone[:] = [150, 92, 66]
            tone = mix(tone, [196, 152, 116], np.clip(roof, 0, 1)) * (1 - 0.16 * built[..., 2])[..., None]
            rgb = np.where(((roof > 0) & (dry > 0.6))[..., None], tone, rgb)
            rgb = mix(rgb, [186, 174, 146], (roof < 0) * 0.75 * dry)

    # Lagoon and sea.
    sea = 1 - smooth(0.0, 0.5, gaussian_filter(h, 1.2))
    rgb = mix(rgb, [28, 62, 78], sea)

    # Light from the north-west plus soft occlusion in the valleys.
    light = np.array([-0.55, -0.55, 0.63], np.float32)
    ex = 1.5
    norm = np.sqrt((gx * ex) ** 2 + (gy * ex) ** 2 + 1)
    lit = (-gx * ex * light[0] - gy * ex * light[1] + light[2]) / norm / light[2]
    shade = np.clip(0.50 + 0.50 * lit, 0.46, 1.38)
    hollow = np.clip((gaussian_filter(h, 420 / pixel) - h) / 420, -0.4, 0.55)
    shade *= 1 - 0.30 * hollow
    shade = shade * (1 - sea) + sea
    rgb = rgb * shade[..., None]
    # Distant blue in shadow, warm in sun, as in high summer.
    rgb *= 1 + (shade - 1)[..., None] * np.array([0.05, 0.0, -0.10], np.float32)

    rgb = 255 * (np.clip(rgb, 0, 255) / 255) ** 0.86 * np.array([1.05, 1.01, 0.96], np.float32)

    w, s, e, nn = REGION if z <= 10 else ISONZO if z <= 12 else VALLEY
    f = 0.30 if z <= 10 else 0.05 if z <= 12 else 0.02
    warp = (broad - 0.5) * f * 0.8
    ax = np.minimum(lon - w, e - lon)[None, :] + warp
    ay = np.minimum(lat - s, nn - lat)[:, None] + warp
    alpha = smooth(0.02 * f, f, np.minimum(ax, ay * 1.4))
    return np.dstack([np.clip(rgb, 0, 255), alpha * 255]).astype(np.uint8)


def main(only=None):
    fine = fine_mosaic()
    flow = rivers()
    sets = {
        "ground.pmtiles": (REGION, (8, 9, 10)),
        "ground-isonzo.pmtiles": (ISONZO, (11, 12)),
        "ground-valley.pmtiles": (VALLEY, (13,)),
    }
    for name, (bounds, zooms) in sets.items():
        if only and name not in only:
            continue
        tiles = {}
        for z in zooms:
            x0, y0, x1, y1 = tile_range(bounds, z)
            img = paint(fine, flow, x0, y0, (x1 - x0) * TILE, (y1 - y0) * TILE, z)
            tiles |= cut(img, x0, y0, z, quality=78, method=4)
        write_pmtiles(name, tiles, bounds)


if __name__ == "__main__":
    main(sys.argv[1:])
