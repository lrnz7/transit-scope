import csv
import json
import math
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def nearest(lon, lat, features):
    def distance(feature):
        x, y = feature["geometry"]["coordinates"]
        dx = (x - lon) * math.cos((y + lat) * math.pi / 360)
        return math.pi * 6371008.8 / 180 * math.hypot(dx, y - lat)

    feature = min(features, key=distance)
    meters = distance(feature)
    score = math.floor(100 * max(0, 1 - meters / 5000) + 0.5)
    props = feature["properties"]
    x, y = feature["geometry"]["coordinates"]
    return dict(id=props["id"], name=props["name"], lat=y, lon=x,
                meters=math.floor(meters + 0.5), score=score)


def compare(old, new):
    entries = [f for f in new if f["properties"]["access_type"] in {"entry", "both"}]
    if not entries or not old:
        raise ValueError("Both datasets must contain usable access points")
    rows = []
    for i in range(15):
        for j in range(20):
            lon, lat = (106460 + 38 * j) / 1000, (-607 - 4 * i) / 100
            row = dict(lat=lat, lon=lon, map=f"https://www.google.com/maps?q={lat},{lon}")
            for prefix, group in (("old", old), ("new", entries)):
                for k, v in nearest(lon, lat, group).items():
                    row[f"{prefix}_{k}"] = v
            row["delta"] = row["new_score"] - row["old_score"]
            row["delta_m"] = row["new_meters"] - row["old_meters"]
            rows.append(row)
    return sorted(rows, key=lambda r: (-abs(r["delta"]), -abs(r["delta_m"])))


def main():
    def read(path):
        return json.loads((ROOT / path).read_text(encoding="utf8"))["features"]

    rows = compare(read("public/data/toll-gates.geojson"), read("tmp/toll-access-candidate.geojson"))
    with (ROOT / "tmp/toll-shadow-compare.csv").open("w", newline="", encoding="utf-8-sig") as out:
        writer = csv.DictWriter(out, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)
    print(Counter("up" if r["delta"] > 0 else "down" if r["delta"] < 0 else "same" for r in rows))
    for r in rows[:15]:
        print(r["lat"], r["lon"], r["old_name"] or r["old_id"], r["old_meters"],
              r["new_name"] or r["new_id"], r["new_meters"], r["old_score"], r["new_score"], r["delta"])


if __name__ == "__main__":
    main()
