import json
from pathlib import Path
import runpy
import sys
import unittest

from shapely import STRtree
from shapely.geometry import LineString, Point, shape

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from isochrone import build_station, choose_snap, graph, segments, shortest
from walk_network import METRIC, WGS, walkable

ORIGIN = METRIC.transform(106.851099, -6.264298)


def xy(x, y):
    return WGS.transform(ORIGIN[0] + x, ORIGIN[1] + y)


def river(bridge=None):
    # The west bank bends around an inlet. The east bank is 160 m from the station.
    nodes = {key: (key, *xy(x, y)) for key, x, y in (
        (1, 100, -110), (2, 0, -110), (3, 0, 0), (4, 0, 110), (5, 100, 110),
        (6, 160, 0), (7, 160, 100), (8, 160, -100))}
    ways = [({"highway": "path"}, [1, 2, 3, 4, 5]), ({"highway": "residential"}, [7, 6, 8])]
    if bridge:
        ways.append((dict(bridge="yes", **bridge), [3, 6]))
    return [[nodes[i] for i in ids] for tags, ids in ways if walkable(tags)]


def render(ways):
    station = {"properties": {"id": "test", "name": "Test", "modes": ["KRL"]},
               "geometry": {"coordinates": xy(0, 0)}}
    return list(build_station(station, ways))


class ProjectionTest(unittest.TestCase):
    def test_utm48s(self):
        METRIC.transform([102, 108], [-80, 0])
        for point in [(101, -6), (109, -6), (106, 1), (106, -81), ([106, 109], [-6, -6])]:
            with self.assertRaisesRegex(ValueError, "EPSG:32748"):
                METRIC.transform(*point)


class SnapTest(unittest.TestCase):
    @staticmethod
    def select(components, barriers=()):
        # Exact metric candidates avoid round-trip projection noise at 150 m.
        adj = {}
        candidates = []
        for x, size in components:
            start = len(adj)
            for node in range(start, start + size):
                adj[node] = []
                if node > start:
                    adj[node].append((node - 1, 1))
                    adj[node - 1].append((node, 1))
            candidates.append((abs(x), (start, start + 1), (x, 0)))
        return choose_snap((0, 0), candidates, adj, STRtree(barriers))[2][0]

    def test_distance_boundary(self):
        for distance in (149.99, 150.00, 150.01, 151.00):
            with self.subTest(distance=distance):
                chosen = self.select([(2, 10), (distance, 50)])
                self.assertEqual(chosen, distance if distance <= 150 else 2)

    def test_component_size_and_ratio(self):
        for initial, candidate, expected in [(499, 1995, 2), (499, 1996, 20), (500, 2001, 2)]:
            with self.subTest(initial=initial, candidate=candidate):
                self.assertEqual(self.select([(2, initial), (20, candidate)]), expected)

    def test_blocked_largest_and_no_safe_candidate(self):
        river = LineString([(10, -100), (10, 100)])
        self.assertEqual(self.select([(2, 10), (20, 500), (-40, 80)], [river]), -40)
        self.assertEqual(self.select([(2, 10), (20, 500), (-151, 80)], [river]), 2)


class SnapshotTest(unittest.TestCase):
    def test_warning_boundaries(self):
        validate = Path(__file__).resolve().parents[1] / "scripts/validate-walk-isochrones.py"
        warnings = runpy.run_path(str(validate))["snapshot_warnings"]
        baseline = dict(snapMeters=114.99, fallbackSnap=False, areaM2=1000000, reachableNodes=1000)
        exact = dict(baseline, snapMeters=139.99, areaM2=700000, reachableNodes=600)
        self.assertEqual(list(warnings(exact, baseline)), [])
        changed = dict(snapMeters=140, fallbackSnap=True, areaM2=699999, reachableNodes=599)
        messages = list(warnings(changed, baseline))
        self.assertEqual(len(messages), 5)
        self.assertEqual(len(list(warnings(dict(baseline, snapMeters=89.98), baseline))), 1)
        self.assertEqual(len(list(warnings(changed, changed))), 1)


class RiverTest(unittest.TestCase):
    def test_fallback_splits_only_the_main_component(self):
        fragment = [(1, *xy(0, 2)), (2, *xy(0, -2))]
        street = [(i + 3, *xy(30, i - 35)) for i in range(70)]
        meta = {}
        _, adj, snap = graph([fragment, street], ORIGIN, STRtree([]), meta)
        self.assertTrue(meta["fallbackSnap"])
        self.assertAlmostEqual(snap, 30, places=4)
        self.assertNotIn(1, shortest(adj))
        self.assertIn(3, shortest(adj))

    def test_river_or_motorway_blocks_fallback_even_to_large_component(self):
        fragment = [(1, *xy(0, 2)), (2, *xy(0, -2))]
        street = [(i + 3, *xy(30, i - 35)) for i in range(70)]
        barrier = STRtree([LineString([(ORIGIN[0] + 10, ORIGIN[1] - 100),
                                      (ORIGIN[0] + 10, ORIGIN[1] + 100)])])
        meta = {}
        _, adj, _ = graph([fragment, street], ORIGIN, barrier, meta)
        self.assertFalse(meta["fallbackSnap"])
        self.assertNotIn(3, shortest(adj))

    def test_fallback_uses_safe_side_and_honors_150_m_limit(self):
        fragment = [(1, *xy(0, 2)), (2, *xy(0, -2))]
        street = [(i + 3, *xy(30, i - 35)) for i in range(70)]
        street.append((100, *xy(-60, 34)))
        barrier = STRtree([LineString([(ORIGIN[0] + 10, ORIGIN[1] - 10),
                                      (ORIGIN[0] + 10, ORIGIN[1] + 10)])])
        _, _, snap = graph([fragment, street], ORIGIN, barrier)
        self.assertGreater(snap, 30)
        self.assertLess(snap, 35)
        far = [(i + 3, *xy(151, i - 35)) for i in range(70)]
        _, adj, _ = graph([fragment, far], ORIGIN, STRtree([]))
        self.assertNotIn(3, shortest(adj))

    def test_larger_isolated_component_like_lebak_bulus(self):
        fragment = [(i + 1, *xy(8, i - 155)) for i in range(310)]
        street = [(i + 500, *xy(19, i - 700)) for i in range(1400)]
        _, _, snap = graph([fragment, street], ORIGIN, STRtree([]))
        self.assertAlmostEqual(snap, 19, places=4)

    def test_disconnected(self):
        _, adj, _ = graph(river(), ORIGIN)
        self.assertNotIn(6, shortest(adj))
        for feature in render(river()):
            polygon = shape(feature["geometry"])
            self.assertFalse(polygon.covers(Point(xy(160, 0))))
            self.assertFalse(polygon.covers(Point(xy(75, 0))))

    def test_footbridge(self):
        ways = river({"highway": "footway", "foot": "yes"})
        _, adj, _ = graph(ways, ORIGIN)
        self.assertAlmostEqual(shortest(adj)[6], 160, places=3)
        self.assertTrue(shape(render(ways)[0]["geometry"]).covers(Point(xy(160, 0))))

    def test_river_guard_preserves_a_reachable_footbridge(self):
        ways = river({"highway": "footway", "foot": "yes"})
        station = {"properties": {"id": "test", "name": "Test", "modes": ["KRL"]},
                   "geometry": {"coordinates": xy(0, 0)}}
        river_line = LineString([(ORIGIN[0] + 130, ORIGIN[1] - 200),
                                 (ORIGIN[0] + 130, ORIGIN[1] + 200)])
        guard = STRtree([river_line])
        rings = list(build_station(station, ways, barriers=guard, rivers=guard))
        self.assertTrue(shape(rings[0]["geometry"]).covers(Point(xy(160, 0))))

    def test_motorway(self):
        ways = river({"highway": "motorway", "foot": "no"})
        self.assertEqual(render(ways), render(river()))

    def test_determinism(self):
        self.assertEqual(json.dumps(render(river())), json.dumps(render(list(reversed(river())))))

    def test_partial_edges(self):
        coords = {1: (0, 0), 2: (1000, 0)}
        adj = {1: [(2, 1000)], 2: [(1, 1000)]}
        self.assertEqual(list(segments(coords, adj, {1: 100, 2: 200}, 400)),
                         [((0, 0), (300, 0)), ((1000, 0), (800, 0))])

    def test_permissions(self):
        for kind in ("motorway", "motorway_link", "construction", "busway", "proposed"):
            self.assertFalse(walkable(dict(highway=kind, foot="yes")))
        for kind in ("trunk", "trunk_link"):
            self.assertFalse(walkable(dict(highway=kind)))
            self.assertTrue(walkable(dict(highway=kind, sidewalk="both")))
        self.assertFalse(walkable(dict(highway="cycleway", foot="no")))
        self.assertFalse(walkable(dict(highway="service", access="private")))
        self.assertTrue(walkable(dict(highway="service", access="private", foot="permissive")))


if __name__ == "__main__":
    unittest.main()
