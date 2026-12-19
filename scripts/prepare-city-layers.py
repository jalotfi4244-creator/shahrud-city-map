#!/usr/bin/env python3
"""Prepare clipped, non-commercial OSM base layers for city PMTiles."""
import json
from collections import Counter
from pathlib import Path
from shapely.geometry import (
    GeometryCollection, LineString, MultiLineString, MultiPoint,
    MultiPolygon, Point, Polygon, box, mapping, shape,
)
from shapely.ops import transform, unary_union
from pyproj import Transformer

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

def matching_parts(geometry, dimension):
    """Return only non-empty primitive parts matching the source dimension."""
    primitive_types = {
        0: Point,
        1: LineString,
        2: Polygon,
    }
    multi_types = {
        0: MultiPoint,
        1: MultiLineString,
        2: MultiPolygon,
    }
    if isinstance(geometry, primitive_types[dimension]):
        return [geometry]
    if isinstance(geometry, multi_types[dimension]):
        return list(geometry.geoms)
    if isinstance(geometry, GeometryCollection):
        parts = []
        for child in geometry.geoms:
            parts.extend(matching_parts(child, dimension))
        return parts
    return []

def preserve_source_dimension(clipped, source_dimension):
    parts = matching_parts(clipped, source_dimension)
    if not parts:
        return None
    if len(parts) == 1:
        return parts[0]
    multi_type = {0: MultiPoint, 1: MultiLineString, 2: MultiPolygon}[source_dimension]
    return multi_type(parts)


def estimated_carriageway_width(properties):
    highway = properties.get("highway", "residential")
    try:
        explicit = float(properties.get("width:carriageway") or properties.get("width") or 0)
    except (TypeError, ValueError):
        explicit = 0
    if 2.5 <= explicit <= 40:
        return explicit
    try:
        lanes = float(properties.get("lanes") or 0)
    except (TypeError, ValueError):
        lanes = 0
    oneway = str(properties.get("oneway", "")).lower() in ("yes", "1", "true", "-1")
    if lanes > 0:
        return max(3.8, lanes * (3.45 if oneway else 3.3) + (0.8 if oneway else 1.4))
    if oneway:
        return {"motorway": 7.5, "trunk": 7.0, "primary": 6.8, "secondary": 6.5,
                "tertiary": 6.0, "residential": 4.5, "unclassified": 4.8, "service": 4.0}.get(highway, 4.5)
    return {"motorway": 25, "trunk": 21, "primary": 16, "secondary": 14, "tertiary": 11,
            "unclassified": 9, "residential": 8, "living_street": 7, "service": 6, "track": 4.5}.get(highway, 7)


def write_merged_road_surfaces(input_path, output_path, extent):
    to_metric = Transformer.from_crs("EPSG:4326", "EPSG:32640", always_xy=True).transform
    to_wgs84 = Transformer.from_crs("EPSG:32640", "EPSG:4326", always_xy=True).transform
    source = json.loads(input_path.read_text(encoding="utf-8"))
    pedestrian = {"footway", "path", "pedestrian", "cycleway", "steps", "bridleway", "corridor"}
    buffers = []
    skipped = 0
    for feature in source.get("features", []):
        geom_doc = feature.get("geometry")
        props = feature.get("properties") or {}
        if not geom_doc or props.get("highway") in pedestrian:
            skipped += 1
            continue
        geometry = shape(geom_doc)
        if geometry.is_empty or geometry.geom_type not in ("LineString", "MultiLineString"):
            skipped += 1
            continue
        metric_line = transform(to_metric, geometry.intersection(extent))
        if metric_line.is_empty:
            continue
        buffers.append(metric_line.buffer(estimated_carriageway_width(props) / 2, cap_style=1, join_style=1, resolution=4))
    if not buffers:
        raise SystemExit("No motor-vehicle road centerlines available for asphalt surface generation")
    merged = unary_union([part.buffer(3.0, join_style=1).buffer(-3.0, join_style=1) for part in buffers])
    if not merged.is_valid:
        merged = merged.buffer(0)
    polygons = [merged] if merged.geom_type == "Polygon" else list(merged.geoms) if merged.geom_type == "MultiPolygon" else []
    output_path.parent.mkdir(parents=True, exist_ok=True)
    written = 0
    with output_path.open("w", encoding="utf-8") as out:
        for polygon in polygons:
            if polygon.is_empty or polygon.area < 3:
                continue
            geographic = transform(to_wgs84, polygon.simplify(0.35, preserve_topology=True))
            clipped = geographic.intersection(extent)
            if clipped.is_empty:
                continue
            out.write(json.dumps({"type": "Feature", "properties": {
                "highway": "road_surface", "surface": "asphalt",
                "source": "estimated-from-osm-road-centerlines"
            }, "geometry": mapping(clipped)}, ensure_ascii=False, separators=(",", ":")) + "\n")
            written += 1
    return {"surface_polygons": written, "centerlines_buffered": len(buffers), "non_motor_or_invalid_skipped": skipped}


def main():
    extent_doc = json.loads((INPUT / "shahrud-city-extract-bbox.json").read_text())
    b = extent_doc["bufferedBounds"]
    extent = box(b["west"], b["south"], b["east"], b["north"])
    OUTPUT.mkdir(parents=True, exist_ok=True)
    QA.parent.mkdir(parents=True, exist_ok=True)
    report = {
        "extent": b,
        "policy": "exclude wholly-outside features and clip intersecting geometries to the buffered extraction envelope; preserve the source geometry dimension",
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

                source_dimension = (0 if geom.geom_type in ("Point", "MultiPoint") else
                                    1 if geom.geom_type in ("LineString", "MultiLineString") else 2)
                clipped = geom.intersection(extent)
                clipped = preserve_source_dimension(clipped, source_dimension)
                if clipped is None or clipped.is_empty:
                    stats["empty_after_clip"] += 1
                    continue
                if not clipped.is_valid:
                    stats["invalid_after_clip"] += 1
                    errors.append(f"{layer}:{feature.get('id', 'unknown')}: invalid geometry after clipping")
                    continue
                if not extent.covers(clipped):
                    errors.append(f"{layer}:{feature.get('id', 'unknown')}: clipped geometry exceeds extraction envelope")
                    continue
                if not extent.covers(geom):
                    stats["clipped_to_extent"] += 1
                else:
                    stats["fully_inside"] += 1

                feature = dict(feature)
                feature.pop("id", None)
                feature["geometry"] = mapping(clipped)
                out.write(json.dumps(feature, ensure_ascii=False, separators=(",", ":")) + "\n")
                stats["written"] += 1
        report["layers"][layer] = dict(stats)
        if stats["written"] == 0:
            errors.append(f"{layer}: no features written")
    report["road_surfaces"] = write_merged_road_surfaces(INPUT / LAYERS["roads"], OUTPUT / "road_surfaces.geojsonl", extent)
    report["errors"] = errors
    QA.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps(report, ensure_ascii=False, indent=2))
    if errors:
        raise SystemExit(1)

if __name__ == "__main__":
    main()
