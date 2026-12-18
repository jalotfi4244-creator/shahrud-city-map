# Shahrud City Map

A mobile-first Persian (RTL) city map and local-commerce application for Shahrud.

## Current stage

This repository contains the initial Cloudflare Worker and static application shell.

Implemented:
- Cloudflare Worker entry point
- `/api/health` health endpoint
- Persian RTL mobile-first interface
- Initial search, category and geolocation interactions
- Build-time file validation

Not implemented yet:
- Real OpenStreetMap extracts for Shahrud
- GIS database or tile generation
- MapLibre map renderer and published vector tiles
- Store, product, merchant and moderation APIs

The current map panel is explicitly a placeholder. It must not be presented as real geographic data.

## Development

Requirements: Node.js 20+.

```sh
npm install
npm run build
npm run dev
```

## Deploy

After reviewing the Cloudflare account and Worker configuration:

```sh
npm run deploy
```

## Data and attribution

The planned base geographic source is OpenStreetMap. Published OSM-derived data must retain the required OpenStreetMap attribution and comply with the ODbL.

No geographic dataset is included in this initial commit.
