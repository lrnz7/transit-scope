"""Build one station at a time, then publish a complete collection atomically."""
import gzip
import json
import sqlite3

from isochrone import build_station, local_ways
from walk_barriers import barrier_indexes
from walk_network import GRAPH, OUTPUT, bounds, stations


def rounded(value):
    if isinstance(value, list):
        return [rounded(item) for item in value]
    return round(value, 5)


def generate(db, tolerance, barriers, rivers):
    features = []
    for station in stations():
        ways = local_ways(db, *station["geometry"]["coordinates"])
        rings = list(build_station(station, ways, tolerance, barriers, rivers))
        first = rings[0]["properties"]
        if first["fallbackSnap"]:
            print("FALLBACK", first["stationId"], first["originalSnapMeters"], "->",
                  first["snapMeters"], "m", rings[-1]["properties"]["reachableNodes"], "nodes",
                  rings[-1]["properties"]["areaM2"], "m2", flush=True)
        if first["snapMeters"] > 150:
            print("CHECK SNAP", first["stationId"], first["snapMeters"], flush=True)
        for f in rings:
            geom = f["geometry"]
            geom["coordinates"] = rounded(geom["coordinates"])
        features.extend(rings)
        if len(features) % 75 == 0:
            print(len(features) // 3, "stations", flush=True)
    return features


if __name__ == "__main__":
    if not GRAPH.exists():
        raise SystemExit("Run scripts/fetch-osm-walk.py first")
    db = sqlite3.connect(GRAPH)
    bbox, timestamp = db.execute("SELECT * FROM metadata").fetchone()
    if tuple(json.loads(bbox)) != bounds():
        raise SystemExit("Station bounds changed. Re-run scripts/fetch-osm-walk.py")
    barriers, rivers = barrier_indexes(timestamp)
    for tolerance in (9, 10):
        data = {"type": "FeatureCollection", "snapshot": timestamp,
                "attribution": "© OpenStreetMap contributors, ODbL 1.0, via Geofabrik",
                "features": generate(db, tolerance, barriers, rivers)}
        raw = (json.dumps(data, separators=(",", ":"), ensure_ascii=False) + "\n").encode()
        print(tolerance, "m simplification,", len(raw), "bytes,", len(gzip.compress(raw)), "gzip")
        if len(raw) < 2_600_000:
            break
    else:
        raise ValueError("Walking GeoJSON exceeds size budget")
    db.close()
    temp = OUTPUT.with_suffix(".geojson.tmp")
    temp.write_bytes(raw)
    temp.replace(OUTPUT)
