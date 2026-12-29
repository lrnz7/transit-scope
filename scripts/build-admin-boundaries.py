import argparse
import gzip
import hashlib
import json
from pathlib import Path
import subprocess

import shapely as shp
from shapely.geometry import mapping

HERE = Path(__file__).resolve().parent
NAMES = {int(k): v for k, v in json.loads((HERE / "admin-name-overrides.json").read_bytes()).items()}
MANIFEST = {e["id"]: e for e in json.loads((HERE / "dataset-manifest.json").read_bytes())}
MARGIN = 0.04
TOLERANCE = 5 / 111320


def bounds(margin):
    south, west, north, east = MANIFEST["arterial-roads"]["bbox"]
    return shp.box(*(round(v, 7) for v in (west-margin, south-margin, east+margin, north+margin)))


def assemble(relation):
    ways = {"outer": [], "inner": []}
    seen = set()
    for member in relation["members"]:
        role = member["role"]
        if role in ("admin_centre", "label", "subarea"):
            continue
        if role not in ways or member["type"] != "way" or member["ref"] in seen:
            raise ValueError(f"Unexpected member {member['ref']}")
        seen.add(member["ref"])
        points = member.get("geometry", [])
        if len(points) < 2 or not all(points):
            raise ValueError(f"Incomplete way {member['ref']}")
        ways[role].append([(p["lon"], p["lat"]) for p in points])

    def rings(parts):
        merged = shp.line_merge(shp.MultiLineString(sorted(parts)))
        for line in shp.get_parts(merged):
            if not line.is_ring:
                raise ValueError(f"Broken ring {relation['id']}")
            yield shp.Polygon(line)

    shells = list(rings(ways["outer"]))
    holes = [[] for _ in shells]
    for hole in rings(ways["inner"]):
        parents = [i for i, shell in enumerate(shells) if shell.contains(hole)]
        if not parents:
            raise ValueError(f"Orphan hole {relation['id']}")
        holes[min(parents, key=lambda i: shells[i].area)].append(hole.exterior)
    result = shp.MultiPolygon([shp.Polygon(shell.exterior, inner) for shell, inner in zip(shells, holes)])
    if result.is_empty or not result.is_valid:
        raise ValueError(f"Invalid relation {relation['id']}: {shp.is_valid_reason(result)}")
    return result


def regions(data):
    if data.get("remark"):
        raise ValueError("Partial Overpass response")
    clipped = {}
    clip = bounds(MARGIN)
    for relation in data["elements"]:
        key, tags = relation["id"], relation["tags"]
        if tags["admin_level"] == "6":
            continue
        if relation["type"] != "relation" or key in clipped or key not in NAMES:
            raise ValueError(f"Unexpected relation {key}")
        level = "4" if NAMES[key]["type"] == "province" else "5"
        if tags["admin_level"] != level or tags["name"] != NAMES[key]["name"]:
            raise ValueError(f"Check override {key}")
        geom = assemble(relation).intersection(clip)
        if geom.is_empty or geom.geom_type not in ("Polygon", "MultiPolygon"):
            raise ValueError(f"Missing polygon {key}")
        clipped[key] = geom
    if clipped.keys() != NAMES.keys():
        raise ValueError("Missing relations")
    selected = {}
    for key in sorted(clipped):
        province = NAMES[key].get("province_id")
        if province:
            if not clipped[province].covers(clipped[key]):
                raise ValueError(f"Wrong province {key}")
            selected[key] = clipped[key]
    return selected


def simplify(geometries):
    if not shp.coverage_is_valid(geometries):
        raise ValueError("Overlapping or mismatched boundaries")
    simple = shp.coverage_simplify(geometries, TOLERANCE, simplify_boundary=False)
    if not shp.coverage_union_all(simple).equals(shp.coverage_union_all(geometries)):
        raise ValueError("Changed coverage")
    rounded = shp.set_precision(simple, 1e-7, mode="pointwise")
    if not shp.is_valid(rounded).all() or not shp.coverage_is_valid(rounded):
        raise ValueError("Invalid output coverage")
    for before, after in zip(geometries, rounded):
        if (shp.get_num_geometries(before) != shp.get_num_geometries(after)
                or shp.get_num_interior_rings(shp.get_parts(before)).sum()
                != shp.get_num_interior_rings(shp.get_parts(after)).sum()):
            raise ValueError("Lost island or hole")
    return shp.orient_polygons(rounded)


def encode(selected, snapshot):
    features = []
    for key, geom in zip(selected, simplify(list(selected.values()))):
        name = NAMES[key]
        province = name["province_id"]
        props = dict(osm_id=key, label=name["label"], type=name["type"],
                     province_id=province, province=NAMES[province]["label"])
        features.append(dict(type="Feature", properties=props, geometry=mapping(geom)))
    payload = dict(snapshot=snapshot, features=features)
    return subprocess.check_output(["node", HERE / "encode-admin.mjs"],
                                   input=json.dumps(payload, allow_nan=False).encode())


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    raw = args.source.read_bytes()
    if raw.startswith(b"\x1f\x8b"):
        raw = gzip.decompress(raw)
    source = json.loads(raw)
    entry = MANIFEST["admin-boundaries"]
    if (hashlib.sha256(raw).hexdigest() != entry["sourceSha256"]
            or source["osm3s"]["timestamp_osm_base"] != entry["osm_source_date"]):
        raise ValueError("Check Overpass snapshot and sourceSha256")
    args.output.write_bytes(encode(regions(source), entry["osm_source_date"]))
    print("Skipped level 6:", sum(r["tags"]["admin_level"] == "6" for r in source["elements"]))
