import argparse
import gzip
import json
from itertools import groupby
from math import pi
from pathlib import Path

from shapely import LineString, MultiLineString, line_merge

METERS_PER_DEGREE = pi * 6371008.8 / 180


def build(data, tolerance=1.3):
    if data.get("remark") or not data.get("elements"):
        raise ValueError("Incomplete Overpass response")
    classes = {"primary": [], "trunk": []}
    seen = set()
    for way in sorted(data["elements"], key=lambda item: item["id"]):
        highway = way["tags"]["highway"]
        if (way["type"] != "way" or way["id"] in seen or highway not in classes
                or way["tags"].get("area") == "yes"):
            raise ValueError(f"Unexpected way {way['id']}")
        seen.add(way["id"])
        points = [(p["lon"], p["lat"]) for p in way["geometry"]]
        if len(set(points)) < 2 or len(points) != len(way["nodes"]):
            raise ValueError(f"Incomplete geometry {way['id']}")
        classes[highway].append(points)

    features = []
    for highway, ways in classes.items():
        if not ways:
            continue
        merged = line_merge(MultiLineString(ways))
        parts = []
        for line in ([merged] if isinstance(merged, LineString) else merged.geoms):
            simple = line.simplify(tolerance / METERS_PER_DEGREE, preserve_topology=line.is_closed)
            rounded = [(round(x, 5), round(y, 5)) for x, y in simple.coords]
            part = [point for point, _ in groupby(rounded)]
            if len(part) < 2:
                raise ValueError(f"Collapsed {highway} near {rounded[0]}")
            parts.append(part)
        features.append({"type": "Feature", "properties": {"id": highway, "highway": highway},
                         "geometry": {"type": "MultiLineString", "coordinates": sorted(parts)}})
    return (json.dumps({"type": "FeatureCollection", "features": features},
                       separators=(",", ":"), allow_nan=False) + "\n").encode()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    raw = args.source.read_bytes()
    if raw.startswith(b"\x1f\x8b"):
        raw = gzip.decompress(raw)
    args.output.write_bytes(build(json.loads(raw)))
