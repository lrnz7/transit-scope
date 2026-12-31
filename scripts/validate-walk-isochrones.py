import csv
from decimal import Decimal
import gzip
import json
from math import isfinite
import sqlite3

import shapely as sh
from shapely.geometry import Point, shape

from isochrone import graph, local_ways
from walk_network import (GRAPH, LIMITS, MAX_SNAP, METRIC, MIN_AREA, MIN_NODES, OUTPUT,
                          RINGS, ROOT, SOURCE, stations)

# The Java extract of 2026-12-22 puts the river centre at 106.85655 on this parallel.
CONDET = (106.85750, -6.264298)
SUKATANI = (106.8887432, -6.3865841)  # OSM place node 6448184045


def require(ok, message):
    if not ok:
        raise ValueError(message)


def polygon(geometry):
    kind = geometry["type"]
    require(kind in ("Polygon", "MultiPolygon"), kind)
    parts = geometry["coordinates"] if kind == "MultiPolygon" else [geometry["coordinates"]]
    for part in parts:
        require(part, "Empty polygon")
        for ring in part:
            require(len(ring) >= 4 and ring[0] == ring[-1], "Open or short ring")
            for x, y in ring:
                require(106.2 <= x <= 107.35 and -6.95 <= y <= -5.85 and
                        round(x, 5) == x and round(y, 5) == y, (x, y))
    poly = shape(geometry)
    require(poly.is_valid and poly.area > 0, sh.is_valid_reason(poly))
    return poly


def snapshot_warnings(current, baseline):
    snap = current["snapMeters"]
    if snap >= 140:
        yield f"snap {snap} m (>= 140 m)"
    if baseline is None:
        yield "no v8.4.0 baseline"
        return
    if abs(Decimal(str(snap)) - Decimal(str(baseline["snapMeters"]))) > 25:
        yield f"snap changed from {baseline['snapMeters']} to {snap} m"
    if current["fallbackSnap"] != baseline["fallbackSnap"]:
        yield f"fallbackSnap changed to {current['fallbackSnap']}"
    for field, drop in (("areaM2", 30), ("reachableNodes", 40)):
        if current[field] * 100 < baseline[field] * (100 - drop):
            yield f"{field} fell from {baseline[field]} to {current[field]} (> {drop}%)"


def validate():
    if not OUTPUT.exists():
        print("SKIP: walk-isochrones.geojson absent. Run fetch-osm-walk.py and build-walk-isochrones.py.")
        return
    raw = OUTPUT.read_bytes()
    require(len(raw) < 2_600_000, "Walking GeoJSON exceeds 2.6 MB")
    data = json.loads(raw)
    source = stations()
    with (ROOT / "tests/fixtures/walk-v8.4.0.csv").open(encoding="utf8") as file:
        baseline = {
            row["stationId"]: dict(snapMeters=float(row["snapMeters"]), fallbackSnap=bool(int(row["fallbackSnap"])),
                                   areaM2=int(row["areaM2"]), reachableNodes=int(row["reachableNodes"]))
            for row in csv.DictReader(file)
        }
    require(data["type"] == "FeatureCollection" and len(source) == 126 and
            len(data["features"]) == len(source) * 3, "Expected 126 stations and 378 zones")
    print(data.get("snapshot"), len(raw), "bytes,", len(gzip.compress(raw)), "gzip")
    fixture = json.loads((ROOT / "tests/fixtures/ciliwung-pasar-minggu.geojson").read_bytes())
    river = sh.union_all([shape(f["geometry"]) for f in fixture["features"]])
    river = sh.transform(river, METRIC.transform, interleaved=False)
    features = iter(data["features"])
    flagged = []
    sparse = []
    small = []
    fallbacks = []
    outside = []
    for station in source:
        s = station["properties"]
        key = s["id"]
        previous = None
        areas = []
        nodes = []
        for radius in RINGS:
            f = next(features)
            p = f["properties"]
            require(f["type"] == "Feature" and p["stationId"] == key and p["ringMeters"] == radius
                    and p["stationName"] == s["name"] and p["modes"] == s["modes"]
                    and p["source"] == SOURCE and p["limitations"] == LIMITS
                    and p["approxMinutes"] == radius // 80 and type(p["reachableNodes"]) is int
                    and p["reachableNodes"] >= 0 and type(p["snapMeters"]) in (float, int)
                    and isfinite(p["snapMeters"]) and p["snapMeters"] >= 0, (key, radius))
            if previous is None:
                snap = p["snapMeters"]
                fallback = p["fallbackSnap"]
                original = p.get("originalSnapMeters")
                require(type(fallback) is bool, key)
                if fallback:
                    require(type(original) in (float, int) and 0 <= original <= snap <= MAX_SNAP, key)
                    fallbacks.append(key)
                else:
                    require(original is None, key)
                if snap > MAX_SNAP:
                    flagged.append((key, snap))
            poly = polygon(f["geometry"])
            metric = sh.transform(poly, METRIC.transform, interleaved=False)
            area = metric.area
            require(p["areaM2"] == round(area) and p["fallbackSnap"] is fallback and
                    p.get("originalSnapMeters") == original, (key, radius, "snap/area metadata"))
            require(previous is None or (poly.covers(previous) and area >= areas[-1]
                    and p["reachableNodes"] >= nodes[-1] and p["snapMeters"] == snap), (key, radius))
            previous = poly
            areas.append(area)
            nodes.append(p["reachableNodes"])
            if key == "pasar-minggu-baru":
                inside = poly.covers(Point(CONDET))
                gap = metric.distance(river)
                print("Condet Utara", CONDET, key, radius, "inside:", inside,
                      "Ciliwung centreline clearance (m)", round(gap, 2))
                require(not inside and gap > 0, "Ciliwung barrier breached at Pasar Minggu Baru")
        for message in snapshot_warnings(p, baseline.get(key)):
            print(f"::warning::Walking {key} (1200 m) {message}")
        if nodes[-1] < MIN_NODES:
            sparse.append((key, nodes[-1]))
        if areas[-1] < MIN_AREA:
            small.append((key, round(areas[-1])))
        if not previous.covers(Point(station["geometry"]["coordinates"])):
            outside.append(key)
        if fallback or key in ("universitas-indonesia", "tanjung-barat", "lebak-bulus",
                               "pasar-minggu-baru", "halim", "cawang-lrt", "ciliwung",
                               "pesing", "pondok-ranji", "tenjo", "pegangsaan-dua"):
            print(key, "snapMeters", snap, "areas m2", list(map(round, areas)), "nodes", nodes)
    print("126 stations, 378 valid nested polygons. Snap >150 m:", flagged)
    print("Fallback snaps:", len(fallbacks), fallbacks)
    print("Below 250 reachable nodes:", len(sparse), sparse)
    print("Below 400000 m2:", len(small), small)
    print("Either warning:", len(set(dict(sparse)) | set(dict(small))))
    print("Station points outside their mapped zones:", len(outside), outside)
    print("Sukatani (Depok) is a locality, no station rings.", SUKATANI)
    if GRAPH.exists():
        db = sqlite3.connect(GRAPH)
        _, _, distance = graph(local_ways(db, *SUKATANI), METRIC.transform(*SUKATANI))
        db.close()
        print("Sukatani place node to walking edge (m)", round(distance, 2))


if __name__ == "__main__":
    validate()
