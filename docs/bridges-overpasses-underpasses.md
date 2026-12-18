# Bridges, overpasses and underpasses

## Source geometry audit

The latest full-city Shahrud road extract contains:
- 5,744 highway features in total;
- 36 road segments tagged `bridge=yes` (all 36 have `layer=1`);
- 6 road segments tagged `tunnel=yes` (all 6 have `layer=-1`);
- 45 road features with an explicit `layer` value: 38 at `+1` and 7 at `-1`.

These are mapped OSM features, not a claim that every physical bridge or underpass in Shahrud is present. Unmapped structures must not be invented.

## Rendering

The road-only style uses:
- a muted deck-edge band around explicitly tagged bridge road geometry;
- a dark portal/edge treatment plus a dashed centreline for explicitly tagged tunnel geometry;
- the OSM `layer` attribute as grade-separation evidence, not as a substitute for missing geometry.

The citywide renderer applies these treatments to the `roads` vector layer. The pilot renderer applies the same treatment only to highway-tagged line features. A bridge/tunnel treatment does not create new road geometry; it emphasizes source geometry that already exists.

## Accuracy and next data needed

For stronger overpass/underpass depiction, use verified bridge deck polygons, retaining-wall/abutment outlines, tunnel portal points, and road-edge geometry from municipal/cadastral or georeferenced imagery sources. Until those are available, the current line-based deck and tunnel styling is a cartographic representation only.

No building or public-place layer is rendered in the current phase. Land-parcel geometry remains a separate future layer and must not be inferred from road edges or building footprints.
