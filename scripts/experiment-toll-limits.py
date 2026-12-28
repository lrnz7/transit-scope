import csv
import json
import runpy
from collections import Counter
from pathlib import Path
from statistics import median
from time import perf_counter

SCRIPTS = Path(__file__).resolve().parent
TMP = SCRIPTS.parent / "tmp"
OUT = TMP / "stage-e"
builder = runpy.run_path(str(SCRIPTS / "build-toll-access.py"))
compare = runpy.run_path(str(SCRIPTS / "compare-toll-datasets.py"))["compare"]
LIMITS = (None, 1500, 2000, 2500, 3000, 3500, 4000)


def save(name, records, template=None):
    with (OUT / (name + ".csv")).open("w", encoding="utf-8-sig", newline="") as out:
        writer = csv.DictWriter(out, fieldnames=list(template or records[0]))
        writer.writeheader()
        for row in records:
            writer.writerow({k: json.dumps(v, ensure_ascii=False) if isinstance(v, (dict, tuple, list))
                             else v for k, v in row.items()})


def ranking(candidates, samples):
    total = Counter(row["new_id"] for row in samples)
    nearby = Counter(row["new_id"] for row in samples if row["new_meters"] <= 5000)
    rows = []
    for key, r in candidates.items():
        if r["name"] or r["access_type"] == "exit":
            continue
        rows.append(dict(osm_ref=r["osm_ref"], access_type=r["access_type"], within_5000m=nearby[key],
                         total=total[key], task="format" if len(r["gate_names"]) > 1 else "research",
                         gate_names=r["gate_names"], road_class=r["road_class"], highway=r["highway_name"],
                         lat=r["lat"], lon=r["lon"], map=r["map"], osm=r["osm"], osm_hint=r["osm_hint"]))
    return sorted(rows, key=lambda r: (-r["within_5000m"], -r["total"], int(r["osm_ref"][5:])))


def crossing_pairs(route, nodes, core_edges):
    offsets = []
    distance = 0
    for i, n in enumerate(route["nodes"]):
        if i:
            prev = route["nodes"][i - 1]
            if (prev, n) not in core_edges:
                offsets.clear()
            distance += builder["meters"](nodes[prev], nodes[n])
        side = route["road_sides"].get(n)
        if side:
            for other, start, first in offsets:
                if first != side and distance - start <= 40:
                    yield other, n, first, side, round(distance - start, 2), other == route["nodes"][0]
            offsets.append((n, distance, side))


def experiment():
    OUT.mkdir(exist_ok=True)
    elements = json.loads((TMP / "osm-tol-raw.json").read_text(encoding="utf8"))["elements"]
    old = json.loads((SCRIPTS.parent / "public/data/toll-gates.geojson").read_text(encoding="utf8"))["features"]
    nodes = {e["id"]: e for e in elements if e["type"] == "node"}
    ways = {e["id"]: e for e in elements if e["type"] == "way"}
    core_edges = {(a, b) for w in ways.values() if w["tags"].get("highway") == "motorway_link"
                  for u, v in zip(w["nodes"], w["nodes"][1:]) for a, b in ((u, v), (v, u))}
    summary, changes, crossings, living = [], [], [], []
    for limit in LIMITS:
        label = str(limit) if limit else "baseline"
        cap = 60 if limit else 12
        timings = []
        for _ in range(3):
            start = perf_counter()
            features, audit = builder["build"](elements, max_ways=cap, max_meters=limit, audit_trails=True)
            timings.append(perf_counter() - start)
        candidates = {r["id"]: r for r in audit if r["reason"] == "candidate"}
        samples = compare(old, features)
        if not limit:
            baseline = candidates
            original = samples
            snapshot = json.loads((TMP / "toll-access-candidate.geojson").read_text(encoding="utf8"))
            if snapshot["features"] != features:
                raise ValueError("Baseline berbeda dari snapshot Tahap D")
        (OUT / (label + ".geojson")).write_text(json.dumps(dict(type="FeatureCollection",
            attribution="© OpenStreetMap contributors, ODbL", features=features), ensure_ascii=False), encoding="utf8")
        ranked = ranking(candidates, samples)
        save("ranking-" + label, ranked)
        for task in ("format", "research"):
            subset = [r for r in ranked if r["task"] == task]
            save(task + "-" + label, subset, ranked[0])
        save("shadow-" + label, samples)
        counts = Counter(r["access_type"] for r in candidates.values())
        added = candidates.keys() - baseline.keys()
        lost = baseline.keys() - candidates.keys()
        changed = {k for k in candidates.keys() & baseline.keys()
                   if candidates[k]["access_type"] != baseline[k]["access_type"]}
        scores = {(r["lat"], r["lon"]): r["new_score"] for r in samples}
        summary.append(dict(config=label, max_ways=cap, entry=counts["entry"], exit=counts["exit"],
                            both=counts["both"], usable=counts["entry"] + counts["both"],
                            unresolved=sum(r["reason"] == "unresolved_link" for r in audit),
                            added=len(added), lost=len(lost), changed=len(changed),
                            lost_gate_names=sum(bool(set(baseline[k]["gate_names"]) - set(candidates[k]["gate_names"]))
                                                for k in candidates.keys() & baseline.keys()),
                            score_changes=sum(scores[r["lat"], r["lon"]] != r["new_score"] for r in original),
                            seconds=round(median(timings), 4), runs=[round(t, 4) for t in timings]))
        print(summary[-1])
        for key in sorted(added | lost | changed):
            r = baseline[key] if key in lost else candidates[key]
            kind = "entry" if "entry" in r["paths"] else "exit"
            route = min(r["paths"][kind], key=lambda p: p["meters"])
            changes.append(dict(config=label, osm_ref=r["osm_ref"], before=baseline.get(key, {}).get("access_type"),
                                after=candidates.get(key, {}).get("access_type"), lat=r["lat"], lon=r["lon"],
                                name=r["name"], gate_names=r["gate_names"], road_class=r["road_class"],
                                highway=r["highway_name"], direction=kind, meters=round(route["meters"], 2),
                                way_count=len(route["links"]), map=r["map"], osm=r["osm"], ways=route["links"],
                                road_ways=r["road_ways"], motorway_ways=r["motorway_ways"], osm_hint=r["osm_hint"]))
        for key, r in candidates.items():
            if not limit and r["road_class"] == "living_street" and "entry" in r["paths"]:
                for w in r["road_ways"]:
                    path = ways[w]["nodes"]
                    length = sum(builder["meters"](nodes[a], nodes[b]) for a, b in zip(path, path[1:]))
                    living.append(dict(osm_ref=r["osm_ref"], name=r["name"], lat=r["lat"], lon=r["lon"],
                                       source_way=w, meters=round(length, 2), map=r["map"], osm=r["osm"]))
            for kind, routes in r["paths"].items():
                for route in routes:
                    for a, b, first, second, distance, endpoint in crossing_pairs(route, nodes, core_edges):
                        crossings.append(dict(config=label, osm_ref=r["osm_ref"], direction=kind, added=key in added,
                                              a=a, b=b, first=first, second=second, meters=distance,
                                              includes_start=endpoint, path=route["links"]))
    for name, rows in (("summary", summary), ("changes", changes), ("crossings", crossings), ("living", living)):
        if rows:
            save(name, rows)


if __name__ == "__main__":
    experiment()
