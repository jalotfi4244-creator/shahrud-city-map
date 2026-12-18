# Road width and streetscape rendering

## Rendering policy

The city map renders road corridors as separate cartographic bands:
- asphalt carriageway, scaled in ground metres at Shahrud's latitude;
- mapped sidewalks only where OSM has an explicit sidewalk tag;
- directional left/right sidewalks are offset to the tagged side;
- curb edges around mapped sidewalks (drawn above the asphalt so they remain visible);
- bridge-deck edge accents only on explicitly tagged bridges;
- dashed tunnel centerlines only on explicitly tagged tunnels;
- dashed lane markings only where more than one lane is mapped;
- individually mapped trees as canopy symbols.

Road width precedence:
1. Explicit OSM `width` in metres.
2. `lanes × 3.2 m` when lane count is mapped.
3. A road-class cartographic estimate for display only.

The third case is not a measured road width and must never be described as surveyed or exact. Sidewalk/curb bands are layered after the asphalt stroke to avoid being hidden beneath it. It is a visual fallback until authoritative width data or field measurements are available. Missing sidewalks and trees are not invented.

## Current source-data audit

Audit of the 5,744 road features in the 18 December 2026 city extraction:
- explicit `width`: 1 feature;
- `lanes`: 116 features;
- `sidewalk`: 15 features;
- `surface`: 244 features;
- `oneway`: 979 features;
- `maxspeed`: 2,801 features;
- `lit`: 21 features.

The green/open-space layer has 518 features, but only 2 are individually mapped `natural=tree` points.

This means the existing OSM extract is not sufficiently surveyed to draw every asphalt edge, curb, sidewalk, lane stripe or roadside tree at true physical dimensions. The current style uses measured/mapped tags where available and clearly approximate class widths elsewhere.

## How to reach true street-level fidelity

To make the map match the real built environment, enrich the base GIS in this order:
1. Obtain authoritative road-edge, carriageway-width, sidewalk, curb and tree inventory data from municipal/cadastral sources where available.
2. Otherwise digitize road and sidewalk polygons against suitable recent aerial imagery, preserving source and capture date.
3. Add field-verified width measurements for key corridors and intersections.
4. Store tree positions as individual points with species/canopy size only when verified.
5. Keep each data source and confidence level separate; never silently convert a class estimate into a measured width.

OSM store/business POIs remain excluded. Store placement remains administrator-created and approved.


## Building massing and 2.5D treatment

The citywide and market-pilot renderers share a conservative building-height policy:
- extrude only polygon features tagged as buildings and carrying an explicit `height` or `building:levels` value;
- prefer numeric `height`, otherwise estimate 3 metres per mapped level;
- clamp display height to 3–60 metres to avoid malformed or extreme values;
- keep footprints without height metadata flat rather than inventing storeys;
- apply a subtle, viewport-offset, low-opacity extrusion beneath the main volume as a depth cue;
- distinguish mapped building categories with muted roof/wall tones where a category tag exists.

The offset shadow is a cartographic cue, not a physical sunlight simulation. Its screen-space offset is deliberately small and does not change the map bearing. The pilot and citywide styles use separate source layers but the same height and filter policy.

The current OSM extract has 562 building features citywide, but the availability and quality of `height` and `building:levels` tags must be checked before interpreting the 2.5D view as a complete representation of building heights. Flat footprints are intentional where those attributes are missing.
