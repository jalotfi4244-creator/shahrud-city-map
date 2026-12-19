"""Regression tests for the dependency-free Rasa AOI shapefile exporter."""
from __future__ import annotations

import json
import struct
import subprocess
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "scripts/export-rasa-shapefile.py"


class RasaShapefileExportTests(unittest.TestCase):
    def make_geojson(self, directory: Path, coordinates, geometry_type="Polygon"):
        source = directory / "aoi.geojson"
        source.write_text(json.dumps({
            "type": "FeatureCollection",
            "features": [{
                "type": "Feature",
                "properties": {"name": "Shahrud AOI"},
                "geometry": {"type": geometry_type, "coordinates": coordinates},
            }],
        }), encoding="utf-8")
        return source

    def test_exports_single_polygon_wgs84_bundle(self):
        ring = [[54.9, 36.35], [55.1, 36.35], [55.1, 36.5],
                [54.9, 36.5], [54.9, 36.35]]
        with tempfile.TemporaryDirectory() as temp:
            directory = Path(temp)
            source = self.make_geojson(directory, [ring])
            output = directory / "aoi.zip"
            subprocess.run([sys.executable, str(SCRIPT), str(source), str(output)],
                           check=True, capture_output=True, text=True)
            with zipfile.ZipFile(output) as archive:
                self.assertEqual(set(archive.namelist()), {
                    "shahrud_rasa_search_envelope.shp",
                    "shahrud_rasa_search_envelope.shx",
                    "shahrud_rasa_search_envelope.dbf",
                    "shahrud_rasa_search_envelope.prj",
                    "shahrud_rasa_search_envelope.cpg",
                })
                shp = archive.read("shahrud_rasa_search_envelope.shp")
                shx = archive.read("shahrud_rasa_search_envelope.shx")
                self.assertEqual(struct.unpack(">i", shp[:4])[0], 9994)
                self.assertEqual(struct.unpack("<i", shp[28:32])[0], 1000)
                self.assertEqual(struct.unpack("<i", shp[32:36])[0], 5)
                self.assertEqual(struct.unpack(">2i", shp[100:108]), (1, 64))
                self.assertEqual(struct.unpack(">2i", shx[100:108]), (50, 64))
                self.assertIn("WGS_1984", archive.read(
                    "shahrud_rasa_search_envelope.prj").decode("ascii"))
                self.assertEqual(archive.read(
                    "shahrud_rasa_search_envelope.cpg"), b"UTF-8")

    def test_rejects_z_coordinates(self):
        ring = [[54.9, 36.35, 0], [55.1, 36.35, 0],
                [55.1, 36.5, 0], [54.9, 36.5, 0],
                [54.9, 36.35, 0]]
        with tempfile.TemporaryDirectory() as temp:
            directory = Path(temp)
            source = self.make_geojson(directory, [ring])
            result = subprocess.run(
                [sys.executable, str(SCRIPT), str(source), str(directory / "aoi.zip")],
                capture_output=True, text=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("additional coordinate dimensions", result.stderr)

    def test_rejects_multiple_features(self):
        ring = [[54.9, 36.35], [55.1, 36.35], [55.1, 36.5],
                [54.9, 36.5], [54.9, 36.35]]
        with tempfile.TemporaryDirectory() as temp:
            directory = Path(temp)
            source = self.make_geojson(directory, [ring])
            document = json.loads(source.read_text(encoding="utf-8"))
            document["features"].append(document["features"][0])
            source.write_text(json.dumps(document), encoding="utf-8")
            result = subprocess.run(
                [sys.executable, str(SCRIPT), str(source), str(directory / "aoi.zip")],
                capture_output=True, text=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("exactly one feature", result.stderr)


if __name__ == "__main__":
    unittest.main()
