"""Read barriers omitted from the walking-only SQLite index. Never fetch an extract."""
import json

import osmium
import shapely as sh

from walk_network import CACHE, METRIC, bounds


def indexes(lines, river_ids):
    barriers = [sh.LineString(line) for line in lines]
    return sh.STRtree(barriers), sh.STRtree([barriers[i] for i in river_ids])


def barrier_indexes(snapshot):
    pbf = CACHE / "java.osm.pbf"
    cache = CACHE / "snap-barriers-v2.json"
    bbox = list(bounds())
    if cache.exists():
        saved = json.loads(cache.read_bytes())
        if snapshot and saved["snapshot"] == snapshot and saved["bounds"] == bbox:
            return indexes(saved["lines"], saved["river_ids"])

    if not pbf.exists():
        raise SystemExit("Missing local java.osm.pbf and matching barrier cache")
    reader = osmium.FileProcessor(str(pbf), osmium.osm.NODE | osmium.osm.WAY)
    if reader.header.get("osmosis_replication_timestamp") != snapshot:
        raise ValueError("PBF and walking.sqlite must use the same OSM snapshot")
    keys = [("waterway", kind) for kind in ("river", "riverbank", "canal", "stream")]
    keys += [("natural", "water"), ("highway", "motorway"), ("highway", "motorway_link"),
             ("toll", "yes"), ("barrier", "wall"), ("barrier", "fence")]
    reader.with_locations("sparse_mem_array").with_filter(
        osmium.filter.EntityFilter(osmium.osm.WAY)).with_filter(osmium.filter.TagFilter(*keys))
    west, south, east, north = bbox
    lines = []
    river_ids = []
    for way in reader:
        points = [(node.lon, node.lat) for node in way.nodes]
        if len(points) < 2:
            continue
        xs, ys = zip(*points)
        if min(xs) <= east and max(xs) >= west and min(ys) <= north and max(ys) >= south:
            if way.tags.get("waterway") == "river":
                river_ids.append(len(lines))
            lines.append(list(zip(*METRIC.transform(xs, ys))))
    if not lines:
        raise ValueError("No barriers in station bounds")
    temp = cache.with_suffix(".tmp")
    temp.write_text(json.dumps(dict(snapshot=snapshot, bounds=bbox, lines=lines,
                                    river_ids=river_ids)), encoding="utf8")
    temp.replace(cache)
    return indexes(lines, river_ids)
