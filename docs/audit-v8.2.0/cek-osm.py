"""Read one Overpass export. Write candidate matches and access trails to stdout."""
import json
import runpy
import sys
from pathlib import Path

from shapely import LineString, STRtree

ROOT = Path(__file__).resolve().parents[2]
raw = json.loads(Path(sys.argv[1]).read_bytes())
if raw.get("remark") or not raw.get("elements"):
    raise ValueError(raw.get("remark") or "Respons kosong")
nodes = {e["id"]: e for e in raw["elements"] if e["type"] == "node"}
ways = [e for e in raw["elements"] if e["type"] == "way" and "highway" in e.get("tags", {})]
if not ways or any(i not in nodes for w in ways for i in w["nodes"]):
    raise ValueError("Way atau node tidak lengkap")


def line(coords):
    return LineString([(x * 110500, y * 111195) for x, y in coords])


tree = STRtree([line([(nodes[i]["lon"], nodes[i]["lat"]) for i in w["nodes"]]) for w in ways])
matches = {}
for prefix, file in [("P", "roads-planned"), ("R", "roads"), ("L", "road-links")]:
    features = json.loads((ROOT / f"public/data/toll-{file}.geojson").read_bytes())["features"]
    for i, f in enumerate(features):
        geo = line(f["geometry"]["coordinates"])
        hits = []
        for j in tree.query(geo, predicate="dwithin", distance=10):
            candidate = tree.geometries[j]
            overlap = candidate.intersection(geo.buffer(5)).length
            if overlap < min(10, candidate.length * 0.5):
                continue
            hits.append(dict(way=ways[j]["id"], tags=ways[j]["tags"], within5m=round(overlap, 1),
                             hausdorff_m=round(geo.hausdorff_distance(candidate), 2)))
        if hits or (prefix == "P" and "Sukabumi" in (f["properties"]["name"] or "")):
            matches[prefix + str(i)] = sorted(hits, key=lambda h: h["hausdorff_m"])

access = runpy.run_path(str(ROOT / "scripts/build-toll-access.py"))
_, audit = access["build"]([*nodes.values(), *ways], audit_trails=True)
print(json.dumps(dict(snapshot=raw.get("osm3s", {}).get("timestamp_osm_base"), matches=matches,
                      dual=[w["id"] for w in ways if {"construction", "proposed"} <= w["tags"].keys()],
                      candidates=[r for r in audit if r["reason"] == "candidate"]), ensure_ascii=False, indent=2))
