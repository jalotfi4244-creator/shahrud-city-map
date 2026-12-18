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

## Pilot geographic extraction

Two queries are saved under `data/queries/`:

- `shahrud-market-pilot.ql` — small feature extraction around the pilot area.
- `shahrud-boundary-candidates.ql` — searches for possible administrative/place boundary relations named Shahrud/شاهرود.

The boundary query returns **candidates only**. A matching name does not prove that a relation is the correct municipal boundary. Its geometry, tags, admin level and relation completeness must be inspected before using it as a city boundary.

It uses this temporary bounding box (south, west, north, east):

- South: 36.415
- West: 54.955
- North: 36.430
- East: 54.975

This is a test area around the previously selected central-market reference point. It is **not** the official city boundary or a verified market boundary.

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
