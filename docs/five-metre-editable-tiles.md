# Five-metre editable map tiles and close-zoom policy

## Tile grid

Use a fixed metric grid in a local projected coordinate system (metric CRS, not longitude/latitude degrees). Each logical cell is exactly 5 m × 5 m on the ground.

- Grid origin and CRS are versioned project constants. Never derive IDs from a tile's current screen position.
- A cell ID is deterministic from integer grid coordinates, for example `T5-E123456-N987654`. The exact encoding may be compacted, but the integer coordinates remain the source of truth.
- Create records only for occupied/edited cells; do not generate millions of empty records for the whole city.
- Admin search supports tile ID and map click. Selecting a cell shows its ID, grid coordinates, geographic center, and bounds.
- Each cell is an independent edit unit. Replacing a PNG or metadata in one cell must not rewrite neighboring cells.
- PNGs are transparent visual assets, not the geographic grid itself. Keep image asset/version separate from cell placement so one asset can be reused where appropriate.
- A building that spans several cells should be one logical building record with a footprint/anchor and references to the affected cells; avoid splitting one building into unrelated fragments merely because it crosses a grid line.
- Roads and the fixed city base remain a separate immutable layer. Editing a cell overlay must never regenerate the road PMTiles archive.

## Admin workflow

1. Search a stable tile ID or click the map to select a 5 m cell.
2. Show the selected cell boundary and neighboring IDs as an optional editing guide.
3. Upload or choose a transparent PNG, preview it at the selected ground anchor, and adjust scale/offset.
4. Save only that cell's overlay record and asset version.
5. Keep revision history so a prior PNG/placement can be restored.

Do not expose a public write endpoint. Persistence and upload require authenticated admin authorization and object storage; the current Worker has no admin identity, database, or upload API yet. This document defines the data model direction, not a claim that the editor or backend already exists.

## Zoom levels

The interactive map now permits zoom level 22. The current city PMTiles archive has source data only through zoom 18, so MapLibre overzooms those vector tiles at levels 19–22. This makes the view closer, but does not create new survey detail. Crisp close-up buildings and parcel-level editing depend on the independent 5 m grid and high-resolution transparent PNG assets. New source detail can be added later without changing the tile IDs.
