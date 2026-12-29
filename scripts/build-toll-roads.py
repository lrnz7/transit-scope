import gzip
import json
import math
from collections import Counter, defaultdict
from itertools import groupby
from pathlib import Path

from shapely import LineString, Point, STRtree

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "public/data"
CHECKS = ("Gerbang Tol Kosambi 2", "Gerbang Tol Parungkuda", "Gerbang Tol Rangkasbitung",
          "Gerbang Tol Karawang Timur 1", "Ciujung")


def meters(point):
    lon, lat = point
    return lon * 111195 * math.cos(math.radians(-6.4)), lat * 111195


def line(coords):
    return LineString([meters(p) for p in coords])


def label(value):
    if isinstance(value, str):
        return " ".join(value.split()) or None
    if isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value):
        return str(value)
    return None


def clean(features):
    unique = {}
    for feature in features:
        props = feature.get("properties") or {}
        if any(props.get(k) in ("construction", "proposed") for k in ("status", "highway")):
            continue
        geometry = feature.get("geometry") or {}
        if geometry.get("type") != "LineString":
            continue
        points = [(round(x, 5), round(y, 5)) for x, y, *_ in geometry["coordinates"]]
        if not all(105 < x < 109 and -8 < y < -5 for x, y in points):
            raise ValueError("Invalid toll coordinates")
        path = tuple(p for p, _ in groupby(points))
        if len(path) < 2:
            continue
        key = min(path, path[::-1])
        identity = label(props.get("name")), label(props.get("ref"))
        if key not in unique or sum(map(bool, identity)) > sum(map(bool, unique[key])):
            unique[key] = identity
    return [(identity, path) for path, identity in unique.items()]


def connected(main, links, gates=()):
    plazas = STRtree([Point(meters(g["geometry"]["coordinates"])) for g in gates])
    roads = STRtree([line(path) for _, path in main])
    by_node = defaultdict(list)
    pending = []
    for i, (_, path) in enumerate(links):
        for p in path:
            by_node[p].append(i)
        if plazas.query(line(path), predicate="dwithin", distance=1).size or any(roads.query(Point(meters(p)), predicate="dwithin", distance=28).size
               for p in (path[0], path[-1])):
            pending.append(i)
    kept = set()
    while pending:
        i = pending.pop()
        if i in kept:
            continue
        kept.add(i)
        for p in links[i][1]:
            pending.extend(by_node.pop(p, ()))
    return [links[i] for i in sorted(kept)]


def junctions(paths):
    degree = Counter()
    for _, path in paths:
        degree.update(path)
        degree.update(path[1:-1])
    return {p for p, count in degree.items() if count > 2}


def merged(paths, protected):
    ends = defaultdict(list)
    for i, (identity, path) in enumerate(paths):
        for p in (path[0], path[-1]):
            if p not in protected:
                ends[identity, p].append(i)
    used = set()
    for i, (identity, path) in enumerate(paths):
        if i in used:
            continue
        used.add(i)
        for _ in range(2):
            while True:
                neighbor = next((j for j in ends.get((identity, path[-1]), ()) if j not in used), None)
                if neighbor is None:
                    break
                used.add(neighbor)
                tail = paths[neighbor][1]
                if tail[0] != path[-1]:
                    tail = tail[::-1]
                path += tail[1:]
            path = path[::-1]
        yield identity, path


def simplify(path, protected, tolerance):
    start = 0
    result = [path[0]]
    for i in range(1, len(path)):
        if path[i] in protected or i == len(path) - 1:
            part = path[start:i + 1]
            projected = line(part)
            original = dict(zip(projected.coords, part))
            reduced = projected.simplify(tolerance, preserve_topology=True)
            result.extend(original[p] for p in list(reduced.coords)[1:])
            start = i
    return result


def build(paths, protected, role):
    features = []
    seen = set()
    for (name, ref), path in merged(paths, protected):
        coords = simplify(path, protected, 2 if role == "main" else 2.7)
        key = min(tuple(coords), tuple(reversed(coords)))
        if key in seen:
            continue
        seen.add(key)
        props = dict(name=name, ref=ref, layer_role=role,
                     highway="motorway" if role == "main" else "motorway_link")
        if role == "main":
            props["status"] = "aktif"
        features.append(dict(type="Feature", properties=props,
                             geometry=dict(type="LineString", coordinates=coords)))
    return features


def validate(features, gates, raw=()):
    source = STRtree([line(f["geometry"]["coordinates"]) for f in raw])
    lines = []
    for feature in features:
        geom = feature.get("geometry") or {}
        if geom.get("type") != "LineString" or len(set(map(tuple, geom["coordinates"]))) < 2:
            raise ValueError("Invalid output geometry")
        lines.append(line(geom["coordinates"]))
    index = STRtree(lines)
    if len(gates) != 280:
        raise ValueError("Expected 280 toll access points")
    distances = defaultdict(list)
    for gate in gates:
        point = Point(meters(gate["geometry"]["coordinates"]))
        distance = point.distance(lines[index.nearest(point)])
        if len(source):
            original = point.distance(source.geometries[source.nearest(point)])
            if distance - original > 5:
                raise ValueError(f"{gate['properties']['name']} regressed from {original:.2f} to {distance:.2f} m")
        distances[gate["properties"]["name"]].append(distance)
    for name in CHECKS:
        if not distances[name]:
            raise ValueError(f"Missing gate {name}")
        print(name, [round(d, 2) for d in distances[name]])
    worst = max((d, str(name)) for name, values in distances.items() for d in values)
    print("Max (m)", worst)
    if worst[0] > 60:
        raise ValueError("Gate outside 60 m")


def stats(name, content, features):
    print(name, "KiB %.2f gzip %.2f" % (len(content)/1024, len(gzip.compress(content, mtime=0))/1024),
          "features", len(features), "vertices", sum(len(f["geometry"]["coordinates"]) for f in features))


def read(source):
    content = (ROOT / "tmp" / f"toll-roads-{source}-raw.geojson").read_bytes()
    features = json.loads(content.decode("utf-8-sig"))["features"]
    stats(source, content, features)
    return features


def main():
    active, ramps = read("active"), read("links")
    gates = json.loads((DATA / "toll-gates.geojson").read_bytes())["features"]
    roads = clean(active)
    links = connected(roads, clean(ramps), gates)
    protected = junctions(roads + links)
    outputs = {"toll-roads": build(roads, protected, "main"),
               "toll-road-links": build(links, protected, "link")}
    if not all(outputs.values()):
        raise ValueError("Empty toll network")
    validate(outputs["toll-roads"] + outputs["toll-road-links"], gates, active + ramps)
    for name, features in outputs.items():
        obj = dict(type="FeatureCollection", attribution="© OpenStreetMap contributors, ODbL",
                   features=features)
        content = (json.dumps(obj, separators=(",", ":"), ensure_ascii=False, allow_nan=False) + "\n").encode()
        stats(name, content, features)
        (DATA / f"{name}.geojson").write_bytes(content)


if __name__ == "__main__":
    main()
