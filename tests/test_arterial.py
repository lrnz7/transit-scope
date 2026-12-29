import json
import runpy
import unittest
from pathlib import Path

build = runpy.run_path(str(Path(__file__).resolve().parents[1] / "scripts/build-arterial.py"))["build"]


def way(key, highway, *xs):
    return dict(type="way", id=key, tags={"highway": highway, "name": "unused"},
                nodes=list(range(len(xs))), geometry=[dict(lon=x, lat=-6.2) for x in xs])


class ArterialTest(unittest.TestCase):
    def test_reproducible_lf_and_class_boundaries(self):
        ways = [way(1, "primary", 106.8, 106.81), way(2, "primary", 106.81, 106.820001),
                way(3, "trunk", 106.820001, 106.83)]
        raw = build({"elements": ways})
        self.assertEqual(raw, build({"elements": ways[::-1]}))
        self.assertTrue(raw.endswith(b"\n"))
        self.assertNotIn(b"\r", raw)
        primary, trunk = json.loads(raw)["features"]
        self.assertEqual(primary["properties"], {"id": "primary", "highway": "primary"})
        self.assertEqual(primary["geometry"]["coordinates"], [[[106.8, -6.2], [106.82, -6.2]]])
        self.assertEqual(trunk["geometry"]["coordinates"], [[[106.82, -6.2], [106.83, -6.2]]])

    def test_reject_partial_duplicate_wrong_class_and_collapsed_geometry(self):
        road = way(1, "primary", 106.8, 106.81)
        for data in [dict(remark="timeout", elements=[road]), dict(elements=[road, road]),
                     dict(elements=[dict(road, nodes=[1, 2, 3])]),
                     dict(elements=[way(2, "secondary", 106.8, 106.81)]),
                     dict(elements=[way(3, "trunk", 106.8, 106.800001)])]:
            with self.assertRaises(ValueError):
                build(data)
