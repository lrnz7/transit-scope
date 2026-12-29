import json
import runpy
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
future = runpy.run_path(str(ROOT / "scripts/build-toll-roads-planned.py"))
active = runpy.run_path(str(ROOT / "scripts/build-toll-roads.py"))
a, b, c = (106.8, -6.2), (106.81, -6.2), (106.82, -6.2)


def feature(key, points, status="construction", **tags):
    props = {"id": key, "highway": status, status: "motorway", "toll": "yes", **tags}
    return dict(type="Feature", properties=props, geometry=dict(type="LineString", coordinates=points))


class FutureToll(unittest.TestCase):
    def test_determinism_and_dates(self):
        ways = [feature("b", [a, b], "proposed"),
                feature("a", [b, c], proposed="motorway", check_date="2026-03-17")]
        content, audit = future["build"](ways, [], None)
        self.assertEqual(content, future["build"](ways[::-1], [], None)[0])
        self.assertTrue(content.endswith(b"\n"))
        self.assertNotIn(b"\r", content)
        self.assertTrue(all(row["drift_m"] <= 3 for row in audit))
        items = [f["properties"] for f in json.loads(content)["features"]]
        self.assertEqual([p["status"] for p in items], ["construction", "proposed"])
        self.assertEqual(items[0]["check_date"], "2026-03-17")
        self.assertIsNone(items[0]["osm_source_date"])
        self.assertNotIn("check_date", items[1])

    def test_overlap_reversed_duplicate_and_crossing(self):
        crossing = [(106.805, -6.21), (106.805, -6.19)]
        ways = [feature("a", [c, b, a]), feature("b", crossing),
                feature("c", crossing[::-1]), feature("d", [b, c], toll=None),
                feature("e", [a, b], "motorway")]
        _, audit = future["build"](ways, [feature("active", [a, b])], None)
        self.assertEqual([r["decision"] for r in audit], [
            "skip_active_overlap", "include", "skip_duplicate", "skip_unverified_toll", "skip_unsupported"])

    def test_future_roads_cannot_connect_an_isolated_ramp(self):
        roads = active["clean"]([feature("active", [a, b], "motorway")])
        ramp = active["clean"]([feature("link", [c, (106.83, -6.2)], "motorway_link")])
        for status in ("construction", "proposed"):
            bridge = feature("bridge", [b, c], status)
            compiled = json.loads(future["build"]([bridge], [], None)[0])["features"]
            extra = active["clean"]([bridge, *compiled])
            self.assertEqual(extra, [])
            self.assertEqual(active["connected"](roads + extra, ramp + extra), [])

    def test_active_builder_reads_only_active_sources(self):
        files = []
        def read(path):
            files.append(path.name)
            return b'{"features":[]}'
        with patch.object(Path, "read_bytes", read), patch.object(Path, "write_bytes",
                 side_effect=AssertionError("unexpected write")), self.assertRaisesRegex(ValueError, "Empty toll network"):
            active["main"]()
        self.assertEqual(files, ["toll-roads-active-raw.geojson", "toll-roads-links-raw.geojson", "toll-gates.geojson"])

    def test_production_is_disjoint(self):
        def read(name):
            return json.loads((ROOT / "public/data" / name).read_bytes())["features"]
        roads = read("toll-roads.geojson")
        planned = read("toll-roads-planned.geojson")
        self.assertEqual(active["clean"](roads + planned), active["clean"](roads))
        index = future["STRtree"]([future["line"](r["geometry"]["coordinates"]) for r in roads])
        for road in planned:
            self.assertFalse(future["overlaps"](future["line"](road["geometry"]["coordinates"]), index))
