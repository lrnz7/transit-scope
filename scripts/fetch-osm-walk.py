"""Download one Geofabrik extract and index walking ways by their bounding boxes."""
import json
import shutil
import sqlite3
from urllib.request import urlopen

import osmium

from walk_network import CACHE, GRAPH, bounds, restricted, walkable

URL = "https://download.geofabrik.de/asia/indonesia/java/java-latest.osm.pbf"
PBF = CACHE / "java.osm.pbf"


def download():
    CACHE.mkdir(parents=True, exist_ok=True)
    if PBF.exists():
        print("Using", PBF)
        return
    part = PBF.with_suffix(".pbf.part")
    with urlopen(URL, timeout=180) as response, part.open("wb") as stream:
        shutil.copyfileobj(response, stream, 1024 * 1024)
        if response.length or (response.headers.get("Content-Length") and
                               stream.tell() != int(response.headers["Content-Length"])):
            raise IOError("Incomplete PBF download")
    part.replace(PBF)


def index(db, bbox):
    west, south, east, north = bbox
    db.executescript("""
        CREATE TABLE ways (id INTEGER PRIMARY KEY, nodes TEXT);
        CREATE VIRTUAL TABLE boxes USING rtree(id, west, east, south, north);
        CREATE TABLE metadata (bounds TEXT, snapshot TEXT);
    """)
    # Sparse storage avoids allocating an entry for every ID outside Java.
    reader = (osmium.FileProcessor(str(PBF), osmium.osm.NODE | osmium.osm.WAY)
              .with_locations("sparse_mem_array")
              .with_filter(osmium.filter.KeyFilter("highway", "barrier", "waterway", "place")))
    snapshot = reader.header.get("osmosis_replication_timestamp")
    db.execute("INSERT INTO metadata VALUES (?,?)", (json.dumps(bbox), snapshot))
    blocked = set()
    count = 0
    for obj in reader:
        if obj.is_node():
            if restricted(obj.tags) or (obj.tags.get("barrier") in ("wall", "fence")
                                        and not obj.tags.get("foot")):
                blocked.add(obj.id)
            continue
        if not walkable(obj.tags):
            continue
        nodes = [(n.ref, n.lon, n.lat) for n in obj.nodes]
        if len(nodes) < 2:
            continue
        _, xs, ys = zip(*nodes)
        left, right, bottom, top = min(xs), max(xs), min(ys), max(ys)
        if left > east or right < west or bottom > north or top < south:
            continue
        # Preserve breaks at closed gates, otherwise adjacent nodes would form a shortcut.
        payload = [None if n[0] in blocked else n for n in nodes]
        db.execute("INSERT INTO ways VALUES (?,?)", (obj.id, json.dumps(payload)))
        db.execute("INSERT INTO boxes VALUES (?,?,?,?,?)", (obj.id, left, right, bottom, top))
        count += 1
        if count % 100000 == 0:
            print(count, "ways", flush=True)
    if not count:
        raise ValueError("No walkable ways in station bounds")
    print(snapshot, count, "walkable ways")


if __name__ == "__main__":
    print("Station bounds + 3 km", bounds(), flush=True)
    download()
    # Replace only a complete index. Re-index the cached extract after filter changes.
    temp = GRAPH.with_suffix(".sqlite.part")
    temp.unlink(missing_ok=True)
    db = sqlite3.connect(temp)
    try:
        with db:
            index(db, bounds())
    finally:
        db.close()
    temp.replace(GRAPH)
