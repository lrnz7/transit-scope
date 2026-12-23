"""Distances are in UTM 48S until the final GeoJSON precision pass."""
from collections import defaultdict
from heapq import heappop, heappush
import json
from math import dist, inf

import shapely as sh

from walk_network import LIMITS, METRIC, RINGS, SOURCE, WGS


def local_ways(db, lon, lat):
    # A 2.8 km window leaves room beyond the longest path for snapping and edge cuts.
    query = """SELECT nodes FROM boxes JOIN ways USING(id)
               WHERE west<=? AND east>=? AND south<=? AND north>=? ORDER BY id"""
    for row, in db.execute(query, (lon + .0255, lon - .0255, lat + .0255, lat - .0255)):
        yield json.loads(row)


def graph(ways, origin):
    coords = {}
    edges = set()
    for nodes in ways:
        for a, b in zip(nodes, nodes[1:]):
            if not a or not b or a[0] == b[0]:
                continue
            for key, x, y in (a, b):
                if key not in coords:
                    coords[key] = METRIC.transform(x, y)
            edges.add(tuple(sorted((a[0], b[0]))))
    if not edges:
        raise ValueError(f"No walkable edges around {origin}")

    # Split only the nearest edge. A crossing at the same XY never joins unrelated IDs.
    best = inf
    for a, b in sorted(edges):
        x, y = coords[a]
        dx, dy = coords[b][0] - x, coords[b][1] - y
        length2 = dx * dx + dy * dy
        if not length2:
            continue
        t = max(0, min(1, ((origin[0] - x) * dx + (origin[1] - y) * dy) / length2))
        point = x + t * dx, y + t * dy
        distance = dist(origin, point)
        if distance < best:
            best, closest, snap = distance, (a, b), point
    if best == inf:
        raise ValueError("Degenerate graph")
    a, b = closest
    coords[-1] = snap
    edges.remove(closest)
    edges.update([(-1, a), (-1, b)])
    adj = defaultdict(list)
    for a, b in sorted(edges):
        length = dist(coords[a], coords[b])
        adj[a].append((b, length))
        adj[b].append((a, length))
    return coords, adj, best


def shortest(adj):
    distances = {-1: 0.0}
    queue = [(0.0, -1)]
    while queue:
        cost, key = heappop(queue)
        if cost > distances[key]:
            continue
        for other, length in adj[key]:
            new = cost + length
            if new <= RINGS[-1] and new < distances.get(other, inf):
                distances[other] = new
                heappush(queue, (new, other))
    return distances


def segments(coords, adj, distances, radius):
    for a, cost in distances.items():
        if cost >= radius:
            continue
        for b, length in adj[a]:
            if length == 0:
                continue
            left = radius - cost
            right = max(0, radius - distances.get(b, inf))
            # A long edge may have two reachable ends with an unreachable gap.
            if left + right >= length:
                if right and b < a:
                    continue
                yield coords[a], coords[b]
            else:
                x, y = coords[a]
                dx, dy = coords[b][0] - x, coords[b][1] - y
                yield coords[a], (x + left * dx / length, y + left * dy / length)


def zone(lines, previous=None, tolerance=8):
    # Dissolve short chains before buffering to avoid thousands of overlapping end caps.
    chains = sh.line_merge(sh.MultiLineString(list(lines)))
    area = sh.buffer(chains, 28, quad_segs=3)
    parts = []
    for poly in sh.get_parts(area):
        holes = [ring for ring in poly.interiors if sh.Polygon(ring).area >= 25]
        parts.append(sh.Polygon(poly.exterior, holes))
    simple = sh.union_all(parts).simplify(tolerance, preserve_topology=True)
    for margin in (0, 2, 4):
        candidate = simple
        if previous is not None and margin:
            # Only repair protrusions caused by independent simplification and grid rounding.
            inner = sh.transform(previous, METRIC.transform, interleaved=False)
            candidate = simple.union(inner.buffer(margin, quad_segs=1))
        result = sh.transform(candidate, WGS.transform, interleaved=False)
        result = sh.set_precision(result, 0.00001)
        if result.is_empty or not result.is_valid:
            raise ValueError("Invalid rounded polygon")
        if previous is None or result.covers(previous):
            return sh.orient_polygons(result)
    raise ValueError("Non-nested rings after rounding")


def build_station(feature, ways, tolerance=8):
    props = feature["properties"]
    coords, adj, snap = graph(ways, METRIC.transform(*feature["geometry"]["coordinates"]))
    distances = shortest(adj)
    previous = None
    for radius in RINGS:
        previous = zone(segments(coords, adj, distances, radius), previous, tolerance)
        yield {"type": "Feature", "geometry": json.loads(sh.to_geojson(previous)),
               "properties": {
                   "stationId": props["id"], "stationName": props["name"], "modes": props["modes"],
                   "ringMeters": radius, "approxMinutes": radius // 80, "snapMeters": round(snap, 2),
                   "reachableNodes": sum(d <= radius for d in distances.values()) - 1,
                   "source": SOURCE, "limitations": LIMITS}}
