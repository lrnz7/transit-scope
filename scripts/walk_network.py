import json
import math
from pathlib import Path

from pyproj import Transformer

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "tmp/osm"
DATA = ROOT / "public/data"
OUTPUT = DATA / "walk-isochrones.geojson"
GRAPH = CACHE / "walking.sqlite"


# Jabodetabek lies in WGS 84 / UTM zone 48S (EPSG:32748). Distances, snap
# thresholds and polygon areas assume metres in this zone, with longitude first.
class Utm48South:
    def __init__(self):
        self.projection = Transformer.from_crs(4326, 32748, always_xy=True)

    def transform(self, lon, lat):
        if isinstance(lon, (float, int)):
            valid = 102 <= lon <= 108 and -80 <= lat <= 0
        else:
            valid = all(102 <= x <= 108 and -80 <= y <= 0
                        for x, y in zip(lon, lat, strict=True))
        if not valid:
            raise ValueError("Outside UTM 48S (EPSG:32748). Select a local projection before building zones.")
        return self.projection.transform(lon, lat)


METRIC = Utm48South()
WGS = Transformer.from_crs(32748, 4326, always_xy=True)
RINGS = (400, 800, 1200)
MAX_SNAP = 150
MIN_NODES = 250
MIN_AREA = 400_000
SOURCE = "OSM walking network (precomputed)"
LIMITS = "Portal atau tembok bisa menutup akses. Gang dan JPO kecil bisa belum terpetakan."
ALLOWED = {"yes", "designated", "permissive"}
ROADS = {"footway", "pedestrian", "path", "steps", "living_street", "residential",
         "unclassified", "tertiary", "secondary", "primary", "service", "cycleway",
         "tertiary_link", "secondary_link", "primary_link", "track", "road", "bridleway"}


def stations():
    features = json.loads((DATA / "stations.geojson").read_text(encoding="utf8"))["features"]
    return sorted(features, key=lambda f: f["properties"]["id"])


def bounds():
    xs, ys = zip(*(f["geometry"]["coordinates"] for f in stations()))
    dy = 3000 / 110000
    dx = dy / math.cos(math.radians(max(map(abs, ys))))
    return min(xs) - dx, min(ys) - dy, max(xs) + dx, max(ys) + dy


def restricted(tags):
    foot = tags.get("foot")
    return foot in ("no", "private", "use_sidepath") or (
        tags.get("access") in ("no", "private") and foot not in ALLOWED)


def walkable(tags):
    kind = tags.get("highway")
    if restricted(tags) or tags.get("area") == "yes":
        return False
    if kind in ("trunk", "trunk_link"):
        return tags.get("foot") in ALLOWED or any(
            tags.get(k) in ("yes", "both", "left", "right")
            for k in ("sidewalk", "sidewalk:left", "sidewalk:right", "sidewalk:both"))
    return kind in ROADS
