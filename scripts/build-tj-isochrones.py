import argparse
from contextlib import closing
import gzip
import json
import sqlite3
from time import perf_counter

from isochrone import local_ways
from tj_isochrones import (ATTRIBUTION, HUBS, PILOT, audit, covered, dissolve,
                           load_stops, platform_zones, validate)
from walk_barriers import barrier_indexes
from walk_network import GRAPH, bounds


def build(db, groups, digest, hubs):
    bbox, snapshot = db.execute("SELECT bounds, snapshot FROM metadata").fetchone()
    if not snapshot or tuple(json.loads(bbox)) != bounds():
        raise ValueError("Invalid OSM snapshot or bounds")
    barriers, rivers = barrier_indexes(snapshot)
    features = []
    for key in hubs:
        start = perf_counter()
        platforms = {}
        for stop in groups[key]:
            xy = stop["geometry"]["coordinates"]
            if not covered(*xy):
                raise ValueError(f"Incomplete OSM window: {key}")
            sid = stop["properties"]["stop_id"]
            platforms[sid] = platform_zones(xy, local_ways(db, *xy), barriers, rivers)
        features.extend(dissolve(key, platforms))
        print(key, len(platforms), "platforms", round(perf_counter() - start, 3), "s")
    return {"type": "FeatureCollection", "snapshot": snapshot, "stops_sha256": digest,
            "attribution": ATTRIBUTION, "features": features}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["audit", "build", "validate"])
    parser.add_argument("--hub", choices=HUBS, action="append")
    args = parser.parse_args()
    groups, digest = load_stops()
    if args.action == "audit":
        print(audit(groups))
        return
    if args.action == "validate":
        index = validate(json.loads(PILOT.read_bytes()), groups, digest)
        print("Valid TJ pilot:", *index)
        return
    if not GRAPH.is_file():
        raise SystemExit("Missing walking.sqlite. Run scripts/fetch-osm-walk.py first.")
    start = perf_counter()
    with closing(sqlite3.connect(GRAPH.as_uri() + "?mode=ro", uri=True)) as db:
        data = build(db, groups, digest, dict.fromkeys(args.hub or HUBS))
    raw = json.dumps(data, separators=(",", ":"), ensure_ascii=False, allow_nan=False).encode()
    validate(json.loads(raw), groups, digest)
    temp = PILOT.with_suffix(".geojson.tmp")
    temp.write_bytes(raw)
    temp.replace(PILOT)
    print(PILOT, len(raw), "bytes", len(gzip.compress(raw)), "gzip", round(perf_counter() - start, 3), "s")


if __name__ == "__main__":
    try:
        main()
    except (KeyError, TypeError, ValueError, FileNotFoundError) as error:
        raise SystemExit(f"TJ pilot failed: {error}") from error
