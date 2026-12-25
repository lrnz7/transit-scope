import argparse
from contextlib import closing
import gzip
import json
import sqlite3
from time import perf_counter

from isochrone import local_ways
from tj_isochrones import (ATTRIBUTION, FULL, HUBS, PILOT, audit, covered, dissolve,
                           load_stops, platform_zones, select_hubs, validate)
from walk_barriers import barrier_indexes
from walk_network import GRAPH, bounds


def build(db, groups, digest, hubs):
    bbox, snapshot = db.execute("SELECT bounds, snapshot FROM metadata").fetchone()
    if not snapshot or tuple(json.loads(bbox)) != bounds():
        raise ValueError("Invalid OSM snapshot or bounds")
    barriers, rivers = barrier_indexes(snapshot)
    features = []
    skipped = {}
    for key in hubs:
        start = perf_counter()
        platforms = {}
        skip_reason = None
        for stop in groups[key]:
            xy = stop["geometry"]["coordinates"]
            if not covered(*xy):
                raise ValueError(f"Incomplete OSM window: {key}")
            sid = stop["properties"]["stop_id"]
            try:
                platforms[sid] = platform_zones(xy, local_ways(db, *xy), barriers, rivers)
            except ValueError as error:
                if str(error) == "Unsafe snap":
                    skip_reason = f"{sid}: {error}"
                    break
                raise ValueError(f"{key}/{sid}: {error}") from error
        if skip_reason:
            skipped[key] = skip_reason
            print(key, "SKIPPED (Euclidean fallback):", skip_reason)
            continue
        features.extend(dissolve(key, platforms))
        print(key, len(platforms), "platforms", round(perf_counter() - start, 3), "s")
    return {"type": "FeatureCollection", "snapshot": snapshot, "stops_sha256": digest,
            "attribution": ATTRIBUTION, "skipped_euclidean": skipped, "features": features}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["audit", "build", "validate"])
    parser.add_argument("--mode", choices=["pilot", "full"], default="pilot")
    parser.add_argument("--hub", choices=HUBS, action="append")
    args = parser.parse_args()
    if args.hub and (args.mode != "pilot" or args.action != "build"):
        parser.error("--hub requires build --mode pilot")
    output = FULL if args.mode == "full" else PILOT
    groups, digest = load_stops()
    if args.action == "audit":
        print(audit(groups))
        return
    if args.action == "validate":
        index = validate(json.loads(output.read_bytes()), groups, digest, args.mode)
        print("Valid TJ", args.mode, len(index), "clusters")
        return
    if not GRAPH.is_file():
        raise SystemExit("Missing walking.sqlite. Run scripts/fetch-osm-walk.py first.")
    start = perf_counter()
    with closing(sqlite3.connect(GRAPH.as_uri() + "?mode=ro", uri=True)) as db:
        data = build(db, groups, digest, dict.fromkeys(args.hub or select_hubs(groups, args.mode)))
    raw = json.dumps(data, separators=(",", ":"), ensure_ascii=False, allow_nan=False).encode()
    validate(json.loads(raw), groups, digest, args.mode)
    temp = output.with_suffix(".geojson.tmp")
    temp.write_bytes(raw)
    temp.replace(output)
    print(output, len(raw), "bytes", len(gzip.compress(raw)), "gzip", round(perf_counter() - start, 3), "s")


if __name__ == "__main__":
    try:
        main()
    except (KeyError, TypeError, ValueError, FileNotFoundError) as error:
        raise SystemExit(f"TJ isochrones failed: {error}") from error
