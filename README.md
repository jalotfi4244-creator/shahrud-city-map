# Shahrud City Map

A mobile-first Persian (RTL) city map and local-commerce application for Shahrud.

## Current deployed stage

- Cloudflare Worker and static application are deployed.
- The web app displays an interactive Leaflet map using the standard OpenStreetMap raster tile service.
- Map pan, zoom and browser geolocation are enabled.
- OpenStreetMap attribution is visible on the map.

Not implemented yet:
- A locally processed Shahrud vector dataset
- Dedicated vector tiles / PMTiles and the final 2.5D map style
- Persian place/street search
- Store, product, merchant and moderation APIs

The live OSM raster layer is a temporary base-map preview. It is not the project's own GIS database and must not be bulk-downloaded or treated as an offline tile package.

## Full-city extraction: spatial QA status (2026-12-18)

The full-city OSM extraction workflow completed and produced 8,612 GeoJSON features: 5,744 roads, 562 buildings, and 141 shops, among other layers. Structural checks passed (no missing geometries, invalid coordinate ranges, empty geometries, or duplicate IDs).

The first extraction-envelope diagnostic found 820 features containing at least one coordinate outside the buffered extraction envelope (3,031 coordinates in total). The sample list begins with untagged point features, consistent with complete-way/relation member retention during smart extraction, but the current report does not yet prove the cause or quantify the out-of-envelope counts by geometry type. This output is therefore a source dataset for further QA, not an approved display dataset. Do not treat the buffered extraction envelope as the legal city boundary, and do not clip source geometry blindly: roads and multipolygon relations may legitimately cross the envelope. A geometry-aware display clipping/selection stage and a separate review of relation completeness are required before production map publication.

## Spatial QA diagnostic semantics

The extraction-envelope QA is a conservative bounding-box diagnostic, not a geometry intersection or clipping operation. It reports whether a feature has any vertices outside the envelope, then compares that feature's bounding box with the envelope. A bounding-box overlap does not prove that the actual geometry intersects the envelope; a disjoint bounding box is strong evidence that the feature is wholly outside. These diagnostics are used to prioritize review only. They do not authorize clipping, dropping, or publishing source geometries.

## Progressive Web App shell

The app now includes a web-app manifest, installable app metadata, a service worker, and an offline fallback page. The service worker caches only same-origin application-shell files; it deliberately does not cache OpenStreetMap raster tiles or API responses. The interface shell can reopen offline after its first successful load, but the live base map, search and location data still require a network connection. This is not an offline map package.

## Pilot geographic extraction

Queries are saved under `data/queries/`:

- `shahrud-market-pilot.ql` — small feature extraction around the pilot area.
- `shahrud-boundary-candidates.ql` — initial broad search for possible administrative/place boundary candidates.
- `shahrud-boundary-review.ql` — focused candidate search around Shahrud, including administrative boundary relations/ways and city/town place nodes.
- `shahrud-admin-boundary-candidates.ql` — scans Iranian administrative levels 5–11, including the city-level convention (`admin_level=8`) and lower urban subdivisions.
- `.github/workflows/boundary-candidates.yml` — runs that query directly against Overpass and uploads raw OSM JSON plus derived boundary outputs as a 7-day GitHub Actions artifact; it uses the Geofabrik PBF only as a fallback when Overpass relation retrieval fails.
- `.github/workflows/city-data-extract.yml` — downloads the latest successful boundary artifact, derives a 1.5 km buffered extraction envelope, extracts the corresponding region from the latest Geofabrik Iran PBF with Osmium `smart` strategy, exports the full GeoJSON plus separate roads/buildings/shops/amenities/waterways/green-space layers, and uploads the dataset with structural QA as a 7-day artifact. The envelope is an acquisition extent, not the legal city boundary.
- `scripts/build-city-boundary.mjs` — assembles the Overpass relation's outer way-member geometries, checks ring closure, Turf `boolean-valid` and self-intersections using Turf `kinks`. `scripts/validate-boundary-export.mjs` applies equivalent polygon and coordinate validation to the Geofabrik/Osmium fallback export.

Boundary queries return **candidates only**. A matching name or a bounding-box overlap does not prove that a relation is the correct municipal boundary. In the Iranian JOSM preset, `admin_level=8` is used for both large and small city boundaries; `admin_level=6` is county and `admin_level=7` is district. Levels 9–11 include village and urban subdivision/neighbourhood conventions, while level 5 is retained as broader administrative context and must be interpreted from its tags. This is a tagging convention, not proof that Shahrud's boundary is present or complete. Inspect names, `ref:sci`, admin level, member roles, geometry closure and relation completeness before accepting any candidate. Do not substitute the county or district boundary for the municipal boundary.

The pilot extraction uses this temporary bounding box (south, west, north, east):

- South: 36.415
- West: 54.955
- North: 36.430
- East: 54.975

This is a test area around the previously selected central-market reference point. It is **not** the official city boundary or a verified market boundary. Osmium's `complete_ways` strategy may include full ways extending beyond the requested box, so the resulting GeoJSON bounds can be larger than the requested extraction box.

### Pilot QA result — 18 December 2026

The GitHub Actions extraction completed successfully. The archived output contains the GeoJSON, a short report and a structured QA report:

[Open successful extraction run](https://github.com/jalotfi4244-creator/shahrud-city-map/actions/runs/50301349055)

- 1,250 total features: 1,019 with `highway`, 48 with `building`, 43 with `shop`, and 97 with `amenity` tags.
- Geometry types: 141 Points, 1,054 LineStrings and 55 MultiPolygons.
- 698 features have a `name`, `name:fa` or `name:en` value.
- The structural checks found zero missing geometries, unsupported geometry types, invalid coordinate values, empty coordinate arrays, short lines, short polygon rings, unclosed polygon rings or duplicate IDs.
- The exported coordinate bounds are 54.9500678–54.9787295 longitude and 36.4102314–36.4417316 latitude. These bounds extend beyond the requested box because complete ways are retained.

This is **structural GeoJSON QA only**. It does not validate polygon self-intersections, road-network connectivity, the correctness of street placement, completeness of OSM coverage or the legal city boundary. The 48 mapped buildings are not sufficient evidence of complete building coverage; do not fabricate missing footprints.

### Shahrud city-relation geometry review — 18 December 2026

A separate successful boundary-candidate workflow retrieved OSM relation `11506311` (tagged `boundary=administrative`, `place=city`, `admin_level=7`, `name=شهر شاهرود`, `name:en=Shahrud`, and `source=shahrood.ir`).

[Open the latest successful boundary-candidate workflow run](https://github.com/jalotfi4244-creator/shahrud-city-map/actions/runs/50304837016)

The downloaded relation detail contains 13 outer way members and one `admin_centre` node. A geometry review assembled the 13 outer segments into one closed ring containing 424 coordinates. All segment endpoints connected; the resulting polygon passed the Shapely validity check (`Valid Geometry`). Its coordinate bounds are 54.9173659–55.0235438 longitude and 36.3755086–36.4465952 latitude. The rough degree-based area estimate (about 33.58 km²) is not a survey-grade area measurement.

**Interpretation limit:** this confirms that the retrieved OSM relation geometry is structurally connected, closed and valid as a polygon. It does not independently establish the legal or cadastral municipal boundary. The relation's `source=shahrood.ir` tag is provenance metadata, not independent legal verification. Keep it labeled as a *city-boundary candidate* until compared with an authoritative municipal or national boundary source.

The latest successful boundary-candidate run with the Turf self-intersection gate is `50306935163` ([workflow](https://github.com/jalotfi4244-creator/shahrud-city-map/actions/runs/50306935163), artifact ID `17231317431`). It retrieved relation `11506311` and assembled 13 outer members into one closed ring with 424 coordinates. QA reports `turfBooleanValid=true`, `selfIntersectionCount=0`, and `geometryTopologyValid=true`; the endpoint-degree histogram is 13 endpoints of degree 2. Bounds are 54.9173659–55.0235438 longitude / 36.3755086–36.4465952 latitude. The artifact contains the raw relation response, candidate GeoJSON, QA JSON and source report. A separate Shapely review also reported `Valid Geometry`. The boundary is still an OSM candidate, not legal-boundary verification or cadastral survey validation. The workflow now also generates an Osmium `.poly` clipping file after successful geometry validation. `scripts/derive-osmium-bbox.mjs` derives a separate 1.5 km buffered extraction envelope from the candidate geometry; that envelope is for data acquisition only and is not the municipal boundary. The derived files are retained as a 7-day artifact, not committed production data. Do not treat this relation as the final legal boundary until authoritative municipal verification is complete.

### Run the pilot query

1. Open [Overpass Turbo](https://overpass-turbo.eu/) in a browser.
2. Copy the complete contents of `data/queries/shahrud-market-pilot.ql` into the query editor.
3. Run the query once. Avoid repeated or parallel requests.
4. Use Export → GeoJSON and save the result for review.
5. Keep the original export unchanged. Any cleaned or simplified geometry must be stored as a separate derived dataset.

Public Overpass servers are shared community infrastructure. Use them for a one-off small pilot only; do not make the production website depend on a public Overpass instance. For larger city-wide extraction, prefer a regional OSM extract and process it separately. See the [Overpass API guidance](https://wiki.openstreetmap.org/wiki/Overpass_API).

## Data integrity rules

- Preserve OSM element type and ID, tags, and source timestamp where available.
- Do not infer missing buildings or road alignments.
- Do not treat geometric crossings as connected road junctions without checking OSM topology, bridge, tunnel and layer tags.
- Keep source geometry separate from display-simplified geometry.
- Record the source date and extraction extent for every dataset.
- OSM-derived published data must retain attribution and comply with the ODbL.

## Development

Requirements: Node.js 20+.

```sh
npm install
npm run build
npm run dev
```

## Deploy

```sh
npm run deploy
```

## Browser GeoJSON review tool

After deployment, open `/import.html` on a phone or desktop. Select a small GeoJSON export from Overpass Turbo. The page reads the file locally in the browser, previews features on a map, counts roads/buildings/other features, flags missing or invalid geometries and coordinates outside a broad Shahrud QA envelope, and lets you download the geometrically readable features as a separate GeoJSON. It does not upload the selected file. This is a preliminary review aid, not full GIS topology validation.
