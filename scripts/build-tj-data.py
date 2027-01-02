"""Build the offline TJ stop layer from the audited static feed (Python 3.11+)."""

import csv
import gzip
import hashlib
import io
import json
import math
import re
from collections import Counter, defaultdict
from datetime import datetime
from itertools import combinations
from pathlib import Path
from zipfile import ZipFile

from gtfs_to_geojson import NONBRT_CODES

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "tmp/transjakarta.zip"
OUTPUT = ROOT / "public/data/tj-stops.geojson"
REPORT = ROOT / "docs/tj-build-report.md"
QUEUE = ROOT / "docs/tj-stop-review-queue.csv"
AUDITED_SHA = "6f0c4f9161f3e930efe72d0cefc205dcbcb5fd74d9b8f013a3343d23131fc297"

# An unchanged description alone cannot authorize a new service on the next feed.
MAIN = {str(i) for i in range(1, 15)}
KNOWN = {
    "BRT": MAIN | set("2A 3F 3H 4D 5C 6A 6B 6V 7F 9A 9C 9N 9ST 10H 13B 13E L13E".split()),
    "Angkutan Umum Integrasi": set("""
        1A 1B 1C 1E 1F 1H 1M 1P 1Q 1R 1W 2B 2P 2Q 3D 3E 4B 4C 4F 4K 5B 5F 5M 5N
        6C 6D 6H 6K 6M 6N 6Q 6T 6U 6W 7A 7B 7C 7D 7E 7P 7Q 7R 7T 7U 7V 7W
        8C 8D 8E 8K 8M 8N 9D 9E 9H 11D 11Q 11W 12A 12B 12P 14A 14B 51ST
    """.split()),
    "Transjabodetabek": set("B11 B21 B25 B41 B51 D11 D21 D41 P11 S11 S21 S22 S61 SH1 SH2 T11 T12 T31".split()),
    "Bus Wisata": {"BW1", "BW2", "BW4"},
    "Royaltrans": set("1K 1T 6P B13 B14 D31 D32 S12 S12R S14 S14R S31 S31R".split()),
    "Rusun": set("2F 2H 3A 3B 3C 4E 10B 11B 11C 11M 11P 11R 12C 12F".split()),
    "Mikrotrans": {"JAK." + suffix for suffix in """
        01 02 03 04 05 06 07 08 09 10 10A 10B 11 12 13 14 15 16 17 18 19 20 21 22
        23 24 25 26 27 28 29 30 31 32 33 34 35 36 37 38 39 40 41 42 43B 43C 44 45
        46 47 48A 49 50 51 52 53 54 56 58 59 60 61 64 71 72 73 74 75 76 77 78A 78B
        79 80 84 85 86 87 88 89 90 93 95 98 99 100 102 105 106 107 108 110A 112 113 115 117 118 120
    """.split()},
}
EXCLUSIONS = {
    "excluded_mikrotrans": (KNOWN["Mikrotrans"], "Mikrotrans (kode rute `JAK`)"),
    "wisata": (KNOWN["Bus Wisata"], "Bus Wisata"),
    "premium": (KNOWN["Royaltrans"], "Royaltrans, layanan premium"),
    "rusun": (KNOWN["Rusun"], "Layanan khusus Rusun"),
    "bandara": ({"SH1", "SH2"}, "Kawasan bandara"),
    "akhir_pekan": ({"9N", "13E", "7T", "51ST"}, "Hanya Sabtu atau Minggu"),
    "pagi_kerja": ({"7R", "7U"}, "Hanya 05.00–06.00 pada hari kerja"),
}
TIERS = {
    "brt_main": "brt",
    "brt_variant_or_cross": "brt",
    "non_brt_regular": "non_brt",
    "transjabodetabek": "transjabodetabek",
}
REVIEW = {"B08047P", "B08048P", "B08301P", "B08302P"}
WEEKEND = {"HL", "HM"}


def rows(archive, table, columns):
    with archive.open(table + ".txt") as data:
        reader = csv.DictReader(io.TextIOWrapper(data, encoding="utf-8-sig", newline=""))
        missing = set(columns.split()) - set(reader.fieldnames or [])
        if missing:
            raise ValueError(f"{table}: kolom hilang {sorted(missing)}")
        for row in reader:
            if None in row or None in row.values():
                raise ValueError(f"{table}:{reader.line_num}: jumlah kolom tidak sesuai")
            yield row


def indexed(archive, table, columns):
    key = columns.split()[0]
    records = {}
    for row in rows(archive, table, columns):
        value = row[key]
        if not value.strip() or value in records:
            raise ValueError(f"{table}: {key} kosong atau duplikat {value!r}")
        records[value] = row
    return records


def classify(routes):
    groups = {}
    for code, route in routes.items():
        desc = route["route_desc"]
        if code not in KNOWN.get(desc, ()) or route["route_short_name"] != code:
            raise ValueError(f"Rute belum diaudit: {code}, {route['route_short_name']}, {desc}")
        if code in NONBRT_CODES:
            groups[code] = "non_brt_regular"
        elif desc == "BRT":
            groups[code] = "brt_main" if code in MAIN else "brt_variant_or_cross"
        elif desc == "Angkutan Umum Integrasi":
            groups[code] = "non_brt_regular"
        elif desc == "Transjabodetabek":
            groups[code] = "transjabodetabek"
    missing = set.union(*KNOWN.values()) - routes.keys()
    if missing:
        raise ValueError(f"Rute hilang: {sorted(missing)}")
    for group, (codes, _) in EXCLUSIONS.items():
        groups.update(dict.fromkeys(codes, group))
    if groups.keys() != routes.keys():
        raise ValueError("Klasifikasi rute tidak lengkap")
    return groups


def coordinates(row):
    try:
        lon, lat = float(row["stop_lon"]), float(row["stop_lat"])
    except (TypeError, ValueError) as exc:
        raise ValueError(f"{row['stop_id']}: koordinat kosong atau bukan angka") from exc
    if not (106.2 <= lon <= 107.35 and -6.95 <= lat <= -5.85):
        raise ValueError(f"{row['stop_id']}: koordinat tidak valid {lon}, {lat}")
    return [lon, lat]


def validate_stops(stops):
    for sid, row in stops.items():
        coordinates(row)
        parent = row["parent_station"]
        if not row["stop_name"].strip() or row["location_type"] not in ("0", "1", ""):
            raise ValueError(f"{sid}: nama atau location_type tidak valid")
        if parent and (stops.get(parent, {}).get("location_type") != "1" or row["location_type"] == "1"):
            raise ValueError(f"{sid}: induk tidak valid {parent}")


def collect_visits(archive, groups, stops):
    trips = indexed(archive, "trips", "trip_id route_id service_id")
    selected = {r for r, group in groups.items() if group in TIERS}
    for tid, trip in trips.items():
        if trip["route_id"] not in groups or trip["service_id"] not in {"SH", "HK", "HL", "HM"}:
            raise ValueError(f"{tid}: rute atau service_id tidak dikenal")
    # Keep every service pattern. One legal pickup is enough, even on the return leg only.
    days = defaultdict(lambda: defaultdict(set))
    boardable = defaultdict(set)
    restricted = Counter()
    seen = set()
    for row in rows(archive, "stop_times", "trip_id stop_id pickup_type"):
        tid, sid = row["trip_id"], row["stop_id"]
        if tid not in trips or sid not in stops:
            raise ValueError(f"Referensi tidak ditemukan: {tid}, {sid}")
        route = trips[tid]["route_id"]
        if route not in selected:
            continue
        if stops[sid]["location_type"] == "1":
            raise ValueError(f"{sid}: induk dipakai langsung sebagai titik naik")
        seen.add(tid)
        days[sid][route].add(trips[tid]["service_id"])
        if row["pickup_type"] in ("", "0"):
            boardable[sid].add(route)
        elif row["pickup_type"] == "1":
            restricted[route, sid] += 1
        else:
            raise ValueError(f"{tid}, {sid}: pickup_type belum didukung")
    if seen != {t for t, trip in trips.items() if trip["route_id"] in selected}:
        raise ValueError("Ada trip terpilih tanpa pemberhentian")
    if {trips[t]["route_id"] for t in seen} != selected:
        raise ValueError("Ada rute terpilih tanpa trip")
    return days, boardable, restricted, len(seen)


def public_codes(routes):
    return sorted(NONBRT_CODES.get(r, r) for r in routes)


def make_features(stops, groups, days, boardable):
    # Establish facility evidence first so a sibling platform can inherit across routes.
    parents = {stops[s]["parent_station"] for s in days if boardable[s] & MAIN} - {""}

    def tiers(routes):
        return sorted({TIERS[groups[r]] for r in routes})

    features = []
    for sid in sorted(days):
        stop = stops[sid]
        parent = stop["parent_station"]
        served, allowed = days[sid], boardable[sid]
        review = not parent and bool(served.keys() & MAIN)
        if sid in REVIEW and not review:
            raise ValueError(f"{sid}: status induk berubah, audit ulang fasilitas")
        verified = parent in parents
        props = dict(
            stop_id=sid, stop_name=stop["stop_name"], parent_station=parent,
            cluster_id=parent or sid, location_type=stop["location_type"],
            is_boardable=bool(allowed), served_routes=public_codes(served),
            boardable_routes=public_codes(allowed), dropoff_only_routes=public_codes(served.keys() - allowed),
            served_tiers=tiers(served), boardable_tiers=tiers(allowed),
            brt_main_corridors=sorted(allowed & MAIN),
            facility_verified_brt=verified, facility_weight=1.0 if verified else 0.6,
            needs_review=review,
            review_reason="Koridor utama tanpa induk. Verifikasi peron BRT sebelum menaikkan bobot." if review else None,
            estimate_mode="euclidean",
            weekend_only_routes=public_codes(r for r, services in served.items() if services <= WEEKEND),
        )
        features.append(dict(type="Feature", properties=props,
                             geometry=dict(type="Point", coordinates=coordinates(stop))))
    return features


def name_key(name):
    # Direction and number may identify opposite sides. Use this key only for review.
    text = re.sub("[^a-z0-9]+", " ", name.casefold()).strip()
    text = re.sub("^(sbr|seberang) ", "", text).split(" arah ")[0]
    return re.sub(" [0-9]{1,2}$", "", text).strip()


def distance(a, b):
    lon, lat = map(math.radians, a)
    x, y = map(math.radians, b)
    h = math.sin((y - lat) / 2) ** 2 + math.cos(lat) * math.cos(y) * math.sin((x - lon) / 2) ** 2
    return 2 * 6371008.8 * math.asin(math.sqrt(h))


def review_queue(features):
    by_coord, independent = defaultdict(list), defaultdict(list)
    props, points = {}, {}
    records = []
    for feature in features:
        p = feature["properties"]
        sid = p["stop_id"]
        props[sid] = p
        points[sid] = tuple(feature["geometry"]["coordinates"])
        by_coord[points[sid]].append(sid)
        if p["needs_review"]:
            records.append(("brt_without_parent", sid, "", "", p["review_reason"]))
        key = name_key(p["stop_name"])
        if not p["parent_station"] and key:
            independent[key].append(sid)

    for ids in by_coord.values():
        for a, b in combinations(ids, 2):
            records.append(("same_coordinates", a, b, "0.00", "Koordinat identik, periksa peron dan induk."))
    for ids in independent.values():
        for a, b in combinations(ids, 2):
            meters = distance(points[a], points[b])
            if meters <= 25:
                records.append(("similar_name", a, b, f"{meters:.2f}", "Nama mirip, periksa arah dan sisi jalan."))

    output = io.StringIO()
    writer = csv.writer(output, lineterminator="\n")
    writer.writerow(["reason", "stop_id", "stop_name", "parent_station", "other_stop_id",
                     "other_stop_name", "other_parent_station", "distance_m", "note"])
    for reason, a, b, meters, note in sorted(records):
        other = props.get(b, {})
        writer.writerow([reason, a, props[a]["stop_name"], props[a]["parent_station"], b,
                         other.get("stop_name", ""), other.get("parent_station", ""), meters, note])
    return output.getvalue(), Counter(row[0] for row in records)


def build_report(digest, timestamp, groups, features, restricted, trip_count, transfers, sizes, queue):
    stops = {f["properties"]["stop_id"]: f["properties"] for f in features}
    all_stops = list(stops.values())
    main = [p for p in all_stops if p["brt_main_corridors"]]
    verified = [p for p in all_stops if p["facility_verified_brt"]]
    weekend = [p for p in all_stops if p["weekend_only_routes"] == p["served_routes"]]
    allowed = sum(p["is_boardable"] for p in all_stops)
    selected = sum(g in TIERS for g in groups.values())
    download = "22 Desember 2026" if digest == AUDITED_SHA else "belum diverifikasi"
    lines = [
        "# Hasil build data TransJakarta Tahap 1B", "",
        f"Sumber `tmp/transjakarta.zip`. Waktu internal routes.txt {timestamp} waktu Jakarta. "
        f"Tanggal unduh {download}. Arsip tidak mencantumkan versi feed.", "",
        f"SHA-256 sumber `{digest}`", "",
        f"Sebanyak **{selected} rute masuk** dan **{len(groups) - selected} rute keluar**. "
        f"Seluruh {trip_count} trip terpilih dipakai, termasuk pola HL dan HM.", "",
        "## Titik dan fasilitas", "",
        "| Ukuran | Jumlah |", "| --- | ---: |",
        f"| ID aktif | {len(stops)} |",
        f"| ID yang mengizinkan naik | {allowed} |",
        f"| ID hanya untuk turun | {len(stops) - allowed} |",
        f"| Lokasi menurut cluster_id | {len({p['cluster_id'] for p in all_stops})} |",
        f"| location_type kosong yang dipertahankan | {sum(not p['location_type'] for p in all_stops)} |",
        f"| ID koridor utama yang mengizinkan naik | {len(main)} |",
        f"| ID koridor utama berinduk | {sum(bool(p['parent_station']) for p in main)} |",
        f"| Induk BRT terverifikasi | {len({p['parent_station'] for p in verified})} |",
        f"| Seluruh ID berbobot 1,00 | {len(verified)} |",
        f"| Seluruh ID berbobot 0,60 | {len(stops) - len(verified)} |",
    ]
    for tier, label in [("non_brt", "Non-BRT"), ("transjabodetabek", "Transjabodetabek")]:
        for field, scope in [("served_tiers", "dilayani"), ("boardable_tiers", "boleh naik")]:
            lines.append(f"| ID {label} berbobot 1,00 ({scope}) | {sum(tier in p[field] for p in verified)} |")
    lines += [
        "", "Satu ID dapat mewakili beberapa layanan. Pewarisan mengikuti induk koridor utama "
        "yang mengizinkan naik. Koordinat setiap anak tetap utuh.", "",
        f"`public/data/tj-stops.geojson` berukuran {sizes[0]} byte. Estimasi gzip level 9 sebesar {sizes[1]} byte.",
        "", "## Pembatasan naik", "",
        f"Ada {sum(restricted.values())} kunjungan dengan `pickup_type=1`. Satu kunjungan lain yang "
        "mengizinkan naik sudah cukup untuk mempertahankan akses pada pasangan rute dan ID yang sama.",
        "", "| Rute | ID | Kunjungan tanpa izin naik | Status pasangan |", "| --- | --- | ---: | --- |",
    ]
    for (r, sid), count in sorted(restricted.items()):
        r = NONBRT_CODES.get(r, r)
        status = "Boleh naik" if r in stops[sid]["boardable_routes"] else "Hanya turun"
        lines.append(f"| {r} | {sid} | {count} | {status} |")
    lines += ["", f"## Titik yang hanya aktif pada HL atau HM ({len(weekend)})", "",
              "HL berlaku Sabtu dan Minggu, HM hanya Minggu. Skor mencakup gabungan semua hari.", "",
              "| ID | Nama | Rute |", "| --- | --- | --- |"]
    for p in weekend:
        lines.append(f"| {p['stop_id']} | {p['stop_name']} | {', '.join(p['served_routes'])} |")
    lines += [
        "", "## Pemeriksaan manual", "",
        f"[Antrean pemeriksaan](tj-stop-review-queue.csv) mencatat {queue['brt_without_parent']} titik utama "
        f"tanpa induk, {queue['same_coordinates']} pasangan berkoordinat sama dan {queue['similar_name']} "
        "pasangan mandiri bernama mirip hingga 25 m. Tidak ada penggabungan spasial.", "",
        "Titik utama yang tetap berbobot 0,60 meliputi " +
        ", ".join(p["stop_id"] for p in all_stops if p["needs_review"]) + ".",
        "Dua titik Manggarai Temporer dipakai juga oleh 6M dan B25.", "",
        f"Sebanyak {len(transfers)} pasangan berikut dari `transfers.txt` tetap terpisah. "
        "Waktu minimum dan jalur perpindahan belum tervalidasi.", "",
        "| Induk pertama | Induk kedua |", "| --- | --- |",
    ]
    lines.extend(f"| {a} | {b} |" for a, b in transfers)
    reasons = {
        "brt_main": "BRT Koridor 1–14",
        "brt_variant_or_cross": "BRT lintas atau cabang terpilih",
        "non_brt_regular": "Angkutan Umum Integrasi reguler",
        "transjabodetabek": "Transjabodetabek reguler",
        **{g: reason for g, (_, reason) in EXCLUSIONS.items()},
    }
    for title, categories in [("Rute masuk", TIERS), ("Rute keluar", EXCLUSIONS)]:
        lines += ["", "## " + title, "", "| Kelompok | Alasan | Jumlah | Seluruh kode |",
                  "| --- | --- | ---: | --- |"]
        for g in categories:
            codes = public_codes(r for r in groups if groups[r] == g)
            codes.sort(key=lambda r: re.sub(r"\d+", lambda m: m[0].zfill(4), r))
            lines.append(f"| {g} | {reasons[g]} | {len(codes)} | {', '.join(codes)} |")
    return "\n".join(lines) + "\n"


def main():
    digest = hashlib.sha256(SOURCE.read_bytes()).hexdigest()
    with ZipFile(SOURCE) as archive:
        timestamp = datetime(*archive.getinfo("routes.txt").date_time).isoformat(" ")
        groups = classify(indexed(archive, "routes", "route_id route_short_name route_desc"))
        stops = indexed(archive, "stops", "stop_id stop_name parent_station location_type stop_lon stop_lat")
        validate_stops(stops)
        days, boardable, restricted, trip_count = collect_visits(archive, groups, stops)
        transfers = sorted({tuple(sorted((r["from_stop_id"], r["to_stop_id"])))
                            for r in rows(archive, "transfers", "from_stop_id to_stop_id")})

    # Finish validation and rendering before replacing any of the three outputs.
    features = make_features(stops, groups, days, boardable)
    collection = dict(type="FeatureCollection", features=features)
    payload = (json.dumps(collection, ensure_ascii=False, allow_nan=False, separators=(",", ":")) + "\n").encode()
    sizes = len(payload), len(gzip.compress(payload, compresslevel=9, mtime=0))
    csv_text, queue = review_queue(features)
    report = build_report(digest, timestamp, groups, features, restricted, trip_count, transfers, sizes, queue)
    OUTPUT.write_bytes(payload)
    QUEUE.write_text(csv_text, encoding="utf-8", newline="\n")
    REPORT.write_text(report, encoding="utf-8", newline="\n")
    print(f"TJ: {len(features)} ID aktif, {sum(bool(boardable[s]) for s in days)} boleh naik, "
          f"{sizes[0]} byte, gzip {sizes[1]} byte")


if __name__ == "__main__":
    main()
