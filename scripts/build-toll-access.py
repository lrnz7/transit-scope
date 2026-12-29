import argparse
import csv
import json
import math
import re
import warnings
from collections import Counter, defaultdict
from heapq import heappop, heappush
from pathlib import Path

TMP = Path(__file__).resolve().parents[1] / "tmp"
PUBLIC = set("trunk primary secondary tertiary unclassified residential".split())
EXTRA = {h + "_link" for h in ("trunk", "primary", "secondary", "tertiary")}
MAX_WAYS = 60
MAX_METERS = 4000


def restricted(tags):
    return any(tags.get(k) in {"private", "no"} for k in ("access", "motor_vehicle", "motorcar"))


def directions(way):
    tags = way["tags"]
    default = "yes" if tags["highway"] in {"motorway", "motorway_link"} else "no"
    direction = tags.get("oneway", default)
    for a, b in zip(way["nodes"], way["nodes"][1:]):
        if direction != "-1":
            yield a, b
        if direction not in {"yes", "true", "1"}:
            yield b, a


def meters(a, b):
    lat1, lat2 = math.radians(a["lat"]), math.radians(b["lat"])
    dlon = math.radians(b["lon"] - a["lon"])
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
    return 2 * 6371008.8 * math.asin(min(1, math.sqrt(h)))


def trace(start, graph, targets, boundaries, core, sides=(), named=(), *,
          max_ways=MAX_WAYS, max_meters=MAX_METERS, lengths=None):
    queue = [(0, 0, start, (), (start,), 0.0)]
    best = {}
    while queue:
        hops, steps, n, path, trail, distance = heappop(queue)
        booth_ids = tuple(j for j in trail if j in named)
        state = n, path[-1:], bool(core.intersection(path)), bool(set(path) - core), booth_ids
        if distance >= best.get(state, math.inf):
            continue
        best[state] = distance
        if steps and n in boundaries:
            if targets.get(n) and state[2]:
                yield path, trail
            continue
        passing_branch = steps and n in sides
        for dest, w in graph.get(n, ()):
            if passing_branch and (path[-1] not in core or w not in core):
                continue
            if dest in trail:
                continue
            new = path if path and path[-1] == w else path + (w,)
            if w not in core and state[3] and new != path:
                continue
            if len(new) > max_ways:
                continue
            total = distance
            if max_meters is not None:
                total += lengths[n, dest]
                if total > max_meters:
                    continue
            heappush(queue, (len(new), steps + 1, dest, new, trail + (dest,), total))


def cluster(rows):
    groups = defaultdict(list)

    def close(a, b):
        dx = (a["lon"] - b["lon"]) * math.cos(math.radians((a["lat"] + b["lat"]) / 2))
        return math.radians(math.hypot(dx, a["lat"] - b["lat"])) * 6371008.8 <= 50

    for row in rows:
        if not row["highway_name"]:
            continue
        for group in groups[row["highway_name"]]:
            if all(close(row, member) for member in group):
                row["cluster_id"] = group[0]["id"]
                group.append(row)
                break
        else:
            groups[row["highway_name"]].append([row])


def gate_identity(gate_names, override):
    if override is not None:
        return override["name"], override["verified"]
    if len(gate_names) != 1:
        return None, False
    name = " ".join(gate_names[0].split())
    if (re.search(r"(node|way|relation)/", name, re.I)
            or not re.search(r"[a-zA-Z]{3,}", name)
            or re.fullmatch(r"[A-Z]{1,5}[- ]*\d*", name)):
        return None, False
    name = re.sub(r"^(?:Toll Gate|Gerbang Tol) ", "Gerbang Tol ", name, flags=re.I)
    if name == "Gerbang Tol ampera 2":
        name = "Gerbang Tol Ampera 2"
    return name, False


def refresh_names(data, overrides):
    for feature in data["features"]:
        props = feature["properties"]
        override = overrides.get(props["osm_ref"])
        props["name"], props["verified"] = gate_identity(props["gate_names"], override)


def build(elements, *, max_ways=MAX_WAYS, max_meters=MAX_METERS, audit_trails=False,
          exclusions=None, overrides=None):
    exclusions = exclusions or {}
    overrides = overrides or {}
    matched = set()
    nodes = {e["id"]: e for e in elements if e["type"] == "node"}
    ways = {e["id"]: e for e in elements if e["type"] == "way"}
    tags = {i: w.get("tags", {}) for i, w in ways.items()}
    nt = {i: n.get("tags", {}) for i, n in nodes.items()}
    blocked = {i for i in nodes if restricted(nt[i])}
    service = {i for i in ways if tags[i].get("highway") == "service"}
    denied = {i for i in ways if restricted(tags[i])}
    usable = ways.keys() - service - denied
    core = {i for i in usable if tags[i].get("highway") == "motorway_link"}
    ends = {n for i in core for n in ways[i]["nodes"]}
    links = core | {i for i in usable if tags[i].get("highway") in EXTRA
                    and ends.intersection(ways[i]["nodes"]) - blocked}
    main = {n for i in ways if tags[i].get("highway") == "motorway" for n in ways[i]["nodes"]}
    audit, features = [], []

    def log(reason, n, w=None, **data):
        lat, lon = nodes[n]["lat"], nodes[n]["lon"]
        ref = f"way/{w}" if w is not None else f"node/{n}"
        audit.append(dict(reason=reason, osm_ref=ref, lat=lat, lon=lon,
                          map=f"https://www.google.com/maps?q={lat},{lon}",
                          osm="https://www.openstreetmap.org/" + ref, **data))

    for i in sorted(service | denied):
        reason = "service" if i in service else "restricted_way"
        if i not in service and tags[i].get("access") not in {"private", "no"}:
            reason = "vehicle_restricted"
        log(reason, ways[i]["nodes"][0], i, osm_tags=tags[i],
            road_class=tags[i].get("highway"), access=tags[i].get("access"))
    for n in sorted(blocked):
        log("restricted_node", n, access=nt[n].get("access"), osm_tags=nt[n])
    for n in sorted(main):
        if nt[n].get("barrier") == "toll_booth":
            log("mainline_booth", n, name=nt[n].get("name"))

    for n in sorted({n for i in links for n in ways[i]["nodes"]}):
        ref = f"node/{n}"
        if ref in exclusions:
            matched.add(ref)
            blocked.add(n)
            log("excluded", n, detail=exclusions[ref])

    forward, reverse, road_in, road_out, toll_in, toll_out = [defaultdict(set) for _ in range(6)]
    for i in sorted(usable):
        h = tags[i].get("highway")
        if i not in links and h not in PUBLIC and h != "motorway":
            continue
        for a, b in directions(ways[i]):
            if a in blocked or b in blocked:
                continue
            if i in links:
                forward[a].add((b, i))
                reverse[b].add((a, i))
            else:
                incoming, outgoing = (road_in, road_out) if h in PUBLIC else (toll_in, toll_out)
                incoming[b].add(i)
                outgoing[a].add(i)

    lengths = {}
    if max_meters is not None or audit_trails:
        for a, edges in forward.items():
            for b, _ in edges:
                lengths[a, b] = lengths[b, a] = meters(nodes[a], nodes[b])
    limits = dict(max_ways=max_ways, max_meters=max_meters, lengths=lengths)
    roads = road_in.keys() | road_out.keys()
    boundaries = main | (road_in.keys() & road_out.keys())
    sides = {n: "road_in" if n in road_in else "road_out" for n in roads - boundaries}
    named = {n for n, t in nt.items() if t.get("barrier") == "toll_booth" and t.get("name")}
    service_nodes = {n for i in service for n in ways[i]["nodes"]}
    open_service_nodes = {n for i in service - denied for n in ways[i]["nodes"]} - blocked

    def service_info(i, branch=False):
        contacts = sorted(service_nodes.intersection(ways[i]["nodes"]))
        terminals = [n for n in contacts if n not in roads and n not in main
                     and (not forward.get(n) or not reverse.get(n))]
        role = "none"
        if contacts:
            role = "side_branch_route" if branch else "incidental"
        if terminals:
            role = "terminal" if open_service_nodes.intersection(terminals) else "restricted_terminal"
        return dict(service_nodes=contacts, touches_service=bool(contacts), service_role=role)

    branch_routes = defaultdict(set)
    used = set()
    for n in sorted((roads - main) & (forward.keys() | reverse.keys())):
        paths, road_ids, toll_ids, booths, hints = {}, set(), set(), set(), {}

        def hint(kind, i, t):
            fields = {k: t[k] for k in ("name", "ref", "destination", "exit_to") if t.get(k)}
            if fields:
                hints[f"{kind}/{i}"] = fields

        for kind, graph, road, toll in (("entry", forward, road_in, toll_out),
                                        ("exit", reverse, road_out, toll_in)):
            if not road.get(n):
                continue
            for path, trail in trace(n, graph, toll, boundaries, core, sides, named, **limits):
                end = trail[-1]
                branches = {j: sides[j] for j in trail[1:-1] if j in sides}
                route = dict(links=path, motorway_node=end, side_branches=branches)
                if audit_trails:
                    route["nodes"] = trail
                    route["meters"] = sum(lengths[a, b] for a, b in zip(trail, trail[1:]))
                    route["road_sides"] = {j: sides[j] for j in trail if j in sides}
                paths.setdefault(kind, []).append(route)
                if branches:
                    for i in path:
                        branch_routes[i].update(branches)
                used.update(path)
                road_ids.update(road[n])
                toll_ids.update(toll[end])
                for i in path:
                    hint("way", i, tags[i])
                if nt[end].get("highway") == "motorway_junction":
                    hint("node", end, nt[end])
                for j in trail[:-1]:
                    if j in named:
                        if nt[j]["name"].strip():
                            booths.add(nt[j]["name"].strip())
                        hint("node", j, nt[j])
        if not paths:
            log("no_directed_access", n)
            continue
        for i in sorted(toll_ids):
            hint("way", i, tags[i])

        def unique(field):
            values = {tags[i][field] for i in toll_ids if tags[i].get(field)}
            return next(iter(values)) if len(values) == 1 else None

        gate_names = sorted(booths)
        ref = f"node/{n}"
        name, verified = gate_identity(gate_names, overrides.get(ref))
        if ref in overrides:
            matched.add(ref)
        key = f"toll-access-{n}"
        assumed = any(i in core and "oneway" not in tags[i] for group in paths.values()
                      for route in group for i in route["links"])
        props = dict(id=key, cluster_id=key, osm_ref=ref, name=name, gate_names=gate_names, osm_hint=hints,
                     access_type="both" if len(paths) == 2 else next(iter(paths)),
                     road_class="|".join(sorted({tags[i]["highway"] for i in road_ids})),
                     highway_name=unique("name"), highway_ref=unique("ref"),
                     oneway_assumed=assumed, source="osm_overpass", verified=verified)
        features.append(dict(type="Feature", properties=props, geometry=dict(
            type="Point", coordinates=[nodes[n]["lon"], nodes[n]["lat"]])))
        log("candidate", n, **{k: v for k, v in props.items() if k != "osm_ref"},
            paths=paths, road_ways=sorted(road_ids), motorway_ways=sorted(toll_ids))

    for ref in sorted((exclusions.keys() | overrides.keys()) - matched):
        warnings.warn(f"osm_ref tidak cocok: {ref}")

    candidates = [row for row in audit if row["reason"] == "candidate"]
    cluster(candidates)
    for feature, row in zip(features, candidates):
        feature["properties"]["cluster_id"] = row["cluster_id"]

    internal = set()
    main_and_roads = main | roads
    for n in sorted(toll_in.keys() & forward.keys()):
        for path, trail in trace(n, forward, toll_out, main_and_roads, core, **limits):
            internal.update(path)
            log("motorway_to_motorway", n, links=path, end_node=trail[-1])
    pending = forward.keys() | reverse.keys()
    while pending:
        start = pending.pop()
        component, ids, stack = {start}, set(), [start]
        while stack:
            n = stack.pop()
            for other, i in forward.get(n, set()) | reverse.get(n, set()):
                ids.add(i)
                if other in pending:
                    pending.remove(other)
                    component.add(other)
                    stack.append(other)
        if not component.intersection(roads) and ids.intersection(internal):
            log("internal_component", min(component), links=sorted(ids))

    for i in sorted(branch_routes):
        log("side_branch_route", ways[i]["nodes"][0], i,
            side_branches={j: sides[j] for j in sorted(branch_routes[i])},
            **service_info(i, branch=True))
    for i in sorted(links - used):
        reason = "internal_link" if i in internal else "unresolved_link"
        log(reason, ways[i]["nodes"][0], i, road_class=tags[i]["highway"],
            **service_info(i))
    return features, audit


def scoring_features(features):
    return [f for f in features if f["properties"]["access_type"] in {"entry", "both"}]


def write_production(target, data):
    target.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf8", newline="\n")


def main():
    parser = argparse.ArgumentParser()
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--production", action="store_true")
    mode.add_argument("--refresh-names", action="store_true",
                      help="Reapply booth names and overrides to the current production snapshot")
    args = parser.parse_args()
    scripts = Path(__file__).resolve().parent
    target = scripts.parent / "public/data/toll-gates.geojson"
    overrides = json.loads((scripts / "toll-name-overrides.json").read_text(encoding="utf8"))
    if args.refresh_names:
        data = json.loads(target.read_bytes())
        refresh_names(data, overrides)
        write_production(target, data)
        return
    raw = json.loads((TMP / "osm-tol-raw.json").read_text(encoding="utf8"))
    elements = raw["elements"]
    for kind in ("node", "way"):
        group = [e.get("tags", {}) for e in elements if e["type"] == kind]
        for key in ("highway", "barrier", "access"):
            print(kind, len(group), key, Counter(t.get(key) for t in group))
    features, audit = build(
        elements,
        exclusions=json.loads((scripts / "toll-exclusions.json").read_text(encoding="utf8")),
        overrides=overrides,
    )
    data = dict(type="FeatureCollection", attribution="© OpenStreetMap contributors, ODbL", features=features)
    if args.production:
        print(Counter(f["properties"]["access_type"] for f in features))
        data["features"] = scoring_features(features)
        data["snapshot"] = raw["osm3s"]["timestamp_osm_base"]
        write_production(target, data)
        print("production", len(data["features"]))
        return
    (TMP / "toll-access-candidate.geojson").write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf8")
    with (TMP / "toll-access-audit.csv").open("w", newline="", encoding="utf-8-sig") as out:
        writer = csv.DictWriter(out, fieldnames=list(dict.fromkeys(k for row in audit for k in row)))
        writer.writeheader()
        for row in sorted(audit, key=lambda r: r["reason"]):
            writer.writerow({k: json.dumps(v, ensure_ascii=False) if isinstance(v, (dict, list, tuple))
                             else v for k, v in row.items()})
    p = [f["properties"] for f in features]
    print(Counter(r["reason"] for r in audit))
    print("clusters", len({r["cluster_id"] for r in p}))
    print(Counter(r["access_type"] for r in p))
    for key in ("name", "osm_hint", "oneway_assumed"):
        count = sum(bool(r[key]) for r in p)
        print(key, count, f"{count / max(len(p), 1):.1%}")


if __name__ == "__main__":
    main()
