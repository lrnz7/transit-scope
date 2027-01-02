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
from tj_isochrones import (ATTRIBUTION, HUBS, RADII, RETAINED, accessible, audit, clean_holes, dissolve,
                           load_stops, platform_zones, polygon, select_hubs, validate, validate_rings)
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

    def test_hole_area_in_utm_and_disconnected_parts(self):
        x, y = METRIC.transform(106.8, -6.2)

        def box(offset, size):
            return sh.transform(sh.box(x + offset, y, x + offset + size, y + size),
                                WGS.transform, interleaved=False)

        holes = [box(10, 49), box(80, 50), box(150, 51)]
        outer = sh.box(x - 10, y - 10, x + 220, y + 100)
        shell = sh.transform(outer, WGS.transform, interleaved=False)
        separate = box(400, 2)
        parts = sh.MultiPolygon([sh.Polygon(shell.exterior, [h.exterior for h in holes]), separate])
        result = clean_holes(parts)
        self.assertEqual(len(result.geoms), 2)
        self.assertTrue(result.covers(holes[0]))
        self.assertTrue(result.covers(separate))
        for h in holes[1:]:
            self.assertFalse(result.covers(h.centroid))

    def test_nested_after_filter_and_serialization(self):
        hole = sh.box(106.802, -6.198, 106.8022, -6.1978)
        rings = {r: area.difference(hole) for r, area in self.rings.items()}
        self.data["features"] = dissolve(self.key, {"a": rings, "b": rings})
        self.assertTrue(all(area.covers(hole) for area in self.check().values()))

    def test_mambo_snapshot_area(self):
        path = Path(__file__).resolve().parents[1] / "public/data/tj-isochrones.geojson"
        rings = {f["properties"]["ringMeters"]: polygon(f["geometry"])
                 for f in json.loads(path.read_bytes())["features"]
                 if f["properties"]["cluster_id"] == "H00051P"}
        self.assertEqual(set(rings), set(RADII))
        for ring in rings.values():
            self.assertEqual(round(sh.transform(ring, METRIC.transform, interleaved=False).area), 2893)

    def test_full_selection(self):
        groups, digest = load_stops()
        keys = select_hubs(groups, "full")
        self.assertEqual(len(set(keys)), 315)
        self.assertEqual(len(RETAINED), 38)
        self.assertTrue(RETAINED.keys() <= set(keys))
        self.assertNotIn("B00610P", keys)
        self.assertEqual(sum(groups[k][0]["properties"]["facility_verified_brt"] for k in keys), 248)
        self.assertIn("B06942P", keys)
        self.assertNotIn("B06781P", keys)
        self.assertEqual(select_hubs(groups, "pilot"), HUBS)
        self.data["stops_sha256"] = digest
        for f in self.data["features"]:
            f["properties"]["stop_ids"] = sorted(s["properties"]["stop_id"] for s in groups[self.key])
        with self.assertRaisesRegex(ValueError, "Incomplete full"):
            validate(self.data, groups, digest, "full")
        del groups["B06942P"]
        self.assertEqual(select_hubs(groups, "full"), [key for key in keys if key != "B06942P"])

    def test_retained_stop_must_match_the_original_platform(self):
        groups, _ = load_stops()
        stop = groups["B08052P"][0]
        stop["geometry"]["coordinates"][0] += 0.000001
        with self.assertRaisesRegex(ValueError, "B08052P"):
            select_hubs(groups, "full")
        stop["geometry"]["coordinates"] = RETAINED["B08052P"]
        stop["properties"]["stop_id"] = "replacement"
        with self.assertRaisesRegex(ValueError, "B08052P"):
            select_hubs(groups, "full")

    def test_scope(self):
        groups, _ = load_stops()
        with redirect_stdout(StringIO()):
            counts = audit(groups)
        self.assertEqual([counts[k] for k in ("brt", "outside_stops", "outside",
                                               "served_2+", "boardable_2+", "boardable_3+")],
                         [248, 280, 279, 30, 29, 8])


if __name__ == "__main__":
    unittest.main()
