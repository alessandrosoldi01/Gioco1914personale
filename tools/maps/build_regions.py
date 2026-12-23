"""Game regions: each grows from its centre over the real terrain, inside its 1914 country, to regions.json.

Rivers and steep ground are costly to cross, so the borders between regions tend to follow them.
"""
import heapq
import json
import os

import numpy as np
import rasterio.features
import shapely
from affine import Affine
from PIL import Image, ImageDraw
from numba import njit
from shapely.geometry import box, mapping, shape
from shapely.ops import polylabel, unary_union

from build_borders import fix_isonzo, load
from common import OUT, RAW

DATA = os.path.join(os.path.dirname(__file__), "..", "..", "data", "regions.json")
DEM_WEST, DEM_NORTH, DEM_RES = -13, 64, 300
# The playing area, and cells per degree (about 3 km).
WEST, SOUTH, EAST, NORTH, RES = -11, 36, 45, 62, 40

COUNTRY = {
    "germany": ["Germany"], "austria": ["Austria - Hungary"], "france": ["France"], "uk": ["United Kingdom"],
    "russia": ["Russian Federation"], "serbia": ["Serbia"], "italy": ["Italy"], "belgium": ["Belgium"],
}  # fmt: skip
# Regions that are a country of their own on the map.
OWN_COUNTRY = {"luxembourg": "Luxembourg"}
# Extra centres for long regions, so that they reach their far ends.
EXTRA = {
    "rome": [(14.3, 41.0), (16.3, 39.3), (14.0, 37.5), (9.0, 40.0)],
    "south": [(-0.5, 44.8), (1.4, 43.6), (5.4, 43.4)],
    "england": [(-3.5, 56.5)],
    "russia": [(30.3, 59.5), (31.0, 49.5), (38.0, 48.0)],
    "hungary": [(23.5, 46.5), (17.0, 45.6)],
}


@njit
def grow(cost, allowed, rows, cols, labels, heights, widths):
    """Cheapest-path growth from all centres at once; a cell goes to whoever reaches it first."""
    height, width = cost.shape
    best = np.full((height, width), np.inf)
    queue = [(0.0, 0, 0, 0)]
    queue.pop()
    for r, c, label in zip(rows, cols, labels):
        best[r, c] = 0.0
        heapq.heappush(queue, (0.0, r, c, label))
    out = np.zeros((height, width), np.int16)
    while queue:
        d, r, c, label = heapq.heappop(queue)
        if out[r, c]:
            continue
        out[r, c] = label
        for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            y, x = r + dr, c + dc
            if not (0 <= y < height and 0 <= x < width) or out[y, x] or not allowed[label, y, x]:
                continue
            step = np.hypot(dr * heights, dc * widths[r])
            total = d + step * (cost[r, c] + cost[y, x]) / 2
            if total < best[y, x]:
                best[y, x] = total
                heapq.heappush(queue, (total, y, x, label))
    return out


def main():
    regions = json.load(open(DATA))
    countries = load()
    fix_isonzo(countries)
    land = unary_union(
        [shape(f["geometry"]) for f in json.load(open(f"{RAW}/ne/ne_10m_land.geojson"))["features"]]
    ).intersection(box(WEST, SOUTH, EAST, NORTH))

    size = ((NORTH - SOUTH) * RES, (EAST - WEST) * RES)
    grid = Affine(1 / RES, 0, WEST, 0, -1 / RES, NORTH)
    raster = lambda geoms: rasterio.features.rasterize(
        geoms, out_shape=size, transform=grid, fill=0, dtype="uint8", all_touched=False
    )
    dem = np.load(f"{RAW}/europe_dem.npy", mmap_mode="r")
    step = DEM_RES / RES
    rows = ((DEM_NORTH - NORTH) * DEM_RES + (np.arange(size[0]) + 0.5) * step).astype(int)
    cols = ((WEST - DEM_WEST) * DEM_RES + (np.arange(size[1]) + 0.5) * step).astype(int)
    height = np.asarray(dem[rows][:, cols])
    gy, gx = np.gradient(height, 2800.0)
    cost = 1 + 40 * np.hypot(gx, gy)
    rivers = [
        f["geometry"]
        for name in ("ne_10m_rivers_lake_centerlines", "ne_10m_rivers_europe")
        for f in json.load(open(f"{RAW}/ne/{name}.geojson"))["features"]
        if f["geometry"] and (f["properties"].get("scalerank") or 9) <= 8
    ]
    cost[raster([(g, 1) for g in rivers]) == 1] += 7

    masks = {}
    allowed = np.zeros((len(regions) + 1, *size), np.bool_)
    for i, region in enumerate(regions, 1):
        names = [OWN_COUNTRY[region["id"]]] if region["id"] in OWN_COUNTRY else COUNTRY[region["owner"]]
        key = tuple(names)
        if key not in masks:
            area = unary_union([countries[n] for n in names]).intersection(land)
            masks[key] = raster([(area, 1)]) == 1
        allowed[i] = masks[key]

    seeds = []
    for i, region in enumerate(regions, 1):
        for lon, lat in [(region["lon"], region["lat"]), *EXTRA.get(region["id"], [])]:
            r, c = int((NORTH - lat) * RES), int((lon - WEST) * RES)
            inside = np.argwhere(allowed[i])
            r, c = inside[np.argmin(((inside - (r, c)) ** 2).sum(1))]
            seeds.append((r, c, i))
    lat = NORTH - (np.arange(size[0]) + 0.5) / RES
    r, c, label = (np.array(v) for v in zip(*seeds))
    out = grow(cost, allowed, r, c, label, 1.0, np.cos(np.radians(lat)))

    parts = {i: [] for i in range(1, len(regions) + 1)}
    for geom, value in rasterio.features.shapes(out, mask=out > 0, connectivity=4, transform=grid):
        parts[int(value)].append(shape(geom))
    shapes = []
    for i, region in enumerate(regions, 1):
        assert parts[i], f"{region['id']} got no land"
        keep = [p for p in parts[i] if p.area > 0.02] or [max(parts[i], key=lambda p: p.area)]
        shapes.append(shapely.multipolygons(keep))
    # One simplification of the whole patchwork: neighbours keep sharing the same edge.
    shapes = shapely.coverage_simplify(np.array(shapes), 0.035)

    features = []
    for region, geom in zip(regions, shapes):
        largest = max(geom.geoms, key=lambda p: p.area)
        anchor = polylabel(largest, 0.02)
        features.append(
            {
                "type": "Feature",
                "properties": {"id": region["id"], "anchor": [round(anchor.x, 3), round(anchor.y, 3)]},
                "geometry": mapping(shapely.set_precision(geom, 1e-3)),
            }
        )
    # The edges shared by two regions: the game draws the front along them.
    for i in range(len(shapes)):
        for j in range(i + 1, len(shapes)):
            shared = shapely.line_merge(shapely.intersection(shapes[i].boundary, shapes[j].boundary, grid_size=1e-4))
            lines = [g for g in getattr(shared, "geoms", [shared]) if g.geom_type == "LineString" and g.length > 0.02]
            if lines:
                features.append(
                    {
                        "type": "Feature",
                        "properties": {"a": regions[i]["id"], "b": regions[j]["id"]},
                        "geometry": mapping(shapely.set_precision(shapely.multilinestrings(lines), 1e-3)),
                    }
                )
    edges = {frozenset((f["properties"]["a"], f["properties"]["b"])) for f in features if "a" in f["properties"]}
    links = {frozenset((r["id"], n)) for r in regions for n in r["neighbours"]}
    print("linked but not touching:", sorted("-".join(sorted(e)) for e in links - edges))
    print("touching but not linked:", sorted("-".join(sorted(e)) for e in edges - links))
    path = os.path.join(OUT, "regions.json")
    with open(path, "w") as f:
        json.dump({"type": "FeatureCollection", "features": features}, f, separators=(",", ":"))
    print(f"regions.json: {len(regions)} regions, {os.path.getsize(path) / 1e6:.2f} MB")

    rng = np.random.default_rng(4)
    colours = rng.integers(60, 230, (len(regions) + 1, 3), dtype=np.uint8)
    colours[0] = (20, 30, 40)
    picture = Image.fromarray(colours[out]).resize((size[1], int(size[0] * 1.5)))
    draw = ImageDraw.Draw(picture)
    for feature, region in zip(features, regions):
        x, y = feature["properties"]["anchor"]
        draw.text(((x - WEST) * RES - 15, (NORTH - y) * RES * 1.5), region["id"], fill="black")
    picture.save(f"{RAW}/regions.png")


if __name__ == "__main__":
    main()
