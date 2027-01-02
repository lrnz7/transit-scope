import hashlib
import json
from collections import Counter, defaultdict
from functools import cache
from math import isfinite
from pathlib import Path

import shapely as sh
from shapely.geometry import shape

from isochrone import graph, segments, shortest, zone
from walk_network import CACHE, DATA, MAX_SNAP, METRIC, bounds

STOPS = DATA / "tj-stops.geojson"
RETAINED = json.loads(Path(__file__).with_name("tj-retained-clusters.json").read_bytes())
PILOT = CACHE / "tj-isochrones-pilot.geojson"
FULL = DATA / "tj-isochrones.geojson"
MIN_HOLE_AREA = 2500
HUBS = ("H00030P", "H00047P", "B00232P")
RADII = (800, 1000, 1200)
ATTRIBUTION = "© OpenStreetMap contributors, ODbL 1.0, via Geofabrik"


def regional_routes(groups):
    return {route for stops in groups.values() for stop in stops
            if stop["properties"]["boardable_tiers"] == ["transjabodetabek"]
            for route in stop["properties"]["boardable_routes"]}


def load_stops():
    raw = STOPS.read_bytes()
    groups = defaultdict(list)
    seen = set()
    for f in json.loads(raw)["features"]:
        p = f["properties"]
        sid = p["stop_id"]
        if sid in seen or p["cluster_id"] != (p["parent_station"] or sid):
            raise ValueError(f"Invalid stop or cluster: {sid}")
        seen.add(sid)
        if p["is_boardable"] and p["boardable_routes"]:
            groups[p["cluster_id"]].append(f)
    return groups, hashlib.sha256(raw).hexdigest()


@cache
def window_bounds():
    return bounds()


def covered(x, y):
    west, south, east, north = window_bounds()
    return west <= x - .0255 and x + .0255 <= east and south <= y - .0255 and y + .0255 <= north


def classify(props, regional):
    verified = {p["facility_verified_brt"] and p["facility_weight"] == 1 for p in props}
    if len(verified) != 1:
        raise ValueError("Inconsistent BRT status")
    board = regional.intersection(r for p in props for r in p["boardable_routes"])
    return verified.pop(), board


def select_hubs(groups, mode):
    if mode == "pilot":
        return HUBS
    if mode != "full":
        raise ValueError(f"Unknown mode: {mode}")
    regional = regional_routes(groups)
    brt, outside = [], []
    for key, stops in groups.items():
        verified, board = classify([f["properties"] for f in stops], regional)
        if verified:
            brt.append(key)
        elif len(board) >= 2:
            outside.append(key)
        elif key in RETAINED:
            if (len(stops) != 1 or stops[0]["properties"]["stop_id"] != key
                    or stops[0]["geometry"]["coordinates"] != RETAINED[key]):
                raise ValueError(f"Retained TJ stop changed: {key}")
            outside.append(key)
    if not brt and not outside:
        raise ValueError("No eligible TJ clusters")
    return sorted(brt + outside)


def audit(groups):
    regional = regional_routes(groups)
    counts = Counter()
    for key, stops in groups.items():
        props = [f["properties"] for f in stops]
        verified, board = classify(props, regional)
        counts["stops"] += len(stops)
        if verified:
            counts["brt"] += 1
            counts["brt_incomplete_window"] += not all(covered(*f["geometry"]["coordinates"]) for f in stops)
            counts["brt_stops"] += len(stops)
            corridors = {c for p in props for c in p["brt_main_corridors"]}
            counts["multi_corridor"] += len(corridors) >= 2
            continue
        served = regional.intersection(r for p in props for r in p["served_routes"])
        if served:
            counts["outside_stops"] += sum(bool(regional.intersection(p["served_routes"])) for p in props)
            counts["outside"] += 1
            counts["served_2+"] += len(served) >= 2
            counts["boardable_2+"] += len(board) >= 2
            counts["boardable_3+"] += len(board) >= 3
            complete = all(covered(*f["geometry"]["coordinates"]) for f in stops)
            counts["incomplete_window"] += not complete
            counts["hub_incomplete_window"] += not complete and len(board) >= 2
            if len(served) >= 2:
                print(key, props[0]["stop_name"], "boardable:", *sorted(board))
    return dict(clusters=len(groups), **counts)


def platform_zones(xy, ways, barriers, rivers):
    origin = METRIC.transform(*xy)
    coords, adj, snap = graph(ways, origin, barriers)
    if snap > MAX_SNAP or (snap and barriers.query(
            sh.LineString([origin, coords[-1]]), predicate="intersects").size):
        raise ValueError("Unsafe snap")
    distances = shortest(adj)
    rings = {}
    previous = None
    for radius in RADII:
        previous = zone(segments(coords, adj, distances, radius), previous,
                        rivers=rivers, radius=radius)
        rings[radius] = previous
    return rings


def hole_area(ring):
    area = sh.transform(sh.Polygon(ring), METRIC.transform, interleaved=False).area
    return round(area, 6)


def clean_holes(geometry):
    parts = []
    for part in sh.get_parts(geometry):
        holes = [ring for ring in part.interiors if hole_area(ring) >= MIN_HOLE_AREA]
        parts.append(sh.Polygon(part.exterior, holes))
    if geometry.geom_type == "Polygon":
        return parts[0]
    return sh.MultiPolygon(parts)


def dissolve(key, platforms):
    ids = sorted(platforms)
    features = []
    previous = None
    for radius in sorted(RADII):
        parts = [platforms[i][radius] for i in ids]
        if previous is not None:
            parts.append(previous)
        merged = sh.union_all(parts, grid_size=.00001)
        geometry = json.loads(sh.to_geojson(sh.orient_polygons(clean_holes(merged))),
                              parse_float=lambda x: round(float(x), 5))
        previous = shape(geometry)
        features.append({"type": "Feature", "geometry": geometry, "properties": {
            "cluster_id": key, "stop_ids": ids, "ringMeters": radius, "estimate_mode": "network"
        }})
    return features


def accessible(rings, point, distance_m, radius):
    if radius not in RADII:
        raise ValueError("Unknown TJ threshold")
    if rings is None:
        return isfinite(distance_m) and 0 <= distance_m <= radius + 1e-8
    return rings[radius].covers(point)


def polygon(geometry):
    if geometry["type"] not in ("Polygon", "MultiPolygon"):
        raise ValueError("Expected polygon")
    parts = geometry["coordinates"]
    if not isinstance(parts, list) or not parts:
        raise ValueError("Missing coordinates")
    for part in (parts if geometry["type"] == "MultiPolygon" else [parts]):
        if not isinstance(part, list) or not part:
            raise ValueError("Empty part")
        for ring in part:
            if len(ring) < 4 or ring[0] != ring[-1]:
                raise ValueError("Open or short ring")
            for x, y in ring:
                if not (106.2 <= x <= 107.35 and -6.95 <= y <= -5.85
                        and round(x, 5) == x and round(y, 5) == y):
                    raise ValueError("Invalid TJ coordinate")
    poly = shape(geometry)
    if not poly.is_valid or poly.is_empty or poly.area <= 0:
        raise ValueError("Invalid polygon")
    if any(hole_area(r) < MIN_HOLE_AREA for part in sh.get_parts(poly) for r in part.interiors):
        raise ValueError("Unfiltered TJ hole")
    return poly


def validate_rings(key, rings):
    if rings.keys() != set(RADII) or not all(
            rings[b].covers(rings[a]) or rings[a].difference(rings[b]).area <= 1e-9
            for a, b in zip(RADII, RADII[1:])):
        raise ValueError(f"Incomplete or non-nested zones: {key}")


def validate(data, groups, digest, mode="pilot"):
    allowed = set(select_hubs(groups, mode))
    if (data["type"] != "FeatureCollection" or data["stops_sha256"] != digest
            or data["attribution"] != ATTRIBUTION or not isinstance(data["snapshot"], str)
            or not data["snapshot"].strip() or not isinstance(data["features"], list)
            or not data["features"]):
        raise ValueError("Invalid or stale TJ collection")
    index = defaultdict(dict)
    for feature in data["features"]:
        p = feature["properties"]
        key, radius = p["cluster_id"], p["ringMeters"]
        if (feature["type"] != "Feature" or key not in allowed or key not in groups
                or p["estimate_mode"] != "network" or type(radius) is not int
                or radius not in RADII or radius in index[key]
                or p["stop_ids"] != sorted(f["properties"]["stop_id"] for f in groups[key])):
            raise ValueError(f"Invalid TJ feature: {key} {radius}")
        index[key][radius] = polygon(feature["geometry"])
    skipped = data.get("skipped_euclidean", {})
    if not isinstance(skipped, dict) or any(
            k not in allowed or k in index or not isinstance(v, str) or not v.strip()
            for k, v in skipped.items()):
        raise ValueError("Invalid skipped_euclidean metadata")
    if mode == "full" and (index.keys() | skipped.keys()) != allowed:
        raise ValueError("Incomplete full TJ collection")
    for key, rings in index.items():
        validate_rings(key, rings)
    return dict(index)
