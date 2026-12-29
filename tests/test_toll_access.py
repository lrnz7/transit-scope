import json
import runpy
import tempfile
import unittest
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parents[1] / "scripts"
builder = runpy.run_path(str(SCRIPTS / "build-toll-access.py"))
shadow = runpy.run_path(str(SCRIPTS / "compare-toll-datasets.py"))


def way(i, highway, nodes, **tags):
    return dict(type="way", id=i, nodes=nodes, tags=dict(highway=highway, **tags))


def fixture(*ways, tags=None, **limits):
    nodes = [dict(type="node", id=i, lon=106.8 + i / 10000, lat=-6.2,
                  tags=(tags or {}).get(i, {})) for i in range(1, 11)]
    features, audit = builder["build"](nodes + [way(100, "motorway", [1, 2, 3]), *ways], **limits)
    return [f["properties"] for f in features], [row["reason"] for row in audit]


ROAD = way(101, "primary", [4, 5, 6])
RAMP = way(102, "motorway_link", [5, 7, 2])


class AccessTest(unittest.TestCase):
    def test_defaults(self):
        defaults = builder["build"].__kwdefaults__
        self.assertEqual((defaults["max_meters"], defaults["max_ways"]), (4000, 60))
        self.assertNotIn("living_street", builder["PUBLIC"])

    def test_exclusion_blocks_access_and_through_routes(self):
        for ref in ("node/5", "node/7"):
            points, reasons = fixture(ROAD, RAMP, exclusions={ref: "pagar"})
            self.assertFalse(points)
            self.assertIn("excluded", reasons)

    def test_override_preserves_booths(self):
        tags = {i: dict(barrier="toll_booth", name=f"GT Test {i}") for i in (5, 7)}
        override = dict(name="GT Test 5 / 7", verified=True)
        points, _ = fixture(ROAD, RAMP, tags=tags, overrides={"node/5": override})
        self.assertEqual(points[0]["name"], override["name"])
        self.assertTrue(points[0]["verified"])
        self.assertEqual(points[0]["gate_names"], ["GT Test 5", "GT Test 7"])

    def test_gate_label_preserves_source_and_local_spelling(self):
        for raw, expected in [
            ("Toll Gate Ramp Cikupa", "Gerbang Tol Ramp Cikupa"),
            ("gerbang Tol  Kebon Jeruk 2", "Gerbang Tol Kebon Jeruk 2"),
            ("gerbang tol ampera 2", "Gerbang Tol Ampera 2"),
            ("Gerbang Tol BSD Barat 1", "Gerbang Tol BSD Barat 1"),
            ("Kunciran 2 (GTO)", "Kunciran 2 (GTO)"),
        ]:
            tags = {7: dict(barrier="toll_booth", name=raw)}
            points, _ = fixture(ROAD, RAMP, tags=tags)
            self.assertEqual(points[0]["name"], expected)
            self.assertFalse(points[0]["verified"])
            self.assertEqual(points[0]["gate_names"], [raw])
            self.assertEqual(points[0]["osm_hint"]["node/7"]["name"], raw)

    def test_refresh_ignores_junction_and_destination_hints(self):
        props = dict(osm_ref="node/5", gate_names=[], osm_hint={
            "node/2": {"name": "Veteran", "ref": "16"}, "way/10": {"destination": "Pondok Pinang"}})
        data = dict(features=[dict(properties=props)])
        builder["refresh_names"](data, {})
        self.assertIsNone(props["name"])
        self.assertFalse(props["verified"])

    def test_production_names_rebuild_byte_for_byte(self):
        original = (SCRIPTS.parent / "public/data/toll-gates.geojson").read_bytes()
        overrides = json.loads((SCRIPTS / "toll-name-overrides.json").read_bytes())
        data = json.loads(original)
        for feature in data["features"]:
            feature["properties"]["name"] = None
        with tempfile.TemporaryDirectory() as folder:
            target = Path(folder) / "gates.geojson"
            builder["refresh_names"](data, overrides)
            builder["write_production"](target, data)
            self.assertEqual(target.read_bytes(), original)
            self.assertNotIn(b"\r", original)
            self.assertTrue(original.endswith(b"\n"))

    def test_unmatched_refs_warn(self):
        for key in ("exclusions", "overrides"):
            with self.assertWarnsRegex(UserWarning, "osm_ref.*node/999"):
                fixture(ROAD, RAMP, **{key: {"node/999": {}}})

    def test_production_skips_exit_only(self):
        features = [dict(properties=dict(access_type=k)) for k in ("entry", "both", "exit")]
        self.assertEqual(builder["scoring_features"](features), features[:2])

    def test_meter_limit_uses_entire_ramp_in_both_directions(self):
        for path, expected in [([5, 7, 2], "entry"), ([2, 7, 5], "exit")]:
            ramp = way(102, "motorway_link", path)
            self.assertFalse(fixture(ROAD, ramp, max_meters=70)[0])
            points, _ = fixture(ROAD, ramp, max_meters=80)
            self.assertEqual(points[0]["access_type"], expected)

    def test_meter_limit_respects_safety_cap(self):
        ramps = [way(102, "motorway_link", [5, 7]), way(103, "motorway_link", [7, 2])]
        self.assertFalse(fixture(ROAD, *ramps, max_meters=100, max_ways=1)[0])
        self.assertEqual(len(fixture(ROAD, *ramps, max_meters=100, max_ways=2)[0]), 1)

    def test_shorter_route_can_revisit_merge_before_cutoff(self):
        graph = {1: [(2, 11), (3, 12)], 3: [(2, 13)], 2: [(4, 14)], 4: [(5, 15)]}
        lengths = {(1, 2): 80, (1, 3): 20, (3, 2): 20, (2, 4): 10, (4, 5): 30}
        paths = list(builder["trace"](1, graph, {5: True}, {5}, set(range(11, 16)),
                                     max_meters=80, lengths=lengths))
        self.assertEqual(paths, [((12, 13, 14, 15), (1, 3, 2, 4, 5))])

    def test_crossing_pair_uses_path_distance(self):
        pairs = runpy.run_path(str(SCRIPTS / "experiment-toll-limits.py"))["crossing_pairs"]
        nodes = {i: dict(lat=0, lon=i * 0.0001) for i in range(6)}
        route = dict(nodes=[0, 1, 2, 5], road_sides={0: "road_in", 2: "road_out", 5: "road_out"})
        edges = {(0, 1), (1, 2), (2, 5)}
        self.assertEqual(list(pairs(route, nodes, edges)), [(0, 2, "road_in", "road_out", 22.24, True)])
        self.assertFalse(list(pairs(route, nodes, edges - {(1, 2)})))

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
