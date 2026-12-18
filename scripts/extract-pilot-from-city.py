#!/usr/bin/env python3
"""Extract a pilot-area GeoJSON subset without clipping source geometries."""
import json
import sys
from pathlib import Path
from shapely.geometry import box, shape

if len(sys.argv) != 4:
    raise SystemExit("Usage: extract-pilot-from-city.py city.geojson pilot.geojson report.json")

input_path, output_path, report_path = map(Path, sys.argv[1:])
bounds = {"west": 54.955, "south": 36.415, "east": 54.975, "north": 36.430}
envelope = box(bounds["west"], bounds["south"], bounds["east"], bounds["north"])
source = json.loads(input_path.read_text())
if source.get("type") != "FeatureCollection" or not isinstance(source.get("features"), list):
    raise SystemExit("Full-city input must be a GeoJSON FeatureCollection")

stats = {
    "input": len(source["features"]),
    "outsideEnvelopeExcluded": 0,
    "shopsExcluded": 0,
    "shopTagsStripped": 0,
    "invalidGeometryExcluded": 0,
    "output": 0,
}
features = []
base_tags = ("building", "highway", "amenity", "waterway", "leisure", "landuse", "natural", "public_transport", "railway", "man_made")

for original in source["features"]:
    geometry_doc = original.get("geometry")
    if not geometry_doc:
        stats["invalidGeometryExcluded"] += 1
        continue
    try:
        geometry = shape(geometry_doc)
    except Exception:
        stats["invalidGeometryExcluded"] += 1
        continue
    if geometry.is_empty or not geometry.is_valid:
        stats["invalidGeometryExcluded"] += 1
        continue
    if not geometry.intersects(envelope):
        stats["outsideEnvelopeExcluded"] += 1
        continue

    feature = dict(original)
    properties = dict(feature.get("properties") or {})
    if properties.get("shop") is not None:
        if any(properties.get(tag) is not None for tag in base_tags):
            properties.pop("shop", None)
            stats["shopTagsStripped"] += 1
        else:
            stats["shopsExcluded"] += 1
            continue
    feature["properties"] = properties
    features.append(feature)

stats["output"] = len(features)
if not features:
    raise SystemExit("No valid features intersect the pilot envelope")

output_path.parent.mkdir(parents=True, exist_ok=True)
report_path.parent.mkdir(parents=True, exist_ok=True)
output_path.write_text(json.dumps({"type": "FeatureCollection", "features": features}, ensure_ascii=False) + "\n")
report_path.write_text(json.dumps({"bounds": bounds, "policy": "exact geometry intersection; retain complete geometries without clipping; remove shop POIs and shop tags", **stats}, ensure_ascii=False, indent=2) + "\n")
print(json.dumps({"bounds": bounds, **stats}, ensure_ascii=False, indent=2))
