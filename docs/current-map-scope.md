# Current map phase: streets and land parcels

## Scope

The current rendering phase is deliberately limited to the real street framework of Shahrud:
- streets, alleys and service roads;
- carriageways with mapped surface material and width metadata;
- sidewalks and curbs only where the source explicitly records them;
- medians, boulevard geometry, roundabouts and traffic islands only where their actual polygons or boundaries are available;
- lane markings and pedestrian crossings only where mapped;
- individually verified/mapped street-tree points.

Do not render building volumes, building footprints as finished structures, public-place/amenity overlays, shop POIs, or generic park/green-space fills in this phase. Those elements are reserved for later tile-by-tile manual construction/curation.

The pilot renderer must filter line features to OSM `highway` features. It must not reinterpret every line in a mixed pilot archive (e.g. waterways or boundaries) as a road.

## Parcel / plot geometry

A land parcel is a cadastral or independently verified ground polygon, not the footprint of a building and not a guessed rectangle between roads. The current OSM extract does not contain a reliable citywide cadastral parcel layer. Therefore no synthetic parcel boundaries are drawn.

The future `land_parcels` vector layer must be sourced from one of:
1. an authoritative cadastral/municipal parcel dataset with permission to use it; or
2. manual digitization against sufficiently recent, georeferenced aerial imagery, with each feature marked as interpreted/unverified until checked.

Each parcel feature should carry:
- stable `parcel_id` (not an OSM ID);
- polygon geometry in WGS84 for the map pipeline;
- source type and source reference;
- capture/verification date;
- confidence/status (e.g. `surveyed`, `imagery_digitized_unverified`, `needs_review`);
- optional parcel number only if legally/publicly shareable.

Parcel boundaries must be separate from buildings. Later, each manually constructed building object will reference one parcel ID and retain its own footprint, orientation, dimensions, and source evidence. Do not infer parcel shape, area, frontage, setbacks, or building placement from nearby building footprints.

## Accuracy policy

- Explicit measured width/geometry takes precedence.
- Lane-count-derived width and highway-class widths are cartographic fallbacks only, never surveyed measurements.
- Missing sidewalks, medians, curbs, islands, or trees are not invented.
- If aerial imagery or cadastral geometry is unavailable, mark the area as missing data instead of drawing false precision.
- Store POIs remain excluded from OSM and third-party feeds; stores are manually entered and geolocated by administrators in a separate layer.

## Current data limitation

The latest full-city OSM extraction includes 5,744 road features but only 1 explicit road-width tag, 116 lane-count tags, 15 sidewalk tags, and 2 individually mapped tree points. OSM is consequently a useful network skeleton, not a complete survey of the road edges or parcels. A citywide cadastral/parcel layer is not yet available in the repository.
