"""Convert a static GTFS feed to optional TransitScope bus layers."""

import argparse
import csv
import json
from pathlib import Path
from zipfile import BadZipFile, ZipFile
from zipfile import Path as ZipPath


def rows(files, name, required, columns=""):
    with files[name].open("r", encoding="utf-8-sig", newline="") as raw:
        reader = csv.DictReader(raw)
        keys = required.split()
        missing = set(keys + columns.split()) - set(reader.fieldnames or [])
        if missing:
            raise ValueError(f"{name}: kolom tidak ada {sorted(missing)}")
        for row in reader:
            if None in row or None in row.values():
                raise ValueError(f"{name}:{reader.line_num}: jumlah kolom tidak sesuai")
            if any(not row[key].strip() for key in keys):
                raise ValueError(f"{name}:{reader.line_num}: nilai wajib kosong")
            yield row


def position(row, prefix, key):
    try:
        xy = [float(row[prefix + "_lon"]), float(row[prefix + "_lat"])]
    except ValueError as exc:
        raise ValueError(f"{key}: koordinat tidak valid") from exc
    if not (106.2 <= xy[0] <= 107.35 and -6.95 <= xy[1] <= -5.85):
        raise ValueError(f"{key}: koordinat di luar Jabodetabek {xy}")
    return [round(value, 5) for value in xy]


def feature(kind, coords, props):
    return {
        "type": "Feature",
        "geometry": {"type": kind, "coordinates": coords},
        "properties": props,
    }


BRT_CODES = {str(i) for i in range(1, 15)}
# S21, S22 dan D21 beralih dari Transjabodetabek ke Non-BRT.
NONBRT_CODES = {"S21": "1X", "S22": "7X", "D21": "8P"}


def public_shape_id(sid, route_ids):
    prefix, sep, suffix = sid.partition("-")
    if sep and prefix in route_ids and prefix in NONBRT_CODES:
        return NONBRT_CODES[prefix] + sep + suffix
    return sid


def category(code):
    if code in NONBRT_CODES.values():
        return "nonbrt"
    if code in BRT_CODES:
        return "brt"
    if code.startswith(("B", "D", "S", "T", "P")):
        return "transjabo"
    return "nonbrt"


def convert(files, selected, split):
    for name in ("routes.txt", "trips.txt", "shapes.txt", "stops.txt"):
        if name not in files:
            raise ValueError(f"{name} tidak ditemukan")

    groups = ("brt", "transjabo", "nonbrt") if split else ("",)
    outputs = {group: {"routes": [], "stops": []} for group in groups}
    routes = {}
    group_of = {}
    public_ids = set()
    filtered = bool(selected or split)
    for row in rows(files, "routes.txt", "route_id"):
        rid = row["route_id"]
        short = row.get("route_short_name", "")
        code = (short.strip() or rid.strip()).upper()
        if code.startswith("JAK") or rid.strip().upper().startswith("JAK"):
            filtered = True
            continue
        code = NONBRT_CODES.get(code, code)
        group = category(code) if split else ""
        if selected and selected.isdisjoint((rid, short, code)):
            continue
        if rid in routes:
            raise ValueError(f"route_id duplikat {rid}")
        public_id = code if NONBRT_CODES.get(rid) == code else rid
        if public_id in public_ids:
            raise ValueError(f"route_id publik duplikat {public_id}")
        public_ids.add(public_id)
        group_of[rid] = group
        routes[rid] = dict(
            route_id=public_id,
            route_short_name=NONBRT_CODES.get(short.strip().upper(), short),
            route_long_name=row.get("route_long_name", ""),
            route_color=row.get("route_color", "").lstrip("#"),
        )

    trips, shape_routes = {}, {}
    for row in rows(files, "trips.txt", "route_id trip_id"):
        rid, tid = row["route_id"], row["trip_id"]
        if rid not in routes:
            continue
        sid = row.get("shape_id", "").strip()
        if not sid or tid in trips:
            raise ValueError(f"{tid}: shape_id kosong atau trip_id duplikat")
        trips[tid] = rid
        shape_routes.setdefault(sid, set()).add(rid)
    if not trips:
        raise ValueError("Tidak ada perjalanan untuk rute yang dipilih")

    shapes = {sid: {} for sid in shape_routes}
    for row in rows(files, "shapes.txt", "shape_id shape_pt_sequence shape_pt_lon shape_pt_lat"):
        sid = row["shape_id"]
        if sid not in shapes:
            continue
        seq = int(row["shape_pt_sequence"])
        if seq < 0 or seq in shapes[sid]:
            raise ValueError(f"{sid}: shape_pt_sequence tidak valid {seq}")
        shapes[sid][seq] = position(row, "shape_pt", sid)

    for sid, points in shapes.items():
        coords = [points[i] for i in sorted(points)]
        if len(coords) < 2 or all(xy == coords[0] for xy in coords):
            raise ValueError(f"{sid}: perlu minimal dua titik berbeda")
        for group, output in outputs.items():
            ids = sorted(r for r in shape_routes[sid] if group_of[r] == group)
            if ids:
                props = dict(routes[ids[0]], shape_id=public_shape_id(sid, ids),
                             other_routes=[routes[r] for r in ids[1:]])
                output["routes"].append(feature("LineString", coords, props))

    stop_routes = {}
    mapped = "stop_times.txt" in files
    if mapped:
        for row in rows(files, "stop_times.txt", "trip_id stop_id"):
            if row["trip_id"] in trips:
                stop_routes.setdefault(row["stop_id"], set()).add(trips[row["trip_id"]])

    stops = {}
    for row in rows(files, "stops.txt", "stop_id", "stop_lon stop_lat"):
        key = row["stop_id"]
        if mapped and key not in stop_routes:
            continue
        if not mapped and (filtered or row.get("location_type", "") not in ("", "0")):
            continue
        props = dict(
            stop_id=key,
            stop_name=row.get("stop_name") or key,
            route_ids=sorted(stop_routes.get(key, ())),
        )
        point = feature("Point", position(row, "stop", key), props)
        if stops.setdefault(key, point) != point:
            raise ValueError(f"{key}: data halte bertentangan")
    missing = stop_routes.keys() - stops.keys()
    if missing:
        raise ValueError(f"stop_id tidak ditemukan: {min(missing)}")
    if not mapped:
        print("Tanpa stop_times.txt, relasi rute tidak diketahui." +
              (" Filter aktif, halte dilewati." if filtered else ""))
    for stop in stops.values():
        props = stop["properties"]
        for group, output in outputs.items():
            ids = [r for r in props["route_ids"] if group_of[r] == group]
            if ids or not mapped:
                codes = sorted(routes[r]["route_id"] for r in ids)
                output["stops"].append(dict(stop, properties=dict(props, route_ids=codes)))
    return {
        "-".join(filter(None, ("bus", group, name))): data
        for group, output in outputs.items()
        for name, data in output.items()
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path, help="Folder atau ZIP GTFS")
    parser.add_argument("--split-categories", action="store_true", help="Pisahkan BRT, Non-BRT dan Transjabodetabek")
    parser.add_argument("--routes", help="route_id atau route_short_name, dipisahkan koma")
    parser.add_argument("--output", type=Path, default=Path(__file__).resolve().parents[1] / "public/data")
    args = parser.parse_args()
    selected = {s.strip() for s in (args.routes or "").split(",") if s.strip()}
    if args.routes is not None and not selected:
        parser.error("--routes kosong")
    try:
        if args.input.is_dir():
            outputs = convert({p.name: p for p in args.input.glob("*.txt")}, selected, args.split_categories)
        else:
            with ZipFile(args.input) as archive:
                roots = [
                    n.removesuffix("routes.txt")
                    for n in archive.namelist()
                    if Path(n).name == "routes.txt" and "__MACOSX" not in n
                ]
                if len(roots) != 1:
                    raise ValueError("ZIP harus memuat satu routes.txt")
                files = {
                    Path(n).name: ZipPath(archive, n)
                    for n in archive.namelist()
                    if n == roots[0] + Path(n).name
                }
                outputs = convert(files, selected, args.split_categories)
        args.output.mkdir(parents=True, exist_ok=True)
        for name, data in outputs.items():
            path = args.output / (name + ".geojson")
            with path.open("w", encoding="utf-8") as out:
                json.dump(dict(type="FeatureCollection", features=data), out,
                          ensure_ascii=False, separators=(",", ":"))
                out.write("\n")
            print(f"{path} ({len(data)})")
    except (BadZipFile, OSError, ValueError, KeyError, csv.Error) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
