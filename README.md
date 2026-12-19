# Shahrud City Map

A mobile-first Persian (RTL) city map and local-commerce application for Shahrud.

## Current map scope — streets first

The active rendering work is now restricted to the real street framework: roads, alleys, carriageways, mapped sidewalks/curbs, lane markings, mapped crossings, and later verified boulevard medians/roundabouts/traffic islands. Building and public-place overlays are intentionally not rendered in this phase; those will be curated tile by tile later.

Land parcels are a separate required GIS layer. The current OSM extract does not provide reliable cadastral plot boundaries, so the app does not invent parcel polygons from building footprints or landuse. Parcel geometry will be added only from authoritative cadastral/municipal data or careful georeferenced imagery digitization, with provenance and confidence recorded. Later buildings will be anchored to those parcel IDs.

See [the street-first and parcel accuracy policy](docs/current-map-scope.md). OSM road widths are still mostly incomplete; explicit widths are used where available, while lane/class-based display widths remain estimates rather than surveyed dimensions.

## Current deployed stage — 19 December 2026

- Cloudflare Worker and the mobile-first Persian web application are deployed.
- The active citywide map source is `/data/shahrud-city-roads.pmtiles`, published by [deployment run 50483277901](https://github.com/jalotfi4244-creator/shahrud-city-map/actions/runs/50483277901) from successful build run 50483217982.
- The published city archive is deliberately road-only: buildings, amenities, waterways, green-space overlays and shop POIs are not displayed. Stores remain administrator-created and approved only.
- The citywide vector archive was rebuilt successfully; the GIS regression suite, application tests, production build and JavaScript syntax checks all passed on commit `2b0f7de731bb8839ac8532032a1b115c44cea2c6`.
- The latest renderer adjustment increases the visibility of central road markings at higher zoom levels.
- Map pan, zoom, browser geolocation and the optional aerial-reference toggle are available. OpenStreetMap attribution is retained.

Important accuracy limits:
- Road alignments and most widths still come from OSM. Widths inferred from road class or lane count are estimates, not field-surveyed dimensions.
- The asphalt-like road display is not yet a complete manual digitization from current aerial imagery. Sidewalks, curbs, medians, crossings, bridges and grade-separated junctions must not be treated as verified unless their source geometry is explicitly validated.
- The aerial-reference layer is optional and its coverage/resolution is not guaranteed. It has not yet been used to derive the published road geometry.
- The final 2.5D cartographic treatment, authoritative parcel boundaries, Persian street search, admin store/product APIs and D1 database provisioning remain future work.

## Full-city extraction and citywide vector-tile QA — 19 December 2026

The latest clean full-city extraction completed in [run 50328147087](https://github.com/jalotfi4244-creator/shahrud-city-map/actions/runs/50328147087), artifact ID `17239429696`. The source GeoJSON contains 8,491 features: 5,744 roads, 562 buildings, 361 amenities, 255 landuse features, 91 natural features and 127 waterways. OSM shop/business features are not included in the retained display data. The raw PBF is an ephemeral workflow intermediate and is not retained in the uploaded artifact.

The latest five-layer citywide PMTiles QA build completed in [run 50330289004](https://github.com/jalotfi4244-creator/shahrud-city-map/actions/runs/50330289004), artifact ID `17240363657`, ZIP size 4,953,556 bytes; the PMTiles file is 5,251,312 bytes. It contains exactly five public base layers: `roads`, `buildings`, `amenities`, `waterways`, and `green_open`. No `osm_shops` layer is present.

### Geometry clipping and extent verification

Inspection of the earlier PMTiles header revealed that a large multipart nature-reserve feature (OSM relation 11506310, Tepal No Hunting Area) extended far outside the buffered city extraction envelope. The previous "retain complete geometry if it intersects" policy therefore caused the archive's declared bounds to expand well beyond Shahrud. Several road and waterway features also crossed the acquisition envelope.

The preparation pipeline now clips every intersecting display geometry to the buffered extraction envelope, excludes wholly outside features, and preserves each source geometry's dimension. This is a display/tile-preparation operation only; the original source GeoJSON remains unchanged in the extraction artifact. The latest extent QA reports:
- 44 road, 4 building, 4 amenity, 14 waterway and 23 green/open features clipped to the envelope.
- 1 wholly outside waterway feature excluded.
- Zero geometry or extent QA errors.

The new PMTiles v3 header confirms bounds `[54.900623, 36.3619429, 55.040287, 36.460161]`, matching the buffered extraction envelope. It contains 8,759 addressed tiles, 7,801 tile entries and 6,643 tile contents, with zoom levels 9–18. The earlier archive had 36,780 addressed tiles and bounds extending to longitude 54.589; the outlying multipart geometry no longer expands the archive.

The clipping change was merged after its synthetic GIS regression test and full Worker validation passed in [run 50330032232](https://github.com/jalotfi4244-creator/shahrud-city-map/actions/runs/50330032232). The post-merge citywide PMTiles build also completed successfully.

**This remains a QA artifact, not a production map deployment.** The live map still serves the clean market-area pilot. The citywide archive requires visual review and a suitable object-storage origin before activation. Cloudflare R2 is not enabled. The OSM boundary relation remains a candidate rather than a legally verified municipal boundary.

## Store-location governance

Store locations are never inferred from or displayed from OpenStreetMap. The current city export strips `shop` tags and excludes standalone shop-only POIs before retaining GeoJSON; features that also represent base-map geometry are preserved without the `shop` tag. The temporary raw PBF is not retained in the output artifact. No OSM shop layer is built. Every store must be created or entered by an administrator, assigned its verified map location by an administrator, and approved before it becomes visible. Merchant-submitted information may enter a pending-review queue later, but it does not appear publicly until admin approval. The future store layer is a separate application dataset, not part of the OSM base-map archive.

## Pilot vector-tile prototype

A separate workflow, `.github/workflows/pilot-vector-tiles.yml`, converts the latest successful pilot GeoJSON artifact into PMTiles using Tippecanoe. It consumes the existing full-city OSM artifact rather than downloading the Iran PBF again. The latest clean pilot extraction is [run 50329083010](https://github.com/jalotfi4244-creator/shahrud-city-map/actions/runs/50329083010), artifact ID `17239399404`: 1,209 retained features, 1,018 roads, 48 buildings, 97 amenities, zero shop-tagged features, zero invalid coordinates, and zero duplicate IDs. It derives from the refreshed full-city GeoJSON and uses exact geometry intersection with the pilot envelope; no shop POIs are retained. The corresponding clean vector-tile build is [run 50329164309](https://github.com/jalotfi4244-creator/shahrud-city-map/actions/runs/50329164309), artifact ID `17240768079`, ZIP size 835,972 bytes (PMTiles file 876,886 bytes). It is a QA artifact only and is not automatically published.

The Worker currently serves the earlier clean pilot asset at `/data/shahrud-market-pilot.pmtiles` (also zero shop POIs). Future pilot builds remain artifacts until visual review. The Worker implements byte-range responses required by PMTiles. This is only a market-area pilot, not citywide coverage or approved production GIS data.

## Progressive Web App shell

The app now includes a web-app manifest, installable app metadata, a service worker, and an offline fallback page. The service worker caches only same-origin application-shell files; it deliberately does not cache OpenStreetMap raster tiles or API responses. The interface shell can reopen offline after its first successful load, but the live base map, search and location data still require a network connection. This is not an offline map package.

## Pilot geographic extraction

Queries are saved under `data/queries/`:

- `shahrud-market-pilot.ql` — small feature extraction around the pilot area.
- `shahrud-boundary-candidates.ql` — initial broad search for possible administrative/place boundary candidates.
- `shahrud-boundary-review.ql` — focused candidate search around Shahrud, including administrative boundary relations/ways and city/town place nodes.
- `shahrud-admin-boundary-candidates.ql` — scans Iranian administrative levels 5–11, including the city-level convention (`admin_level=8`) and lower urban subdivisions.
- `.github/workflows/boundary-candidates.yml` — runs that query directly against Overpass and uploads raw OSM JSON plus derived boundary outputs as a 7-day GitHub Actions artifact; it uses the Geofabrik PBF only as a fallback when Overpass relation retrieval fails.
- `.github/workflows/city-data-extract.yml` — downloads the latest successful boundary artifact, derives a 1.5 km buffered extraction envelope, extracts the corresponding region from the latest Geofabrik Iran PBF with Osmium `smart` strategy, exports the full GeoJSON plus separate roads/buildings/amenities/waterways/green-space layers, and uploads the dataset with structural QA as a 7-day artifact. The envelope is an acquisition extent, not the legal city boundary.
- `scripts/build-city-boundary.mjs` — assembles the Overpass relation's outer way-member geometries, checks ring closure, Turf `boolean-valid` and self-intersections using Turf `kinks`. `scripts/validate-boundary-export.mjs` applies equivalent polygon and coordinate validation to the Geofabrik/Osmium fallback export.

Boundary queries return **candidates only**. A matching name or a bounding-box overlap does not prove that a relation is the correct municipal boundary. In the Iranian JOSM preset, `admin_level=8` is used for both large and small city boundaries; `admin_level=6` is county and `admin_level=7` is district. Levels 9–11 include village and urban subdivision/neighbourhood conventions, while level 5 is retained as broader administrative context and must be interpreted from its tags. This is a tagging convention, not proof that Shahrud's boundary is present or complete. Inspect names, `ref:sci`, admin level, member roles, geometry closure and relation completeness before accepting any candidate. Do not substitute the county or district boundary for the municipal boundary.

The pilot extraction uses this temporary bounding box (south, west, north, east):

- South: 36.415
- West: 54.955
- North: 36.430
- East: 54.975

This is a test area around the previously selected central-market reference point. It is **not** the official city boundary or a verified market boundary. Osmium's `complete_ways` strategy may include full ways extending beyond the requested box, so the resulting GeoJSON bounds can be larger than the requested extraction box.

### Latest clean pilot QA result — 18 December 2026

The latest extraction [run 50325164747](https://github.com/jalotfi4244-creator/shahrud-city-map/actions/runs/50325164747) completed successfully from the existing full-city OSM artifact. Its report contains 1,207 features: 1,019 roads, 46 buildings, 97 amenities, 8 landuse features, 5 natural features, zero waterways and **zero shop POIs**. Geometry types are 100 Points, 1,053 LineStrings and 54 MultiPolygons. Structural QA reports zero missing geometries, unsupported geometry types, invalid coordinates, empty coordinate arrays, short lines, short polygon rings, unclosed polygon rings or duplicate IDs.

The tile-preparation QA retained all 1,207 features, excluded zero shop features and zero invalid geometries. The PMTiles build completed successfully in [run 50325264774](https://github.com/jalotfi4244-creator/shahrud-city-map/actions/runs/50325264774), artifact ID `17239532133`. The current published pilot asset is the shop-free version. The older pilot extraction with 43 OSM shop features is superseded and must not be used.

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
