# Curated 2.5D building sprites

The city base map and custom buildings are deliberately separate.

- The city PMTiles archive owns the fixed street network and mapped generic building footprints.
- A curated building is a transparent PNG rendered as a map symbol. It can represent a registered shop, a mall, a public building, or a landmark.
- PNGs belong under `public/assets/buildings/`. Keep a consistent isometric camera, light direction, scale convention, and transparent background.
- `public/data/building-sprites.json` registers each PNG using a stable sprite ID and a same-origin URL under `/assets/buildings/`.
- `public/data/custom-buildings.geojson` stores the placement points. The point is the ground anchor (normally the middle of the building's front/base), not the visual center of the PNG.

Example manifest entry:

```json
{
  "version": 1,
  "assets": [
    { "id": "shop-example", "url": "/assets/buildings/shop-example.png" }
  ]
}
```

Example placement:

```json
{
  "type": "Feature",
  "geometry": { "type": "Point", "coordinates": [54.9636, 36.4225] },
  "properties": { "sprite": "shop-example", "scale": 1.0 }
}
```

The `sprite` value must match a manifest ID. `scale` is an optional visual multiplier. The symbol layer is drawn above the fixed street and generic building layers so a curated PNG can replace the generic visual at its location.

The current manifest and placement collection are intentionally empty. No sample business or building is fabricated. The next admin workflow can write approved placements without rebuilding the base city map.
