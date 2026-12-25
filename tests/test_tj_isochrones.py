from contextlib import redirect_stdout
import gzip
from io import StringIO
import json
from pathlib import Path
import sys
from time import perf_counter
import unittest

import shapely as sh

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from tj_isochrones import (ATTRIBUTION, HUBS, RADII, accessible, audit, dissolve,
                           load_stops, platform_zones, polygon, validate, validate_rings)
from walk_network import METRIC, WGS


def grid():
    x, y = METRIC.transform(106.8, -6.2)

    def xy(i, j):
        return WGS.transform(x + i * 100, y + j * 100)

    axis = range(-15, 16)
    rows = [[(1000 + i * 31 + j, *xy(i, j)) for i in axis] for j in axis]
    return [xy(-1, 0), xy(1, 0)], rows + list(zip(*rows))


def benchmark():
    origins, ways = grid()
    empty = sh.STRtree([])
    start = perf_counter()
    platforms = {str(i): platform_zones(xy, ways, empty, empty) for i, xy in enumerate(origins)}
    features = dissolve("synthetic", platforms)
    raw = json.dumps({"type": "FeatureCollection", "features": features},
                     separators=(",", ":")).encode()
    print("SYNTHETIC 31x31 grid, 2 platforms, 3 zones:", round(perf_counter() - start, 3),
          "s,", len(raw), "bytes,", len(gzip.compress(raw)), "gzip")
    return features


class TestTj(unittest.TestCase):
    def setUp(self):
        self.key = HUBS[0]
        self.groups = {self.key: [{"properties": {"stop_id": i}} for i in ("a", "b")]}
        self.rings = {r: sh.box(106.8, -6.2, round(106.8 + r / 100000, 5), -6.19) for r in RADII}
        self.data = {"type": "FeatureCollection", "snapshot": "test", "stops_sha256": "test",
                     "attribution": ATTRIBUTION,
                     "features": dissolve(self.key, {"b": self.rings, "a": self.rings})}

    def check(self):
        return validate(self.data, self.groups, "test")[self.key]

    def test_overlap_counted_once(self):
        self.assertTrue(self.check()[800].equals(sh.box(106.8, -6.2, 106.808, -6.19)))

    def test_partial_overlap_preserves_both_sides(self):
        other = {r: sh.box(106.804, -6.2, 106.815, -6.19) for r in RADII}
        self.data["features"] = dissolve(self.key, {"a": self.rings, "b": other})
        self.assertTrue(self.check()[800].equals(sh.box(106.8, -6.2, 106.815, -6.19)))

    def test_no_bridge_between_platforms(self):
        other = {r: sh.box(106.814, -6.2, 106.815, -6.19) for r in RADII}
        self.data["features"] = dissolve(self.key, {"a": self.rings, "b": other})
        rings = self.check()
        self.assertEqual(rings[1200].geom_type, "MultiPolygon")
        self.assertFalse(accessible(rings, sh.Point(106.813, -6.195), 50, 1200))
        self.assertTrue(accessible(rings, sh.Point(106.814, -6.195), 50, 800))

    def test_euclidean_only_if_zones_absent(self):
        for radius in RADII:
            self.assertTrue(accessible(None, None, radius, radius))
            self.assertFalse(accessible(None, None, radius + .01, radius))
        with self.assertRaises(ValueError):
            accessible(None, None, 10, 400)

    def test_stale_or_partial(self):
        with self.assertRaises(ValueError):
            validate(self.data, self.groups, "new")
        self.data["features"].pop()
        with self.assertRaises(ValueError):
            self.check()

    def test_duplicate_wrong_platform_and_radius(self):
        p = self.data["features"][0]["properties"]
        for field, value in (("stop_ids", ["a"]), ("cluster_id", "other"),
                             ("ringMeters", 400), ("ringMeters", 1000)):
            original = p[field]
            p[field] = value
            with self.assertRaises(ValueError):
                self.check()
            p[field] = original

    def test_non_nested_and_open(self):
        feature = self.data["features"][0]
        feature["geometry"] = json.loads(sh.to_geojson(sh.box(106.7, -6.2, 106.71, -6.19)))
        with self.assertRaises(ValueError):
            self.check()
        feature["geometry"]["coordinates"][0].pop()
        with self.assertRaisesRegex(ValueError, "Open"):
            self.check()

    def test_snap_across_wall_rejected(self):
        origins, ways = grid()
        x, y = METRIC.transform(*origins[0])
        wall = sh.LineString([(x - 40, y + 5), (x + 40, y + 5)])
        with self.assertRaisesRegex(ValueError, "Unsafe snap"):
            platform_zones(WGS.transform(x + 20, y + 10), ways, sh.STRtree([wall]), sh.STRtree([]))

    def test_synthetic_network(self):
        rings = {f["properties"]["ringMeters"]: polygon(f["geometry"]) for f in benchmark()}
        validate_rings("synthetic", rings)
        self.assertLess(rings[800].area, rings[1000].area)
        self.assertLess(rings[1000].area, rings[1200].area)

    def test_scope(self):
        groups, _ = load_stops()
        with redirect_stdout(StringIO()):
            counts = audit(groups)
        self.assertEqual([counts[k] for k in ("brt", "outside_stops", "outside",
                                               "served_2+", "boardable_2+", "boardable_3+")],
                         [248, 416, 415, 69, 68, 13])


if __name__ == "__main__":
    unittest.main()
