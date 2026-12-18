#!/usr/bin/env python3
"""Prepare non-commercial OSM base layers for city PMTiles."""
import json
from collections import Counter
from pathlib import Path
from shapely.geometry import box, shape

ROOT = Path(".")
INPUT = ROOT / "input"
OUTPUT = ROOT / "ndjson"
QA = ROOT / "output" / "extent-layer-qa.json"
LAYERS = {
    "roads": "shahrud-roads.geojson",
    "buildings": "shahrud-buildings.geojson",
    "amenities": "shahrud-amenities.geojson",
    "waterways": "shahrud-waterways.geojson",
    "green_open": "shahrud-green-and-open-space.geojson",
}

def main():
    extent_doc = json.loads((INPUT / "shahrud-city-extract-bbox.json").read_text())
    b = extent_doc["bufferedBounds"]
    extent = box(b["west"], b["south"], b["east"], b["north"])
    OUTPUT.mkdir(parents=True, exist_ok=True)
    QA.parent.mkdir(parents=True, exist_ok=True)
    report = {
        "extent": b,
        "policy": "retain all features intersecting extraction envelope without clipping; exclude only wholly-outside features from display layers",
        "business_policy": "OSM shop/business features are not extracted into display layers; stores are created and geolocated only by administrators",
        "layers": {},
    }
    errors = []
    for layer, filename in LAYERS.items():
        collection = json.loads((INPUT / filename).read_text())
        if collection.get("type") != "FeatureCollection" or not isinstance(collection.get("features"), list):
            raise SystemExit(f"Invalid GeoJSON FeatureCollection: {filename}")
        stats = Counter()
        output_path = OUTPUT / f"{layer}.geojsonl"
        with output_path.open("w") as out:
            for feature in collection["features"]:
                stats["input"] += 1
                geom_doc = feature.get("geometry")
                if not geom_doc or not geom_doc.get("coordinates"):
                    stats["missing_or_empty_geometry"] += 1
                    continue
                geom = shape(geom_doc)
                if geom.is_empty:
                    stats["empty_geometry"] += 1
                    continue
                if not geom.is_valid:
                    stats["invalid_geometry"] += 1
                    errors.append(f"{layer}:{feature.get('id', 'unknown')}: invalid geometry")
                    continue
                if not extent.intersects(geom):
                    stats["wholly_outside_excluded"] += 1
                    continue
                if extent.covers(geom):
                    stats["fully_inside"] += 1
                else:
                    stats["intersects_boundary_retained_unclipped"] += 1
                feature = dict(feature)
                feature.pop("id", None)
                out.write(json.dumps(feature, ensure_ascii=False, separators=(",", ":")) + "\n")
                stats["written"] += 1
        report["layers"][layer] = dict(stats)
        if stats["written"] == 0:
            errors.append(f"{layer}: no features written")
    report["errors"] = errors
    QA.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps(report, ensure_ascii=False, indent=2))
    if errors:
        raise SystemExit(1)

if __name__ == "__main__":
    main()
