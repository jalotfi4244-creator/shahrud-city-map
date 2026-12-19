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

The current `wrangler.jsonc` declares `./public` as the Workers Static Assets directory and binds it as `ASSETS`. The Worker routes `/data/*.pmtiles` through `env.ASSETS.fetch()` with `run_worker_first`.

Cloudflare's documented individual-file limit for Workers Static Assets is **25 MiB**. The citywide archive is 5,251,312 bytes (about 5.01 MiB), below that limit. R2 is therefore not a prerequisite for this specific archive. See [Cloudflare's static asset limits](https://developers.cloudflare.com/changelog/post/2025-09-02-increased-static-asset-limits/).

The Worker currently removes the incoming `Range` header before fetching the full static asset and returns a cacheable `200` response. Cloudflare documents edge cache byte-range slicing for cacheable full responses. This behavior is covered by a unit test for the Worker response contract, but the live deployed endpoint still needs an integration check for actual `206 Partial Content` and `Content-Range` behavior. See [Cloudflare Cache Range requests](https://developers.cloudflare.com/workers/cache/configuration/).

## Candidate activation procedure (not yet performed)

1. Review the citywide PMTiles visually and verify the rendered roads, intersections, roundabouts, bridges and tunnels.
2. Copy the reviewed archive to `public/data/shahrud-city.pmtiles`.
3. Set `cityPmtilesUrl` to `/data/shahrud-city.pmtiles`, set `citywideBuild.status` to `published-worker-asset`, and update `coverage` to `citywide` only in the same change that adds the file.
4. Run the citywide asset guard test. It prevents activation when the file is absent, outside `public/`, empty, or larger than 25 MiB.
5. Verify `GET`, `HEAD`, and byte-range behavior against the deployed Worker; check content type, total length, `Content-Range`, cache behavior, and PMTiles client tile reads.
6. Keep the market pilot URL available for rollback until citywide validation passes.

## Guardrails

- This document does not authorize deployment or changing the live Worker.
- The citywide build remains QA-only until visual review is complete.
- Do not expose OSM shop/business features; administrators create and approve stores.
- Do not enable building, amenity, waterway, or green-space layers in the current road-only map experience.
- Do not fabricate ramps, bridge alignments, or central islands where source geometry is absent.
- R2 remains an optional future storage choice if archive size, update frequency, or operational needs outgrow static assets.
