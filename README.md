# Shahrud City Map

A mobile-first Persian (RTL) city map and local-commerce application for Shahrud.

## Current deployed stage

- Cloudflare Worker and static application are deployed.
- The web app has a MapLibre + PMTiles vector-overlay path, with Leaflet as a fallback. Third-party OSM raster tiles are not used as a background, so unmanaged OSM shop labels cannot leak into the map.
- The previous market-area PMTiles archive was disabled because it contained OSM shop POIs. A replacement archive is being rebuilt without shop features; until that passes QA, the pilot overlay remains disabled.
- Map pan, zoom and browser geolocation are enabled.
- OpenStreetMap attribution is retained.

Not implemented yet:
- A citywide, spatially QA-approved Shahrud vector dataset
- The final 2.5D map style and multi-layer cartographic hierarchy
- Persian place/street search
- Store, product, merchant and moderation APIs

The map canvas uses a neutral background until a clean vector archive is available. The PMTiles endpoint currently serves only the previous small pilot archive; it is not assumed to be suitable for the full citywide archive.

## Full-city extraction: spatial QA status (2026-12-18)

The full-city OSM extraction workflow completed successfully in [run 50311719782](https://github.com/jalotfi4244-creator/shahrud-city-map/actions/runs/50311719782). It downloaded the Geofabrik Iran PBF, extracted the buffered Shahrud candidate extent with Osmium `smart`, passed `osmium check-refs` with zero missing way-node references, exported GeoJSON, generated six thematic layers, and uploaded the result as the 7-day artifact [shahrud-city-osm-data](https://github.com/jalotfi4244-creator/shahrud-city-map/actions/runs/50311719782/artifacts/17233677127).

The source extraction contains roads, buildings, amenities, landuse, natural features and waterways. Store/shop POIs are deliberately excluded from extraction and public map layers; the administration panel will be the sole source of store locations. It includes 3,682 named features. Geometry types are 1,459 Points, 6,433 LineStrings and 720 MultiPolygons. Structural checks passed: zero missing geometries, unsupported geometry types, invalid coordinates, empty coordinate arrays or duplicate IDs.

The initial source-envelope diagnostic counted 820 features with at least one coordinate outside the buffered extraction envelope. This does **not** mean 820 visible map features were outside the city extent: 705 were untagged dependency Points used to reconstruct OSM ways/relations, and 110 bounding boxes overlapped the envelope despite having outside coordinates. The five public base-map display layers (roads, buildings, amenities, waterways and green/open space) are checked geometrically with Shapely. Only features wholly outside the envelope are excluded. Boundary-crossing geometries are retained intact without clipping. No source geometries were clipped.

This is a **successful source-data extraction and QA-reviewed vector-tile build, not an approved production GIS dataset**. The OSM boundary relation remains a candidate rather than a legally verified municipal boundary. Road topology, relation completeness and visual placement still require review against the rendered map. The extraction artifact expires after seven days unless retained elsewhere.

## Spatial QA diagnostic semantics

The extraction-envelope QA is a conservative bounding-box diagnostic, not a geometry intersection or clipping operation. It reports whether a feature has any vertices outside the envelope, then compares that feature's bounding box with the envelope. A bounding-box overlap does not prove that the actual geometry intersects the envelope; a disjoint bounding box is strong evidence that the feature is wholly outside. These diagnostics are used to prioritize review only. They do not authorize clipping, dropping, or publishing source geometries.

## Citywide multi-layer vector-tile QA build — 18 December 2026

The earlier successful citywide QA build [run 50322900492](https://github.com/jalotfi4244-creator/shahrud-city-map/actions/runs/50322900492) produced a six-layer archive including OSM shop points. That archive is now superseded and must not be used for deployment. The revised pipeline removes shop extraction and generates only five base layers: `roads`, `buildings`, `amenities`, `waterways`, and `green_open`. A fresh build is required before visual review or deployment.

**This is a QA artifact only. It is not deployed to the public Worker.** The live map remains the market-area pilot because the citywide archive still needs binary metadata/tile inspection, browser visual review, and a suitable object-storage origin. Do not set `cityPmtilesUrl` to a nonexistent production URL or commit this archive to Worker static assets as a shortcut. Cloudflare R2 was not enabled at the time of this build.

## Store-location governance\n\nStore locations are not imported, inferred, extracted or displayed from OpenStreetMap. OSM shop features are excluded from the city extraction and PMTiles build. Every store must be created or entered by an administrator, assigned its verified map location by an administrator, and approved before it becomes visible. Merchant-submitted information may enter a pending-review queue later, but it does not appear publicly until admin approval. The future store layer is a separate application dataset, not part of the OSM base-map archive.\n\n## Pilot vector-tile prototype

A separate workflow, `.github/workflows/pilot-vector-tiles.yml`, converts the latest successful pilot GeoJSON artifact into an experimental PMTiles package using Tippecanoe. It consumes the existing GitHub Actions artifact rather than downloading the Iran PBF again. The previous 568,344-byte archive was committed under `public/data/` and served by the Cloudflare Worker at `/data/shahrud-market-pilot.pmtiles`; it is now disabled because it included OSM shop POIs. A clean replacement will be rebuilt from the revised extraction that excludes `shop` tags. The Worker implements byte-range responses required by PMTiles; six automated tests cover range, suffix-range, full-file, invalid-range, HEAD and unsupported-method behavior. The Worker deployment for commit `694aef30a9f055eafe6b9ad8bdad295aa324a253` completed successfully on 2026-12-18 (version `feac6c9c-6c13-4d41-b2f6-1c42faf097c4`). Browser-side visual rendering has not yet been independently verified. This is still only a market-area pilot, not citywide coverage or approved production GIS data.

Pilot extraction run: [50312784861](https://github.com/jalotfi4244-creator/shahrud-city-map/actions/runs/50312784861). The source artifact is retained for seven days.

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
