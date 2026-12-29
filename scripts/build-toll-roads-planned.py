import argparse
import csv
import json
from collections import Counter
from datetime import date
from itertools import groupby
from math import cos, radians
from pathlib import Path

from shapely import LineString, STRtree

DATA = Path(__file__).resolve().parents[1] / "public/data"
SCALE = 111195
X_SCALE = SCALE * cos(radians(-6.4))
VERIFICATION = "osm_only_unverified"


def line(coords):
    return LineString([(x * X_SCALE, y * SCALE) for x, y in coords])


def simplify(coords):
    raw = line(coords)
    reduced = raw.simplify(2, preserve_topology=True)
    rounded = [(round(x / X_SCALE, 5), round(y / SCALE, 5)) for x, y in reduced.coords]
    result = [point for point, _ in groupby(rounded)]
    if len(set(result)) < 2:
        raise ValueError("Collapsed planned road")
    drift = raw.hausdorff_distance(line(result))
    if not drift <= 3:
        raise ValueError(f"Geometry drift {drift} m")
    return result, drift


def overlaps(candidate, active):
    for i in active.query(candidate, predicate="dwithin", distance=3):
        road = active.geometries[i]
        if candidate.intersection(road).length > 0 or road.buffer(3).covers(candidate):
            return True
    return False


def build(source, active, snapshot):
    index = STRtree([line(f["geometry"]["coordinates"]) for f in active])
    output, audit, seen = [], [], set()
    for feature in sorted(source, key=lambda f: f["properties"]["id"]):
        tags = feature["properties"]
        status = tags.get("highway")
        name = (tags.get("name") or "").strip() or None
        geom = feature["geometry"]
        row = {key: tags.get(key) for key in ("id", "name", "ref", "highway", "construction", "proposed",
                                              "toll", "check_date", "fixme", "opening_date")}
        row.update(osm_url="https://www.openstreetmap.org/" + tags["id"], osm_source_date=snapshot, verification_status=VERIFICATION, decision="include",
                   active_distance_m=None, drift_m=None, output_index0=None,
                   lon_start=None, lat_start=None, lon_end=None, lat_end=None)
        audit.append(row)
        if (status not in ("construction", "proposed") or tags.get(status) not in ("motorway", "motorway_link")
                or geom["type"] != "LineString"):
            row["decision"] = "skip_unsupported"
            continue
        coords = geom["coordinates"]
        row["lon_start"], row["lat_start"] = coords[0]
        row["lon_end"], row["lat_end"] = coords[-1]
        raw = line(coords)
        nearest = index.nearest(raw)
        if nearest is not None:
            row["active_distance_m"] = round(raw.distance(index.geometries[nearest]), 3)
        if tags.get("toll") == "no" or (tags.get("toll") != "yes" and "tol" not in (name or "").lower().split()):
            row["decision"] = "skip_unverified_toll"
            continue
        points, drift = simplify(coords)
        if overlaps(raw, index) or overlaps(line(points), index):
            row["decision"] = "skip_active_overlap"
            continue
        key = min(tuple(points), tuple(reversed(points)))
        if key in seen:
            row["decision"] = "skip_duplicate"
            continue
        seen.add(key)
        row.update(output_index0=len(output), drift_m=round(drift, 4))
        props = dict(name=name, ref=tags.get("ref"), status=status, osm_source_date=snapshot,
                     verification_status=VERIFICATION)
        if tags.get("check_date"):
            props["check_date"] = date.fromisoformat(tags["check_date"]).isoformat()
        output.append(dict(type="Feature", properties=props, geometry=dict(type="LineString", coordinates=points)))
    if not output:
        raise ValueError("No eligible ways")
    obj = dict(type="FeatureCollection", attribution="© OpenStreetMap contributors, ODbL",
               snapshot=snapshot, features=output)
    return (json.dumps(obj, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n").encode(), audit


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument("--date", type=date.fromisoformat)
    parser.add_argument("--audit", type=Path)
    parser.add_argument("--output", type=Path, default=DATA / "toll-roads-planned.geojson")
    args = parser.parse_args()
    raw = json.loads(args.source.read_bytes())
    active = json.loads((DATA / "toll-roads.geojson").read_bytes())
    content, rows = build(raw["features"], active["features"], args.date.isoformat() if args.date else None)
    args.output.write_bytes(content)
    if args.audit:
        with args.audit.open("w", encoding="utf8", newline="") as stream:
            writer = csv.DictWriter(stream, fieldnames=rows[0], lineterminator="\n")
            writer.writeheader()
            writer.writerows(rows)
    print(Counter(r["decision"] for r in rows), "max drift (m)", max(r["drift_m"] or 0 for r in rows))


if __name__ == "__main__":
    main()
