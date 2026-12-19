import json
import runpy
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box, mapping, shape


SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "prepare-city-layers.py"
LAYERS = {
    "roads": "shahrud-roads.geojson",
    "buildings": "shahrud-buildings.geojson",
    "amenities": "shahrud-amenities.geojson",
    "waterways": "shahrud-waterways.geojson",
    "green_open": "shahrud-green-and-open-space.geojson",
}


def feature(geometry, name):
    return {"type": "Feature", "properties": {"name": name}, "geometry": mapping(geometry)}


class PrepareCityLayersTests(unittest.TestCase):
    def test_boulevard_medians_are_inferred_between_opposing_oneway_main_roads(self):
        from pyproj import Transformer
        from shapely.ops import transform
        derive = runpy.run_path(str(SCRIPT))["derive_boulevard_medians"]
        to_wgs84 = Transformer.from_crs("EPSG:32640", "EPSG:4326", always_xy=True).transform
        to_metric = Transformer.from_crs("EPSG:4326", "EPSG:32640", always_xy=True).transform
        extent = box(55.0, 36.4, 55.02, 36.42)
        first = transform(to_metric, LineString([(55.001, 36.41), (55.019, 36.41)]))
        second = LineString([(x, y + 20) for x, y in first.coords])
        roads = [
            {"type": "Feature", "properties": {"highway": "primary", "oneway": "yes", "lanes": "2"}, "geometry": mapping(transform(to_wgs84, first))},
            {"type": "Feature", "properties": {"highway": "primary", "oneway": "-1", "lanes": "2"}, "geometry": mapping(transform(to_wgs84, LineString(list(second.coords)[::-1])))},
        ]
        medians = derive(roads, extent)
        self.assertTrue(medians)
        self.assertTrue(shape(medians[0]["geometry"]).is_valid)
        self.assertEqual(medians[0]["properties"]["kind"], "schematic_planted_median")
        self.assertEqual(derive([roads[0], roads[0]], extent), [])

    def test_intersecting_geometries_are_clipped_and_keep_their_dimension(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            input_dir = root / "input"
            input_dir.mkdir()
            envelope = {"west": 0, "south": 0, "east": 10, "north": 10}
            (input_dir / "shahrud-city-extract-bbox.json").write_text(
                json.dumps({"bufferedBounds": envelope}), encoding="utf-8"
            )

            datasets = {
                "roads": [
                    feature(LineString([(-5, 5), (15, 5)]), "crossing-road")
                ],
                "buildings": [
                    feature(Polygon([(-2, 2), (4, 2), (4, 6), (-2, 6), (-2, 2)]), "crossing-building")
                ],
                "amenities": [
                    feature(Point(5, 5), "inside-amenity")
                ],
                "waterways": [
                    feature(__import__("shapely").geometry.LineString([(2, 8), (12, 8)]), "crossing-waterway"),
                    feature(__import__("shapely").geometry.LineString([(20, 20), (21, 21)]), "outside-waterway")
                ],
                "green_open": [
                    feature(MultiPolygon([
                        Polygon([(1, 1), (2, 1), (2, 2), (1, 2), (1, 1)]),
                        Polygon([(100, 100), (110, 100), (110, 110), (100, 110), (100, 100)])
                    ]), "multipart-reserve")
                ],
            }
            for layer, filename in LAYERS.items():
                (input_dir / filename).write_text(
                    json.dumps({"type": "FeatureCollection", "features": datasets[layer]}),
                    encoding="utf-8",
                )

            subprocess.run([sys.executable, str(SCRIPT)], cwd=root, check=True, capture_output=True, text=True)
            extent = box(0, 0, 10, 10)
            for layer in LAYERS:
                output = root / "ndjson" / f"{layer}.geojsonl"
                rows = [json.loads(line) for line in output.read_text(encoding="utf-8").splitlines()]
                self.assertTrue(rows, layer)
                for row in rows:
                    geometry = shape(row["geometry"])
                    self.assertTrue(extent.covers(geometry), (layer, geometry.bounds))
                    self.assertNotEqual(row["geometry"]["type"], "GeometryCollection")

            report = json.loads((root / "output" / "extent-layer-qa.json").read_text(encoding="utf-8"))
            self.assertEqual(report["layers"]["roads"]["clipped_to_extent"], 1)
            self.assertEqual(report["layers"]["buildings"]["clipped_to_extent"], 1)
            self.assertEqual(report["layers"]["green_open"]["clipped_to_extent"], 1)
            self.assertEqual(report["layers"]["waterways"]["wholly_outside_excluded"], 1)
            green = [json.loads(line) for line in (root / "ndjson" / "green_open.geojsonl").read_text().splitlines()]
            self.assertLess(shape(green[0]["geometry"]).bounds[2], 10)
            surfaces = [json.loads(line) for line in (root / "ndjson" / "road_surfaces.geojsonl").read_text(encoding="utf-8").splitlines()]
            self.assertTrue(surfaces)
            self.assertTrue(all(row["properties"]["surface"] == "asphalt" for row in surfaces))


if __name__ == "__main__":
    unittest.main()


class CarriagewayWidthConsistencyTests(unittest.TestCase):
    def test_width_estimates_match_the_city_renderer(self):
        estimate = runpy.run_path(str(SCRIPT))["estimated_carriageway_width"]
        expected = {
            "motorway": 18, "trunk": 15, "primary": 12, "secondary": 10,
            "tertiary": 8.5, "unclassified": 7.5, "residential": 6.5,
            "living_street": 5.5, "service": 4.5, "track": 3.5,
        }
        for highway, width in expected.items():
            with self.subTest(highway=highway):
                self.assertEqual(estimate({"highway": highway}), width)
        self.assertAlmostEqual(estimate({"highway": "primary", "lanes": "2"}), 8.0)
        self.assertAlmostEqual(estimate({"highway": "primary", "lanes:forward": "1", "lanes:backward": "2"}), 11.3)
        self.assertEqual(estimate({"highway": "primary", "width:carriageway": "9.2"}), 9.2)
