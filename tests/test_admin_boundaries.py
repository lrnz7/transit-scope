import json
import runpy
import unittest
from pathlib import Path

import shapely as shp

builder = runpy.run_path(str(Path(__file__).resolve().parents[1] / "scripts/build-admin-boundaries.py"))
assemble = builder["assemble"]
simplify = builder["simplify"]


def way(key, points, role="outer"):
    return dict(type="way", ref=key, role=role, geometry=[dict(lon=x, lat=y) for x, y in points])


class AdminBoundariesTest(unittest.TestCase):
    def test_reverse_ways_hole_island_and_non_boundary_members(self):
        members = [way(1, [(0, 0), (3, 0), (3, 3)]), way(2, [(0, 0), (0, 3), (3, 3)]),
                   way(3, shp.box(1, 1, 2, 2).exterior.coords, "inner"),
                   way(4, shp.box(5, 5, 6, 6).exterior.coords),
                   dict(type="node", role="admin_centre"), dict(type="node", role="label"),
                   dict(type="relation", role="subarea")]
        geom = assemble(dict(id=7, members=members))
        self.assertEqual(len(geom.geoms), 2)
        self.assertEqual(geom.area, 9)
        self.assertFalse(geom.covers(shp.Point(1.5, 1.5)))
        self.assertTrue(geom.covers(shp.Point(5.5, 5.5)))
        self.assertEqual(geom.wkb, assemble(dict(id=7, members=members[::-1])).wkb)

    def test_partial_or_invalid_members_fail(self):
        shell = way(1, shp.box(0, 0, 3, 3).exterior.coords)
        for members in [[shell, shell], [way(2, [(0, 0), (1, 0)])],
                        [shell, way(3, shp.box(5, 5, 6, 6).exterior.coords, "inner")],
                        [dict(shell, geometry=[None, None])], [dict(shell, type="relation")]]:
            with self.assertRaises(ValueError):
                assemble(dict(id=7, members=members))
        for data in [dict(remark="timeout"), dict(elements=[])]:
            with self.assertRaises(ValueError):
                builder["regions"](data)

    def test_simplification_preserves_coverage_and_holes(self):
        seam = [(1, 0), (1.000001, 0.0001), (1, 0.0002), (1, 1)]
        left = shp.Polygon([(0, 0), *seam, (0, 1)]).difference(shp.box(.2, .2, .4, .4))
        right = shp.Polygon([*seam, (2, 1), (2, 0)])
        a, b = simplify([left, right])
        self.assertTrue(a.touches(b))
        self.assertTrue(a.union(b).equals(left.union(right)))
        self.assertLess(shp.get_num_coordinates(a), shp.get_num_coordinates(left))
        with self.assertRaises(ValueError):
            simplify([left, left])

    def test_deterministic_encoding(self):
        selected = {5802438: shp.box(106.8, -6.3, 106.81, -6.29)}
        raw = builder["encode"](selected, "test")
        self.assertEqual(raw, builder["encode"](selected, "test"))
        self.assertTrue(raw.endswith(b"\n"))
        self.assertNotIn(b"\r", raw)
        self.assertEqual(json.loads(raw)["type"], "Topology")


class AdminLabelsTest(unittest.TestCase):
    def test_shipped_points_inside_matching_regions(self):
        module = runpy.run_path(str(Path(__file__).resolve().parents[1] / "scripts/build-admin-labels.py"))
        areas = module["polygons"]()
        rows = [json.loads(line.strip().rstrip(",")) for line in module["OUTPUT"].read_text().splitlines()
                if line.startswith("  [")]
        self.assertEqual(len(rows), 22)
        self.assertEqual({row[0] for row in rows}, set(areas))
        self.assertEqual(rows, list(module["labels"]()))
        for key, label, lat, lon in rows:
            self.assertTrue(areas[key].contains(shp.Point(lon, lat)), label)
