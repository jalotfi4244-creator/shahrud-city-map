# Shahrud City Map

A mobile-first Persian (RTL) city map and local-commerce application for Shahrud.

## Current deployed stage

- Cloudflare Worker and static application are deployed.
- The web app has a MapLibre + PMTiles vector-overlay path, with Leaflet as a fallback. Third-party OSM raster tiles are not used as a background, so unmanaged OSM shop labels cannot leak into the map.
- The old pilot archive containing OSM shop POIs was removed. A clean replacement is published at `/data/shahrud-market-pilot.pmtiles`; its QA confirms 1,207 valid features and zero shop POIs. The live map still covers only the small market pilot, not all of Shahrud.
- Map pan, zoom and browser geolocation are enabled.
- OpenStreetMap attribution is retained.

Not implemented yet:
- Public deployment of the five-layer citywide PMTiles archive (a QA artifact exists, but is not yet hosted for public use)
- The final 2.5D map style and multi-layer cartographic hierarchy
- Persian place/street search
- Admin-authenticated store CRUD, product, merchant and moderation APIs
- D1 database binding and applied migration (the proposed schema is in `database/migrations/0001_store_admin.sql`, but no database has been provisioned)

The Worker currently serves the clean market-pilot PMTiles archive through its byte-range endpoint. That small-file implementation is suitable only for the pilot; the full-city archive remains a separate QA artifact pending visual review and production object storage.

## Full-city extraction: spatial QA status (2026-12-18)

The full-city OSM extraction workflow completed successfully in [run 50311719782](https://github.com/jalotfi4244-creator/shahrud-city-map/actions/runs/50311719782). It downloaded the Geofabrik Iran PBF, extracted the buffered Shahrud candidate extent with Osmium `smart`, passed `osmium check-refs` with zero missing way-node references, exported GeoJSON, generated six thematic layers, and uploaded the result as the 7-day artifact [shahrud-city-osm-data](https://github.com/jalotfi4244-creator/shahrud-city-map/actions/runs/50311719782/artifacts/17233677127).

The historical source artifact from run `50311719782` included 141 shop-tagged OSM objects in its QA count. That artifact is superseded for public-map preparation. The current extraction workflow strips `shop` tags and excludes standalone shop-only POIs before producing the retained GeoJSON artifact, while preserving a feature if it also carries a base-map tag such as `building` or `highway`. The raw PBF is an ephemeral workflow intermediate and is no longer retained in the uploaded artifact. No shop layer is generated; administrator-created and approved records remain the only source of store locations. It includes 3,682 named features. Geometry types are 1,459 Points, 6,433 LineStrings and 720 MultiPolygons. Structural checks passed: zero missing geometries, unsupported geometry types, invalid coordinates, empty coordinate arrays or duplicate IDs.

The initial source-envelope diagnostic counted 820 features with at least one coordinate outside the buffered extraction envelope. This does **not** mean 820 visible map features were outside the city extent: 705 were untagged dependency Points used to reconstruct OSM ways/relations, and 110 bounding boxes overlapped the envelope despite having outside coordinates. The five public base-map display layers (roads, buildings, amenities, waterways and green/open space) are checked geometrically with Shapely. Only features wholly outside the envelope are excluded. Boundary-crossing geometries are retained intact without clipping. No source geometries were clipped.

This is a **successful source-data extraction and QA-reviewed vector-tile build, not an approved production GIS dataset**. The OSM boundary relation remains a candidate rather than a legally verified municipal boundary. Road topology, relation completeness and visual placement still require review against the rendered map. The extraction artifact expires after seven days unless retained elsewhere.

## Spatial QA diagnostic semantics

The extraction-envelope QA is a conservative bounding-box diagnostic, not a geometry intersection or clipping operation. It reports whether a feature has any vertices outside the envelope, then compares that feature's bounding box with the envelope. A bounding-box overlap does not prove that the actual geometry intersects the envelope; a disjoint bounding box is strong evidence that the feature is wholly outside. These diagnostics are used to prioritize review only. They do not authorize clipping, dropping, or publishing source geometries.

## Citywide multi-layer vector-tile QA build — 18 December 2026

The latest five-layer citywide QA build is [run 50327281329](https://github.com/jalotfi4244-creator/shahrud-city-map/actions/runs/50327281329), artifact [shahrud-city-multilayer-pmtiles](https://github.com/jalotfi4244-creator/shahrud-city-map/actions/runs/50327281329/artifacts/17239313174), ZIP size 5,540,425 bytes; the PMTiles archive is 6,195,279 bytes. It was built from the refreshed shop-free city extraction [run 50326799037](https://github.com/jalotfi4244-creator/shahrud-city-map/actions/runs/50326799037), artifact ID `17239963779`. The source GeoJSON contains 8,491 features, including 5,744 roads, 562 buildings, 361 amenities, 255 landuse, 91 natural features and 127 waterways; the shop count is zero. The archive contains exactly five public base layers: `roads`, `buildings`, `amenities`, `waterways`, and `green_open`; there is no `osm_shops` layer. Spatial QA reported no errors and retained boundary-crossing geometries without clipping.

**This is a QA artifact only and is not deployed to the public Worker.** The live map remains the clean market-area pilot. The citywide archive still needs binary metadata/tile inspection, browser visual review, and a suitable object-storage origin. Do not set `cityPmtilesUrl` to a nonexistent production URL or commit the full-city archive to Worker static assets as a shortcut. Cloudflare R2 is not enabled.

## Store-location governance

Store locations are never inferred from or displayed from OpenStreetMap. The current city export strips `shop` tags and excludes standalone shop-only POIs before retaining GeoJSON; features that also represent base-map geometry are preserved without the `shop` tag. The temporary raw PBF is not retained in the output artifact. No OSM shop layer is built. Every store must be created or entered by an administrator, assigned its verified map location by an administrator, and approved before it becomes visible. Merchant-submitted information may enter a pending-review queue later, but it does not appear publicly until admin approval. The future store layer is a separate application dataset, not part of the OSM base-map archive.

## Pilot vector-tile prototype

A separate workflow, `.github/workflows/pilot-vector-tiles.yml`, converts the latest successful pilot GeoJSON artifact into PMTiles using Tippecanoe. It consumes the existing full-city OSM artifact rather than downloading the Iran PBF again. The latest clean pilot extraction is [run 50327281394](https://github.com/jalotfi4244-creator/shahrud-city-map/actions/runs/50327281394), artifact ID `17240925660`: 1,209 retained features, 1,018 roads, 48 buildings, 97 amenities, zero shop-tagged features, zero invalid coordinates, and zero duplicate IDs. It derives from the refreshed full-city GeoJSON and uses exact geometry intersection with the pilot envelope; no shop POIs are retained. The corresponding clean vector-tile build is [run 50327330905](https://github.com/jalotfi4244-creator/shahrud-city-map/actions/runs/50327330905), artifact ID `17239663012`, ZIP size 835,972 bytes (PMTiles file 857 KB). It is a QA artifact only and is not automatically published. The Worker currently serves the earlier clean pilot asset from run `50325702528` at `/data/shahrud-market-pilot.pmtiles` (also zero shop POIs). Future pilot builds remain artifacts until visual review. The Worker implements byte-range responses required by PMTiles. This is only a market-area pilot, not citywide coverage or approved production GIS data.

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
