"""Distances are in UTM 48S until the final GeoJSON precision pass."""
from collections import defaultdict
from heapq import heappop, heappush
import json
from math import dist, inf

import shapely as sh

from walk_network import LIMITS, MAX_SNAP, METRIC, RINGS, SOURCE, WGS


def local_ways(db, lon, lat):
    # A 2.8 km window leaves room beyond the longest path for snapping and edge cuts.
    query = """SELECT nodes FROM boxes JOIN ways USING(id)
               WHERE west<=? AND east>=? AND south<=? AND north>=? ORDER BY id"""
    for row, in db.execute(query, (lon + .0255, lon - .0255, lat + .0255, lat - .0255)):
        yield json.loads(row)


def choose_snap(origin, candidates, adj, barriers):
    nearest = min(candidates)
    if barriers is None or nearest[0] > MAX_SNAP:
        return nearest

    # Compare entire connected components in the local window, not just nodes inside 150 m.
    sizes = {}

    def component_size(seed):
        if seed not in sizes:
            seen = {seed}
            stack = [seed]
            while stack:
                for node, _ in adj[stack.pop()]:
                    if node not in seen:
                        seen.add(node)
                        stack.append(node)
            sizes.update(dict.fromkeys(seen, len(seen)))
        return sizes[seed]

    current = component_size(nearest[1][0])
    if current >= 500:
        return nearest
    best = nearest
    largest = current
    for candidate in sorted(candidates):
        distance, (a, _), point = candidate
        if distance > MAX_SNAP:
            break
        size = component_size(a)
        if size <= largest or size < max(50, 4 * current):
            continue
        # A projection on the far bank can be closer than a street on this bank.
        # Check both the station and its original access point before changing components.
        if any(barriers.query(sh.LineString([start, point]), predicate="intersects").size
               for start in (origin, nearest[2])):
            continue
        best, largest = candidate, size
    return best


def graph(ways, origin, barriers=None, metadata=None):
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

    candidates = []
    adj = defaultdict(list)
    nearest = None
    for a, b in sorted(edges):
        length = dist(coords[a], coords[b])
        adj[a].append((b, length))
        adj[b].append((a, length))
        x, y = coords[a]
        dx, dy = coords[b][0] - x, coords[b][1] - y
        length2 = dx * dx + dy * dy
        if not length2:
            continue
        t = max(0, min(1, ((origin[0] - x) * dx + (origin[1] - y) * dy) / length2))
        point = x + t * dx, y + t * dy
        distance = dist(origin, point)
        candidate = distance, (a, b), point
        if nearest is None or candidate < nearest:
            nearest = candidate
        if distance <= MAX_SNAP:
            candidates.append(candidate)
    if nearest is None:
        raise ValueError("Degenerate graph")
    best, closest, snap = choose_snap(origin, candidates or [nearest], adj, barriers)
    if metadata is not None:
        metadata["fallbackSnap"] = closest != nearest[1]
        if metadata["fallbackSnap"]:
            metadata["originalSnapMeters"] = round(nearest[0], 2)

    # Split only the selected edge. No artificial link connects the two components.
    a, b = closest
    coords[-1] = snap
    length = dist(coords[a], coords[b])
    adj[a].remove((b, length))
    adj[b].remove((a, length))
    for node in closest:
        length = dist(snap, coords[node])
        adj[-1].append((node, length))
        adj[node].append((-1, length))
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


def zone(lines, previous=None, tolerance=9, rivers=None, radius=1200):
    # Dissolve short chains before buffering to avoid thousands of overlapping end caps.
    chains = sh.line_merge(sh.MultiLineString(list(lines)))
    area = sh.buffer(chains, 28, quad_segs=3)
    parts = []
    for poly in sh.get_parts(area):
        holes = [ring for ring in poly.interiors if sh.Polygon(ring).area >= 25]
        parts.append(sh.Polygon(poly.exterior, holes))
    simple = sh.union_all(parts).simplify(tolerance, preserve_topology=True)
    # Keep simplification and nesting repairs from extending an otherwise dry buffer
    # across a river. Mapped crossings already inside the road buffer stay connected.
    guard = None
    if rivers is not None:
        nearby = rivers.query(simple, predicate="dwithin", distance=10)
        banks = [rivers.geometries[i] for i in nearby if area.disjoint(rivers.geometries[i])]
        if banks:
            # Wider clearance on inner rings leaves room for grid rounding at shared banks.
            guard = sh.buffer(sh.MultiLineString(banks), 6 - radius / 300, quad_segs=3)
    for margin in (0, 2, 4):
        candidate = simple
        if previous is not None and margin:
            # Only repair protrusions caused by independent simplification and grid rounding.
            inner = sh.transform(previous, METRIC.transform, interleaved=False)
            candidate = simple.union(inner.buffer(margin, quad_segs=1))
        if guard is not None and candidate.intersects(guard):
            candidate = sh.union_all([p for p in sh.get_parts(candidate.difference(guard))
                                      if p.area > 0 and p.intersects(chains)])
        result = sh.transform(candidate, WGS.transform, interleaved=False)
        result = sh.set_precision(result, 0.00001)
        if result.is_empty or not result.is_valid:
            raise ValueError("Invalid rounded polygon")
        if previous is None or result.covers(previous):
            return sh.orient_polygons(result)
    raise ValueError("Non-nested rings after rounding")


def build_station(feature, ways, tolerance=9, barriers=None, rivers=None):
    props = feature["properties"]
    metadata = {}
    coords, adj, snap = graph(ways, METRIC.transform(*feature["geometry"]["coordinates"]),
                              barriers, metadata)
    distances = shortest(adj)
    previous = None
    for radius in RINGS:
        previous = zone(segments(coords, adj, distances, radius), previous, tolerance, rivers, radius)
        area = sh.transform(previous, METRIC.transform, interleaved=False).area
        yield {"type": "Feature", "geometry": json.loads(sh.to_geojson(previous)),
               "properties": {
                   **metadata, "areaM2": round(area),
                   "stationId": props["id"], "stationName": props["name"], "modes": props["modes"],
                   "ringMeters": radius, "approxMinutes": radius // 80, "snapMeters": round(snap, 2),
                   "reachableNodes": sum(d <= radius for d in distances.values()) - 1,
                   "source": SOURCE, "limitations": LIMITS}}
