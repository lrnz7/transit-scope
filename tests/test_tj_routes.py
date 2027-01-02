import json
import runpy
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from gtfs_to_geojson import category

ROUTES = {"1X": (3, 67), "7X": (6, 45), "8P": (3, 70)}


def features(name):
    return json.loads((ROOT / "public/data" / (name + ".geojson")).read_bytes())["features"]


class TransitRoutes(unittest.TestCase):
    def test_category(self):
        for code in ROUTES:
            self.assertEqual(category(code), "nonbrt")
        for code in ("B11", "D11", "S11", "T11", "P11"):
            self.assertEqual(category(code), "transjabo")

    def test_audited_feed(self):
        builder = runpy.run_path(str(ROOT / "scripts/build-tj-data.py"))
        routes = {r: dict(route_desc=desc, route_short_name=r)
                  for desc, codes in builder["KNOWN"].items() for r in codes}
        groups = builder["classify"](routes)
        for old, new in (("S21", "1X"), ("S22", "7X"), ("D21", "8P")):
            self.assertEqual(groups[old], "non_brt_regular")
            self.assertEqual(builder["public_codes"]([old]), [new])
        self.assertEqual(groups["P11"], "transjabodetabek")

    def test_production(self):
        for path in (ROOT / "public/data").glob("*.geojson"):
            if path.name.startswith(("bus-", "tj-")):
                self.assertNotRegex(path.read_text(encoding="utf-8"), r"\b(S21|S22|D21)\b", path.name)
        lines = features("bus-nonbrt-routes")
        stops = features("bus-nonbrt-stops")
        scores = features("tj-stops")
        for code, (count, pickups) in ROUTES.items():
            routes = [f["properties"] for f in lines if f["properties"]["route_id"] == code]
            self.assertEqual(len(routes), count)
            self.assertTrue(all(r["route_short_name"] == code for r in routes))
            ids = {f["properties"]["stop_id"] for f in stops if code in f["properties"]["route_ids"]}
            board = [f["properties"] for f in scores if code in f["properties"]["boardable_routes"]]
            self.assertEqual(len(board), pickups)
            self.assertEqual(ids, {p["stop_id"] for p in board})
            self.assertTrue(all("non_brt" in p["boardable_tiers"] for p in board))

    def test_jutpi_pdf_codes(self):
        points = {f["properties"]["key"]: f["properties"]["stops"][0]
                  for f in features("jutpi3") if f["properties"]["key"] in ("S-21", "S-22")}
        for key, code, name in (("S-21", "S21", "Tanjung Duren"), ("S-22", "S22", "Kebon Jeruk")):
            self.assertEqual((points[key]["kode_pdf"], points[key]["nama"]), (code, name))


if __name__ == "__main__":
    unittest.main()
