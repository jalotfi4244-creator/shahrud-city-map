# Citywide PMTiles hosting

## Current artifact

The citywide vector-tile build is a QA artifact, not the live map:

- Workflow run: `50402074696`
- Artifact: `17273018800`
- PMTiles size: `5,251,312` bytes
- Tile schema: PMTiles v3
- Zoom range: 9–18
- Source road features: 5,744

Do not set `cityPmtilesUrl` to a public path until the archive has been visually reviewed and copied into the Worker's static asset directory.

## Preferred first deployment candidate: Worker static assets

The current `wrangler.jsonc` already declares `./public` as the Workers Static Assets directory and binds it as `ASSETS`. The Worker routes `/data/*.pmtiles` through `env.ASSETS.fetch()` and `run_worker_first` so byte-range requests can be handled by the Worker cache path.

Cloudflare documents a 25 MiB maximum size for an individual Workers Static Asset. The current 5,251,312-byte citywide archive is below that limit. Therefore R2 is not a prerequisite for this specific archive.

Candidate activation procedure (not yet performed):

1. Review the citywide PMTiles visually and verify the rendered roads, intersections, roundabouts, bridges and tunnels.
2. Copy the reviewed archive to `public/data/shahrud-city.pmtiles`.
3. Set `cityPmtilesUrl` to `/data/shahrud-city.pmtiles` and update `coverage` only in the same change that adds the file.
4. Verify `GET`, `HEAD`, and byte-range behavior against the deployed Worker; check content type, total length, `Content-Range`, cache behavior, and PMTiles client tile reads.
5. Keep the market pilot URL available for rollback until citywide validation passes.

## Guardrails

- This document does not authorize deployment or changing the live Worker.
- The citywide build remains QA-only until visual review is complete.
- Do not expose OSM shop/business features; administrators create and approve stores.
- Do not enable building, amenity, waterway, or green-space layers in the current road-only map experience.
- Do not fabricate ramps, bridge alignments, or central islands where source geometry is absent.
- R2 remains an optional future storage choice if archive size, update frequency, or operational needs outgrow static assets.
