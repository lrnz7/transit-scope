import contextlib
import io
import runpy
import unittest
from pathlib import Path

builder = runpy.run_path(str(Path(__file__).resolve().parents[1] / "scripts/build-toll-roads.py"))
a, b, c, d = [(106 + x / 100, -6) for x in range(4)]
identity = ("Tol", None)


def feature(*coords):
    return dict(id={}, properties={"name": None, "ref": "  1  ", "junk": True},
                geometry=dict(type="LineString", coordinates=coords))


class TollRoads(unittest.TestCase):
    def test_cleanup(self):
        paths = builder["clean"]([feature(a, a, b), feature(b, a), feature(c, c),
                                  feature(b, (106.010001, -6)), {"geometry": None}])
        self.assertEqual(paths, [((None, "1"), (a, b))])
        props = builder["build"](paths, set(), "main")[0]["properties"]
        self.assertEqual(props, dict(name=None, ref="1", highway="motorway",
                                     layer_role="main", status="aktif"))

    def test_chain(self):
        links = [(identity, (c, d)), (identity, ((106.0102, -6), c))]
        isolated = (identity, ((107, -6), (107.01, -6)))
        self.assertEqual(builder["connected"]([(identity, (a, b))], links + [isolated]), links)

    def test_plaza_on_disconnected_ramp(self):
        gate = dict(geometry=dict(coordinates=(106.015, -6.000004)))
        links = [(identity, ((106.0104, -6), c)), (identity, (c, d))]
        tail = (identity, ((107, -6), (107.01, -6)))
        self.assertEqual(builder["connected"]([(identity, (a, b))], links + [tail], [gate]), links)

    def test_junction(self):
        roads = [(identity, (a, b)), (identity, (c, b))]
        self.assertEqual(len(builder["build"](roads, set(), "main")), 1)
        protected = builder["junctions"](roads + [(identity, (b, d))])
        self.assertEqual(len(builder["build"](roads, protected, "main")), 2)
        self.assertEqual(builder["simplify"]((a, b, c), protected, 2), [a, b, c])

    def test_all_gates(self):
        gates = [dict(properties=dict(name=name), geometry=dict(coordinates=a))
                 for name in builder["CHECKS"]] * 56
        validate = builder["validate"]
        with contextlib.redirect_stdout(io.StringIO()):
            validate([feature(a, b)], gates)
            with self.assertRaisesRegex(ValueError, "regressed"):
                validate([feature((106.0004, -6), b)], gates, [feature(a, b)])
            for geom in [None, {"type": "Point"}, {"type": "Polygon"}]:
                with self.assertRaises(ValueError):
                    validate([dict(geometry=geom)], gates)
            with self.assertRaises(ValueError):
                validate([feature(a, b)], gates[:-1])
            gates[-1] = dict(properties=gates[-1]["properties"], geometry=dict(coordinates=c))
            with self.assertRaises(ValueError):
                validate([feature(a, b)], gates)
