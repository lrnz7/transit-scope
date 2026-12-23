import gzip
import json
from math import isfinite
import sqlite3

import shapely as sh
from shapely.geometry import Point, shape

from isochrone import graph, local_ways
from walk_network import GRAPH, LIMITS, METRIC, OUTPUT, RINGS, SOURCE, stations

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


def validate():
    if not OUTPUT.exists():
        print("SKIP: walk-isochrones.geojson absent. Run fetch-osm-walk.py and build-walk-isochrones.py.")
        return
    raw = OUTPUT.read_bytes()
    data = json.loads(raw)
    source = stations()
    require(data["type"] == "FeatureCollection" and len(source) == 125 and
            len(data["features"]) == len(source) * 3, "Expected 125 stations and 375 zones")
    print(data.get("snapshot"), len(raw), "bytes,", len(gzip.compress(raw)), "gzip")
    features = iter(data["features"])
    flagged = []
    sparse = []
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
                if snap > 150:
                    flagged.append((key, snap))
            poly = polygon(f["geometry"])
            area = sh.transform(poly, METRIC.transform, interleaved=False).area
            require(previous is None or (poly.covers(previous) and area >= areas[-1]
                    and p["reachableNodes"] >= nodes[-1] and p["snapMeters"] == snap), (key, radius))
            previous = poly
            areas.append(area)
            nodes.append(p["reachableNodes"])
            if key == "pasar-minggu-baru":
                inside = poly.covers(Point(CONDET))
                print("Condet Utara", CONDET, key, radius, "inside:", inside)
                require(radius > 800 or not inside, "Check an actual OSM footbridge before accepting")
        if nodes[-1] < 50:
            sparse.append((key, nodes[-1]))
        if not previous.covers(Point(station["geometry"]["coordinates"])):
            outside.append(key)
        if key in ("universitas-indonesia", "tanjung-barat", "lebak-bulus", "pasar-minggu-baru"):
            print(key, "snapMeters", snap, "areas m2", list(map(round, areas)), "nodes", nodes)
    print("125 stations, 375 valid nested polygons. Snap >150 m:", flagged)
    print("Check sparse components (<50 nodes within 1200 m):", sparse)
    print("Station points outside their mapped zones:", len(outside), outside)
    print("Sukatani (Depok) is a locality, no station rings.", SUKATANI)
    if GRAPH.exists():
        db = sqlite3.connect(GRAPH)
        _, _, distance = graph(local_ways(db, *SUKATANI), METRIC.transform(*SUKATANI))
        db.close()
        print("Sukatani place node to walking edge (m)", round(distance, 2))


if __name__ == "__main__":
    validate()
