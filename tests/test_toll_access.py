import runpy
import unittest
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parents[1] / "scripts"
builder = runpy.run_path(str(SCRIPTS / "build-toll-access.py"))
shadow = runpy.run_path(str(SCRIPTS / "compare-toll-datasets.py"))


def way(i, highway, nodes, **tags):
    return dict(type="way", id=i, nodes=nodes, tags=dict(highway=highway, **tags))


def fixture(*ways, tags=None):
    nodes = [dict(type="node", id=i, lon=106.8 + i / 10000, lat=-6.2,
                  tags=(tags or {}).get(i, {})) for i in range(1, 11)]
    features, audit = builder["build"](nodes + [way(100, "motorway", [1, 2, 3]), *ways])
    return [f["properties"] for f in features], [row["reason"] for row in audit]


ROAD = way(101, "primary", [4, 5, 6])
RAMP = way(102, "motorway_link", [5, 7, 2])


class AccessTest(unittest.TestCase):
    def test_entry(self):
        points, _ = fixture(ROAD, RAMP, tags={
            7: dict(barrier="toll_booth", name="Test Gate"),
            2: dict(highway="motorway_junction", exit_to="Test Junction")})
        self.assertEqual(len(points), 1)
        p = points[0]
        self.assertEqual((p["access_type"], p["osm_ref"]), ("entry", "node/5"))
        self.assertTrue(p["oneway_assumed"])
        self.assertEqual(p["name"], "Test Gate")
        self.assertEqual(p["osm_hint"]["node/2"]["exit_to"], "Test Junction")

    def test_directions(self):
        for direction, expected in [("-1", "exit"), ("no", "both"), ("1", "entry"),
                                    ("yes", "entry"), ("true", "entry")]:
            ramp = way(102, "motorway_link", [5, 2], oneway=direction)
            points, _ = fixture(ROAD, ramp)
            self.assertEqual(points[0]["access_type"], expected)
            self.assertFalse(points[0]["oneway_assumed"])

    def test_entry_past_outgoing_residential(self):
        points, _ = fixture(ROAD, RAMP, way(103, "residential", [7, 8], oneway="yes"),
                            tags={7: dict(barrier="toll_booth", name="Gerbang Tol Kayu Manis 2")})
        self.assertEqual([(p["osm_ref"], p["access_type"]) for p in points], [("node/5", "entry")])
        self.assertEqual(points[0]["gate_names"], ["Gerbang Tol Kayu Manis 2"])

    def test_exit_past_incoming_residential(self):
        points, _ = fixture(ROAD, way(102, "motorway_link", [2, 7, 5]),
                            way(103, "residential", [8, 7], oneway="yes"))
        self.assertEqual([(p["osm_ref"], p["access_type"]) for p in points], [("node/5", "exit")])

    def test_direct_merge(self):
        points, _ = fixture(ROAD, RAMP, way(103, "primary", [8, 7], oneway="yes"))
        self.assertEqual([p["osm_ref"] for p in points], ["node/5", "node/7"])

    def test_surface_crossing_stops_both_directions(self):
        points, reasons = fixture(ROAD, way(102, "motorway_link", [2, 5]),
                                  way(103, "motorway_link", [5, 9]), way(104, "motorway", [8, 9, 10]))
        self.assertNotIn("motorway_to_motorway", reasons)
        self.assertEqual(len(points), 1)
        self.assertEqual(points[0]["access_type"], "both")
        for route in ([5, 7, 2], [2, 7, 5]):
            points, _ = fixture(ROAD, way(102, "motorway_link", route), way(103, "trunk", [8, 7, 9]))
            self.assertEqual([p["osm_ref"] for p in points], ["node/7"])

    def test_surface_link_is_not_a_bridge_between_ramps(self):
        points, _ = fixture(ROAD, way(102, "motorway_link", [5, 7]),
                            way(103, "primary_link", [7, 8], oneway="yes"),
                            way(104, "motorway_link", [8, 2]),
                            way(105, "primary", [7, 9], oneway="yes"),
                            way(106, "primary", [10, 8], oneway="yes"))
        self.assertEqual([p["osm_ref"] for p in points], ["node/8"])

    def test_gate_names_survive_rejoining_ramps(self):
        booths = {i: dict(barrier="toll_booth", name=name)
                  for i, name in [(7, "GT B"), (8, "GT A"), (9, "GT A")]}
        points, _ = fixture(ROAD, way(102, "motorway_link", [5, 7, 10]),
                            way(103, "motorway_link", [5, 8, 9, 10]),
                            way(104, "motorway_link", [10, 2]), tags=booths)
        self.assertIsNone(points[0]["name"])
        self.assertEqual(points[0]["gate_names"], ["GT A", "GT B"])

    def test_internal(self):
        points, reasons = fixture(way(103, "motorway", [8, 9, 10]),
                                  way(104, "motorway_link", [2, 7, 9]))
        self.assertFalse(points)
        self.assertIn("internal_component", reasons)
        self.assertIn("motorway_to_motorway", reasons)

    def test_mainline(self):
        points, reasons = fixture(ROAD, RAMP, tags={2: dict(barrier="toll_booth", name="Main")})
        self.assertEqual(len(points), 1)
        self.assertIsNone(points[0]["name"])
        self.assertIn("mainline_booth", reasons)

    def test_exclusions(self):
        for road, reason in [(way(101, "service", [4, 5]), "service"),
                             (way(101, "primary", [4, 5], access="private"), "restricted_way"),
                             (way(101, "primary", [4, 5], access="no"), "restricted_way")]:
            points, reasons = fixture(road, RAMP)
            self.assertFalse(points)
            self.assertIn(reason, reasons)
        self.assertFalse(fixture(ROAD, RAMP, tags={7: dict(access="no")})[0])

    def test_link_depth(self):
        link = way(103, "primary_link", [8, 5])
        self.assertEqual(fixture(way(104, "primary", [9, 8]), link, RAMP)[0][0]["osm_ref"], "node/8")
        self.assertFalse(fixture(way(104, "primary", [10, 9]), way(105, "trunk_link", [9, 8]),
                                 link, RAMP)[0])

    def test_dead_end_and_code(self):
        self.assertFalse(fixture(ROAD, way(102, "motorway_link", [5, 7]))[0])
        points, _ = fixture(ROAD, RAMP, tags={7: dict(barrier="toll_booth", name="GT12")})
        self.assertIsNone(points[0]["name"])
        self.assertFalse(points[0]["verified"])

    def test_cluster_preserves_raw_points(self):
        rows = [dict(lat=-6.2, lon=x, highway_name=name, id=i, cluster_id=i)
                for i, (x, name) in enumerate([(106.8, "A"), (106.8003, "A"),
                                               (106.8006, "A"), (106.8, "B")])]
        builder["cluster"](rows)
        self.assertEqual([r["cluster_id"] for r in rows], [0, 0, 2, 3])

    def test_shadow(self):
        def point(kind, x):
            return dict(geometry=dict(coordinates=[x, -6.07]),
                        properties=dict(access_type=kind, id=kind, name=None))
        old = point("old", 106.46)
        rows = shadow["compare"]([old], [point("exit", 106.46), point("both", 106.56)])
        self.assertEqual(len(rows), 300)
        self.assertEqual(rows[0]["delta"], -100)
        self.assertTrue(all(r["new_id"] == "both" for r in rows))


if __name__ == "__main__":
    unittest.main()
