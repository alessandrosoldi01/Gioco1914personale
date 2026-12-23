"""1914 borders: University of Minnesota polygons, corrected on the Isonzo, to borders.json."""
import json
import math
import os
import warnings

import shapefile
from shapely import STRtree, set_precision
from shapely.geometry import LineString, MultiLineString, Point, Polygon, box, mapping, shape
from shapely.geometry.polygon import orient
from shapely.ops import linemerge, split, transform, unary_union

from common import OUT, RAW

warnings.filterwarnings("ignore")
R = 6378137

# Italian border of 1866-1915 from the Carnic crest to the lagoon of Grado.
# Hand placed from town ownership and rivers; estimated accuracy about 1 km.
# See docs/MAP.md.
ISONZO_LINE = [
    (13.30, 46.80), (13.30, 46.555), (13.305, 46.505), (13.345, 46.485), (13.39, 46.475),
    (13.425, 46.468), (13.45, 46.455), (13.433, 46.437), (13.455, 46.41), (13.475, 46.39),
    (13.462, 46.37), (13.44, 46.357), (13.415, 46.312), (13.387, 46.285), (13.395, 46.25),
    (13.42, 46.219), (13.50, 46.214), (13.54, 46.207), (13.60, 46.187), (13.65, 46.177),
    (13.659, 46.166), (13.633, 46.133), (13.60, 46.113), (13.55, 46.088), (13.51, 46.062),
    (13.492, 46.047), (13.474, 46.034), (13.462, 46.015), (13.452, 45.995), (13.442, 45.975), (13.43, 45.955),
    (13.40, 45.945), (13.37, 45.935), (13.365, 45.915), (13.34, 45.902), (13.328, 45.896),
    (13.315, 45.88), (13.305, 45.865), (13.305, 45.845), (13.31, 45.82), (13.30, 45.79),
    (13.275, 45.76), (13.26, 45.73), (13.25, 45.70), (13.25, 45.50),
]  # fmt: skip

AH, IT = "Austria - Hungary", "Italy"
CHECKS = {
    AH: [("Caporetto", 13.579, 46.247), ("Gorizia", 13.622, 45.941), ("Cormons", 13.468, 45.958),
         ("Cervignano", 13.335, 45.823), ("Visco", 13.349, 45.892), ("Medea", 13.423, 45.918),
         ("Tarvisio", 13.578, 46.505), ("Malborghetto", 13.443, 46.508), ("Dolegna", 13.482, 46.031),
         ("Strassoldo", 13.327, 45.872), ("Trieste", 13.77, 45.65), ("Tolmino", 13.733, 46.183)],
    IT: [("Cividale", 13.43, 46.093), ("Palmanova", 13.31, 45.905), ("Udine", 13.235, 46.063),
         ("Pontebba", 13.300, 46.502), ("Trivignano", 13.34, 45.944), ("San Giovanni", 13.40, 45.98),
         ("San Giorgio di Nogaro", 13.21, 45.828), ("Prepotto", 13.478, 46.046), ("Dogna", 13.315, 46.447)],
}  # fmt: skip

# Muted period map tints; every other country takes the neutral one.
TINTS = {
    IT: "#5f8f5a", AH: "#c9a23c", "Germany": "#5b6b78", "France": "#4f78b8", "United Kingdom": "#b8566a",
    "Ireland": "#b8566a", "Russian Federation": "#7d9a6a", "Finland": "#7d9a6a", "Turkey": "#a8703e",
    "United States": "#4a8a92", "Serbia": "#8d5a8f", "Montenegro": "#8a7a50", "Belgium": "#c07a3a",
    "Rumania": "#b89048", "Bulgaria": "#7a8a4a", "Greece": "#5a9ab0", "Switzerland": "#b05048",
}  # fmt: skip


def rounded(points, passes=2):
    """Chaikin corner cutting: hand-placed points become a natural curve."""
    for _ in range(passes):
        cut = [points[0]]
        for (ax, ay), (bx, by) in zip(points, points[1:]):
            cut += [(ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25), (ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75)]
        points = [*cut, points[-1]]
    return points


def lonlat(x, y):
    return (
        [math.degrees(v / R) for v in x],
        [math.degrees(2 * math.atan(math.exp(v / R)) - math.pi / 2) for v in y],
    )


def load():
    reader = shapefile.Reader(f"{RAW}/umn/Year_1914.shp", encoding="utf_8")
    out = {}
    for item in reader.iterShapeRecords():
        geom = transform(lambda x, y: lonlat(x, y), shape(item.shape.__geo_interface__)).buffer(0)
        name = item.record["NAME"]
        out[name] = out[name].union(geom) if name in out else geom
    return out


def fix_isonzo(c):
    area = box(13.0, 45.51, 13.95, 46.62)
    parts = list(split(area, LineString(rounded(ISONZO_LINE))).geoms)
    east = unary_union([p for p in parts if p.representative_point().x > 13.45])
    west = area.difference(east)
    to_ah = c[IT].intersection(east)
    to_it = c[AH].intersection(west).intersection(box(13.0, 45.5, 13.95, 46.5))
    c[AH] = c[AH].union(to_ah).difference(to_it).buffer(1e-5).buffer(-1e-5)
    c[IT] = c[IT].union(to_it).difference(to_ah).buffer(1e-5).buffer(-1e-5)


def lines(geom):
    if geom.is_empty:
        return []
    parts = geom.geoms if hasattr(geom, "geoms") else [geom]
    parts = [p for p in parts if isinstance(p, LineString)]
    merged = linemerge(MultiLineString(parts), directed=True) if parts else MultiLineString()
    return list(merged.geoms) if hasattr(merged, "geoms") else [merged]


def main():
    c = load()
    fix_isonzo(c)
    for owner, towns in CHECKS.items():
        for town, lon, lat in towns:
            assert c[owner].contains(Point(lon, lat)), f"{town} should be in {owner}"
    # A border is any polygon edge that has another country right behind it.
    polys, owners = [], []
    for name, geom in c.items():
        for poly in getattr(geom, "geoms", [geom]):
            if isinstance(poly, Polygon) and poly.area > 1e-5:
                polys.append(orient(poly))  # interior on the left of every ring
                owners.append(name)
    tree = STRtree(polys)
    near = [p.simplify(0.0008) for p in polys]
    found = {}
    for i, poly in enumerate(polys):
        reach = box(*poly.bounds).buffer(0.02)
        belts = {"tint": [], "line": []}
        for j in tree.query(poly, "dwithin", 0.006):
            if owners[j] == owners[i]:
                continue
            belt = near[j].buffer(0).intersection(reach).buffer(0.006, quad_segs=2)
            belts["tint"].append(belt)
            if owners[j] > owners[i]:  # each shared edge is drawn by one owner only
                belts["line"].append(belt)
        for kind, parts in belts.items():
            if not parts:
                continue
            belt = unary_union(parts)
            for ring in [poly.exterior, *poly.interiors]:
                cut = lines(LineString(ring.coords).intersection(belt))
                found.setdefault((owners[i], kind), []).extend(l.simplify(0.0006) for l in cut if l.length > 0.05)
    features = [(name, kind, MultiLineString(ls)) for (name, kind), ls in found.items() if ls]
    out = [
        {
            "type": "Feature",
            "properties": {"kind": kind, "color": TINTS.get(name, "#9aa39c")},
            "geometry": mapping(set_precision(g, 1e-4)),
        }
        for name, kind, g in features
    ]
    path = os.path.join(OUT, "borders.json")
    with open(path, "w") as f:
        json.dump({"type": "FeatureCollection", "features": out}, f, separators=(",", ":"))
    print(f"borders.json: {len(out)} features, {os.path.getsize(path) / 1e6:.2f} MB, all towns correct")


if __name__ == "__main__":
    main()
