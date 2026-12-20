const statusEl = document.querySelector("#service-status");
const notice = document.querySelector("#notice");
const noticeTitle = notice.querySelector("strong");
const noticeText = notice.querySelector("p");
let map;
let mapEngine = "leaflet";
let userMarker;
let is2_5DView = true;
const viewModeButton = document.querySelector("#view-mode-button");

function showNotice(title, message) {
  noticeTitle.textContent = title;
  noticeText.textContent = message;
}

async function checkService() {
  try {
    const response = await fetch("/api/health", { headers: { accept: "application/json" } });
    if (!response.ok) throw new Error("Health check failed");
    const data = await response.json();
    statusEl.textContent = data.ok ? "سرویس فعال" : "سرویس نامشخص";
  } catch {
    statusEl.textContent = "عدم دسترسی به سرویس";
  }
}

function initLeaflet() {
  if (!window.L) {
    showNotice("نقشه بارگذاری نشد", "کتابخانه نقشه از شبکه دریافت نشد. اتصال اینترنت را بررسی و صفحه را دوباره بارگذاری کن.");
    return;
  }
  mapEngine = "leaflet";
  map = L.map("map", { zoomControl: true, scrollWheelZoom: true, maxZoom: 22 }).setView([36.4195, 54.965], 14);
  setTimeout(() => map.invalidateSize(), 150);
}

function addPilotStreetLayers(mapInstance) {
  const source = "pilot";
  const sourceLayer = "pilot";
  const line = ["all", ["==", ["geometry-type"], "LineString"], ["has", "highway"]];
  const point = ["==", ["geometry-type"], "Point"];
  const asphaltWidthM = ["coalesce",
    ["to-number", ["get", "width:carriageway"]],
    ["to-number", ["get", "width"]],
    ["*", ["to-number", ["get", "lanes"]], 3.2],
    ["case",
      [">", ["+", ["to-number", ["get", "lanes:forward"], 0], ["to-number", ["get", "lanes:backward"], 0]], 0],
      ["*", ["+", ["to-number", ["get", "lanes:forward"], 0], ["to-number", ["get", "lanes:backward"], 0]], 3.2],
      null
    ],
    ["match", ["get", "highway"],
      "motorway", 14, "trunk", 12, "primary", 10, "secondary", 8,
      "tertiary", 7, "unclassified", 6, "residential", 5.5,
      "living_street", 5, "service", 4, "track", 3.2,
      "path", 1.8, "footway", 1.8, "pedestrian", 3, 5
    ]
  ];
  // Ground metres -> CSS pixels at Shahrud latitude (~36.42 N), MapLibre 512px tiles; calibrated to the Web Mercator ground resolution.
  const metresToPixels = ["interpolate", ["linear"], ["zoom"],
    12, 0.06505, 14, 0.2602, 16, 1.0408, 18, 4.163, 19, 8.326, 20, 16.652, 22, 66.608
  ];
  const roadPx = ["*", asphaltWidthM, metresToPixels];
  const bothSidewalks = ["any",
    ["in", ["get", "sidewalk"], ["literal", ["both", "yes"]]],
    ["in", ["get", "sidewalk:both"], ["literal", ["yes", "raised", "flush", "lane", "both"]]]
  ];
  const sidewalkOnSide = (side) => ["in",
    ["coalesce", ["get", "sidewalk:" + side],
      ["case", ["==", ["get", "sidewalk"], side], side, null]],
    ["literal", ["yes", "separate", "raised", "flush", "lane", side]]
  ];
  const mappedSidewalkPx = (side) => ["*", ["min", 8, ["max", 0.8, ["coalesce",
    ["to-number", ["get", "sidewalk:" + side + ":width"]],
    ["to-number", ["get", "sidewalk:width:" + side]],
    ["to-number", ["get", "width:sidewalk:" + side]],
    ["to-number", ["get", "sidewalk:width"]],
    ["to-number", ["get", "width:sidewalk"]],
    2.8
  ]]], metresToPixels];

  mapInstance.addLayer({
    id: "pilot-road-casing", type: "line", source, "source-layer": sourceLayer, minzoom: 10,
    filter: line,
    paint: { "line-color": "#3e4543", "line-width": ["+", roadPx, ["*", 0.45, metresToPixels]] }
  });
  mapInstance.addLayer({
    id: "pilot-road-asphalt", type: "line", source, "source-layer": sourceLayer, minzoom: 10,
    filter: line,
    paint: {
      "line-color": ["match", ["get", "surface"],

        "asphalt", "#505654", "paved", "#555b58", "concrete", "#777d79",
        "concrete:plates", "#858b86", "paving_stones", "#858981",
        "sett", "#777b75", "compacted", "#a39b88", "gravel", "#b0a58e",
        "ground", "#b5a88e", "dirt", "#b9a17f", "sand", "#c7b58f",
        ["match", ["get", "highway"], "motorway", "#454b49", "trunk", "#4a504e",
          "primary", "#505654", "secondary", "#555b58", "tertiary", "#5d6360",
          "residential", "#626865", "service", "#696f6b", "footway", "#c5c6c1", "#606663"]],
      "line-width": roadPx
    }
  });
  // Visible game-style streetscape details: schematic roadside trees and utility poles.
  // These are decorative symbols placed along major roads, not surveyed assets.
  const treeStreet = ["all", line,
    ["in", ["get", "highway"], ["literal", ["trunk", "primary", "secondary", "tertiary"]]]
  ];
  mapInstance.addLayer({
    id: "city-schematic-roadside-trees", type: "symbol", source, "source-layer": "roads",
    minzoom: 14, filter: treeStreet,
    layout: {
      "symbol-placement": "line",
      "symbol-spacing": 175,
      "text-field": "♣",
      "text-size": ["interpolate", ["linear"], ["zoom"], 14, 10, 17, 15, 19, 18],
      "text-offset": [0, 1.7],
      "text-allow-overlap": false,
      "text-ignore-placement": false
    },
    paint: {
      "text-color": "#5c8b50",
      "text-halo-color": "#dfe6d6",
      "text-halo-width": 1.3,
      "text-opacity": 0.98
    }
  });
  mapInstance.addLayer({
    id: "city-schematic-power-poles", type: "symbol", source, "source-layer": "roads",
    minzoom: 14, filter: ["all", line,
      ["in", ["get", "highway"], ["literal", ["trunk", "primary", "secondary"]]]
    ],
    layout: {
      "symbol-placement": "line",
      "symbol-spacing": 210,
      "text-field": "╋",
      "text-size": ["interpolate", ["linear"], ["zoom"], 14, 8, 17, 12, 19, 14],
      "text-offset": [0, -1.8],
      "text-allow-overlap": false,
      "text-ignore-placement": false
    },
    paint: {
      "text-color": "#626966",
      "text-halo-color": "#f0eee5",
      "text-halo-width": 1.2,
      "text-opacity": 0.98
    }
  });

  // Synthetic lane markings are a deliberate cartographic aid, not surveyed OSM data.
  // Apply to motor-vehicle roads only; narrow access and pedestrian ways stay unmarked.
  // Only larger streets receive lane paint. Residential alleys and access lanes stay clean.
  const markedRoad = ["all", line,
    ["in", ["get", "highway"], ["literal", ["motorway", "trunk", "primary", "secondary"]]],
    ["!", ["in", ["get", "oneway"], ["literal", ["yes", "1", "true", "-1"]]]]
  ];
  const laneMarkWidth = ["interpolate", ["linear"], ["zoom"], 13, 0.45, 16, 0.85, 19, 1.35];
  mapInstance.addLayer({
    id: "pilot-synthetic-centerline", type: "line", source, "source-layer": "pilot",
    minzoom: 14, filter: markedRoad,
    paint: {
      "line-color": "#f4f1e7",
      "line-width": laneMarkWidth,
      "line-dasharray": [3.2, 3.2],
      "line-opacity": 0.88
    }
  });
  // On roads explicitly tagged with 3+ lanes, add two schematic separators.
  const multiLaneRoad = ["all", markedRoad, [">=", ["to-number", ["get", "lanes"], 0], 3]];
  for (const [side, offsetSign] of [["left", -1], ["right", 1]]) {
    mapInstance.addLayer({
      id: "pilot-synthetic-lane-divider-" + side, type: "line", source, "source-layer": "pilot",
      minzoom: 15, filter: multiLaneRoad,
      paint: {
        "line-color": "#e9e6dc",
        "line-width": laneMarkWidth,
        "line-offset": ["*", offsetSign, ["/", roadPx, 6]],
        "line-dasharray": [3.2, 3.2],
        "line-opacity": 0.78
      }
    });
  }
    // Render mapped roundabout polygons as paved asphalt areas. The OSM polygon
  // represents the mapped paved footprint, not a surveyed landscaped central island.
  mapInstance.addLayer({
    id: "pilot-roundabout-pavement", type: "fill", source, "source-layer": sourceLayer, minzoom: 13,
    filter: ["all", ["==", ["geometry-type"], "Polygon"], ["==", ["get", "junction"], "roundabout"]],
    paint: { "fill-color": "#626763", "fill-opacity": 0.96 }
  });
  mapInstance.addLayer({
    id: "pilot-roundabout-boundaries", type: "line", source, "source-layer": sourceLayer, minzoom: 13,
    filter: ["all", ["==", ["geometry-type"], "Polygon"], ["==", ["get", "junction"], "roundabout"]],
    paint: {
      "line-color": "#918a7e",
      "line-width": ["interpolate", ["linear"], ["zoom"], 13, 0.7, 18, 1.8],
      "line-opacity": 0.82
    }
  });
  // Repaint explicitly mapped bridge decks above crossing roads so grade separation reads clearly.
  mapInstance.addLayer({
    id: "pilot-bridge-deck-asphalt", type: "line", source, "source-layer": sourceLayer, minzoom: 14,
    filter: ["all", line, ["has", "bridge"], ["!=", ["get", "bridge"], "no"]],
    paint: { "line-color": "#555a58", "line-width": roadPx, "line-opacity": 1 }
  });
  mapInstance.addLayer({
    id: "pilot-bridge-deck-centerline", type: "line", source, "source-layer": sourceLayer, minzoom: 15,
    filter: ["all", markedRoad, ["has", "bridge"], ["!=", ["get", "bridge"], "no"]],
    paint: { "line-color": "#f4f1e7", "line-width": laneMarkWidth, "line-dasharray": [3.2, 3.2], "line-opacity": 0.88 }
  });
  // Explicitly mapped bridges receive a subtle deck-edge treatment.
  mapInstance.addLayer({
    id: "pilot-bridge-deck-edges", type: "line", source, "source-layer": sourceLayer, minzoom: 14,
    filter: ["all", line, ["has", "bridge"], ["!=", ["get", "bridge"], "no"]],
    paint: {
      "line-color": "#858c87",
      "line-width": ["+", roadPx, ["*", 2.8, metresToPixels]],
      "line-gap-width": roadPx,
      "line-opacity": 0.96
    }
  });
  mapInstance.addLayer({
    id: "pilot-tunnel-edge-casing", type: "line", source, "source-layer": sourceLayer, minzoom: 14,
    filter: ["all", line, ["has", "tunnel"], ["!=", ["get", "tunnel"], "no"]],
    paint: { "line-color": "#393e3d", "line-width": ["+", roadPx, ["*", 1.5, metresToPixels]], "line-gap-width": roadPx, "line-opacity": 0.95 }
  });
  mapInstance.addLayer({
    id: "pilot-tunnel-centerline", type: "line", source, "source-layer": sourceLayer, minzoom: 15,
    filter: ["all", line, ["has", "tunnel"], ["!=", ["get", "tunnel"], "no"]],
    paint: {
      "line-color": "#e4dfd4",
      "line-width": ["interpolate", ["linear"], ["zoom"], 15, 0.55, 19, 1.1],
      "line-dasharray": [2, 2], "line-opacity": 0.82
    }
  });
  // Schematic sidewalks for roads without sidewalk tags. Widths are cartographic estimates,
  // not aerially surveyed measurements; explicit OSM sidewalk tags above remain authoritative.
  // Estimate only the side with missing sidewalk evidence. Preserve explicit
  // side-specific "no" values and global declarations such as sidewalk=no/both.
  const estimatedSidewalkRoad = (side) => ["all", line,
    ["in", ["get", "highway"], ["literal", ["trunk", "primary", "secondary", "tertiary", "unclassified", "residential", "living_street"]]],
    ["!", ["has", "sidewalk:" + side]],
    ["!", ["has", "sidewalk:both"]],
    ["!", ["in", ["get", "sidewalk"], ["literal", ["both", "yes", "no", "separate"]]]],
    ["!=", ["get", "sidewalk"], side]
  ];
  const estimatedSidewalkM = ["match", ["get", "highway"],
    "trunk", 4, "primary", 3.5, "secondary", 3, "tertiary", 2.5,
    "unclassified", 1.6, "residential", 1.5, "living_street", 1.2, 1.5
  ];
  const estimatedSidewalkPx = ["max", 1.35, ["*", estimatedSidewalkM, metresToPixels]];
  for (const [side, sign] of [["left", -1], ["right", 1]]) {
    mapInstance.addLayer({
      id: "pilot-estimated-sidewalk-" + side, type: "line", source, "source-layer": sourceLayer, minzoom: 15,
      filter: estimatedSidewalkRoad(side),
      paint: { "line-cap": "round", "line-join": "round",
        "line-color": "#c5c8c3", "line-width": estimatedSidewalkPx,
        "line-offset": ["*", sign, ["+", ["/", roadPx, 2], ["/", estimatedSidewalkPx, 2]]],
        "line-opacity": 0.9
      }
    });
    mapInstance.addLayer({
      id: "pilot-estimated-curb-" + side, type: "line", source, "source-layer": sourceLayer, minzoom: 15,
      filter: estimatedSidewalkRoad(side),
      paint: { "line-cap": "round", "line-join": "round",
        "line-color": "#747b77", "line-width": ["max", 0.7, ["*", 0.35, metresToPixels]],
        "line-offset": ["*", sign, ["+", ["/", roadPx, 2], estimatedSidewalkPx, ["*", 0.175, metresToPixels]]],
        "line-opacity": 0.9
      }
    });
  }
  const bothSidewalkWidthPx = ["*", 2, ["min", 8, ["max", 0.8, ["coalesce",
    ["to-number", ["get", "sidewalk:both:width"]],
    ["to-number", ["get", "sidewalk:width"]],
    ["to-number", ["get", "width:sidewalk"]],
    2.8
  ]]], metresToPixels];
  const curbWidthPx = ["*", 0.35, metresToPixels];
  mapInstance.addLayer({
    id: "pilot-sidewalks", type: "line", source, "source-layer": sourceLayer, minzoom: 14,
    filter: ["all", line, bothSidewalks],
    paint: { "line-cap": "round", "line-join": "round", "line-color": "#c5c8c3", "line-width": ["+", roadPx, bothSidewalkWidthPx], "line-gap-width": roadPx, "line-opacity": 0.98 }
  });
  mapInstance.addLayer({
    id: "pilot-curb-edges", type: "line", source, "source-layer": sourceLayer, minzoom: 14,
    filter: ["all", line, bothSidewalks],
    paint: { "line-cap": "round", "line-join": "round", "line-color": "#747b77", "line-width": ["+", roadPx, bothSidewalkWidthPx, curbWidthPx], "line-gap-width": ["+", roadPx, bothSidewalkWidthPx], "line-opacity": 0.9 }
  });

  for (const [side, sign] of [["left", -1], ["right", 1]]) {
    mapInstance.addLayer({
      id: "pilot-sidewalk-" + side, type: "line", source, "source-layer": sourceLayer, minzoom: 15,
      filter: ["all", line, sidewalkOnSide(side)],
      paint: { "line-cap": "round", "line-join": "round",
        "line-color": "#c5c8c3", "line-width": mappedSidewalkPx(side),
        "line-offset": ["*", sign, ["+", ["/", roadPx, 2], ["/", mappedSidewalkPx(side), 2]]],
        "line-opacity": 0.98
      }
    });
    mapInstance.addLayer({
      id: "pilot-curb-" + side, type: "line", source, "source-layer": sourceLayer, minzoom: 15,
      filter: ["all", line, sidewalkOnSide(side)],
      paint: { "line-cap": "round", "line-join": "round",
        "line-color": "#747b77", "line-width": ["*", 0.35, metresToPixels],
        "line-offset": ["*", sign, ["+", ["/", roadPx, 2], mappedSidewalkPx(side), ["*", 0.175, metresToPixels]]],
        "line-opacity": 0.95
      }
    });
  }
  mapInstance.addLayer({
    id: "pilot-pedestrian-crossings", type: "line", source, "source-layer": sourceLayer, minzoom: 16,
    filter: ["all", line, ["==", ["get", "footway"], "crossing"]],
    paint: {
      "line-color": "#f8f5e9",
      "line-width": ["interpolate", ["linear"], ["zoom"], 16, 1.4, 19, 3.2],
      "line-dasharray": [1.2, 1.2], "line-opacity": 0.98
    }
  });
  mapInstance.addLayer({
    id: "pilot-tree-canopies", type: "circle", source, "source-layer": sourceLayer, minzoom: 15,
    filter: ["all", point, ["==", ["get", "natural"], "tree"]],
    paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 15, 2.8, 18, 6.5],
      "circle-color": "#557b50", "circle-stroke-color": "#365c3b",
      "circle-stroke-width": 1.1, "circle-opacity": 0.96,
      "circle-translate": [1.2, 1.8], "circle-translate-anchor": "viewport"
    }
  });
}

function addCityLayers(mapInstance) {
  const source = "city";
  const layer = (id, sourceLayer, type, filter, paint, minzoom = 9) => {
    mapInstance.addLayer({ id, type, source, "source-layer": sourceLayer, filter, minzoom, paint });
  };
  const line = ["==", ["geometry-type"], "LineString"];
  const point = ["==", ["geometry-type"], "Point"];

  // The published citywide PMTiles archive contains merged asphalt footprints
  // derived from estimated OSM carriageway widths. These polygons are not aerially surveyed.
  // Real mapped building footprints, shown as simple 2.5D city blocks.
  const buildingPolygon = ["all", ["==", ["geometry-type"], "Polygon"]];
  const buildingHeight = ["case",
    [">", ["to-number", ["get", "height"], 0], 0],
    ["min", 90, ["to-number", ["get", "height"]]],
    [">", ["to-number", ["get", "building:levels"], 0], 0],
    ["min", 60, ["*", ["to-number", ["get", "building:levels"]], 3.2]],
    5.2
  ];
  const buildingBase = ["max", 0, ["to-number", ["get", "min_height"], 0]];
  mapInstance.addLayer({
    id: "city-building-blocks",
    type: "fill-extrusion",
    source,
    "source-layer": "buildings",
    minzoom: 14,
    filter: buildingPolygon,
    layout: { visibility: "none" },
    paint: {
      "fill-extrusion-color": ["match", ["get", "building"],
        "commercial", "#c9b99d", "retail", "#d4c2a3",
        "industrial", "#aaa99f", "apartments", "#c8c0b1",
        "house", "#d8cbb7", "#d0c4b1"],
      "fill-extrusion-height": buildingHeight,
      "fill-extrusion-base": buildingBase,
      "fill-extrusion-opacity": 0.98,
      "fill-extrusion-vertical-gradient": true
    }
  });

  // Curated 2.5D PNG buildings are separate from the fixed street/land layer.
  // Each GeoJSON point stores the ground anchor and the sprite ID for one custom building.
  mapInstance.addSource("custom-building-sprites", {
    type: "geojson",
    data: { type: "FeatureCollection", features: [] }
  });
  mapInstance.addLayer({
    id: "city-road-surfaces",
    type: "fill",
    source,
    "source-layer": "road_surfaces",
    minzoom: 9,
    filter: ["==", ["geometry-type"], "Polygon"],
    paint: { "fill-color": "#626966", "fill-opacity": 1 }
  });
  mapInstance.addLayer({
    id: "city-road-surface-edges",
    type: "line",
    source,
    "source-layer": "road_surfaces",
    minzoom: 13,
    filter: ["==", ["geometry-type"], "Polygon"],
    paint: {
      "line-color": "#424947",
      "line-width": ["interpolate", ["linear"], ["zoom"], 13, 0.45, 18, 1.2],
      "line-opacity": 0.9
    }
  });

  // Keep public POI, water and generic green overlays off the base map. Curated
  // building sprites are added as a separate editable overlay above the streets.
  // Widths use mapped OSM width first, then lane count, then a cartographic class estimate.
  const asphaltWidthM = ["coalesce",
    ["to-number", ["get", "width:carriageway"]],
    ["to-number", ["get", "width"]],
    ["+", ["*", ["to-number", ["get", "lanes"]], 3.3], 1.4],
    ["case",
      [">", ["+", ["to-number", ["get", "lanes:forward"], 0], ["to-number", ["get", "lanes:backward"], 0]], 0],
      ["+", ["*", ["+", ["to-number", ["get", "lanes:forward"], 0], ["to-number", ["get", "lanes:backward"], 0]], 3.3], 1.4],
      null
    ],
    ["match", ["get", "highway"],
      "motorway", 18, "trunk", 15, "primary", 12, "secondary", 10,
      "tertiary", 8.5, "unclassified", 7.5, "residential", 6.5,
      "living_street", 5.5, "service", 4.5, "track", 3.5,
      "path", 1.8, "footway", 1.8, "pedestrian", 3, 5
    ]
  ];
  // Ground metres -> CSS pixels at Shahrud latitude (~36.42 N), MapLibre 512px tiles; calibrated to the Web Mercator ground resolution.
  const metresToPixels = ["interpolate", ["linear"], ["zoom"],
    12, 0.06505, 14, 0.2602, 16, 1.0408, 18, 4.163, 19, 8.326
  ];
  // Slightly widen the rendered carriageway so the citywide view reads as actual streets, not hairline OSM centerlines. Widths remain visual estimates where source widths are absent.
  const roadPx = ["*", asphaltWidthM, metresToPixels];
  const hasBothSidewalks = ["any",
    ["in", ["get", "sidewalk"], ["literal", ["both", "yes"]]],
    ["in", ["get", "sidewalk:both"], ["literal", ["yes", "raised", "flush", "lane", "both"]]]
  ];
  const sidewalkOnSide = (side) => ["in",
    ["coalesce", ["get", "sidewalk:" + side],
      ["case", ["==", ["get", "sidewalk"], side], side, null]],
    ["literal", ["yes", "separate", "raised", "flush", "lane", side]]
  ];
  const mappedSidewalkPx = (side) => ["*", ["min", 8, ["max", 0.8, ["coalesce",
    ["to-number", ["get", "sidewalk:" + side + ":width"]],
    ["to-number", ["get", "sidewalk:width:" + side]],
    ["to-number", ["get", "width:sidewalk:" + side]],
    ["to-number", ["get", "sidewalk:width"]],
    ["to-number", ["get", "width:sidewalk"]],
    2.8
  ]]], metresToPixels];

  // OSM left/right tags are directional, so draw a single offset sidewalk rather than both sides.
  // Centerlines remain available for lane markings, bridge/tunnel styling and sidewalk offsets.
  // The merged road_surfaces polygons above define the visible asphalt footprint.
  layer("city-roads-casing", "roads", "line", line,
    { "line-color": "#424947", "line-width": ["+", roadPx, ["*", 2.4, metresToPixels]], "line-opacity": 1 }, 10);
  layer("city-roads", "roads", "line", line,
    { "line-color": "#555b58", "line-width": roadPx, "line-opacity": 1 }, 10);

  // Citywide streetscape symbols belong to the active "city" source, not the pilot source.
  // These are intentionally schematic roadside details to make the first preview legible.
  const cityTreeRoads = ["all", line,
    ["in", ["get", "highway"], ["literal", ["trunk", "primary", "secondary", "tertiary"]]]
  ];
  mapInstance.addLayer({
    id: "city-schematic-roadside-trees", type: "symbol", source, "source-layer": "roads",
    minzoom: 13, filter: cityTreeRoads,
    layout: {
      "symbol-placement": "line",
      "symbol-spacing": 135,
      "text-field": "♣",
      "text-size": ["interpolate", ["linear"], ["zoom"], 13, 11, 16, 16, 19, 20],
      "text-offset": [0, 1.8],
      "text-allow-overlap": true,
      "text-ignore-placement": true
    },
    paint: {
      "text-color": "#477b42",
      "text-halo-color": "#e5eadc",
      "text-halo-width": 1.5,
      "text-opacity": 1
    }
  });
  mapInstance.addLayer({
    id: "city-schematic-power-poles", type: "symbol", source, "source-layer": "roads",
    minzoom: 13,
    filter: ["all", line,
      ["in", ["get", "highway"], ["literal", ["trunk", "primary", "secondary"]]]
    ],
    layout: {
      "symbol-placement": "line",
      "symbol-spacing": 190,
      "text-field": "╋",
      "text-size": ["interpolate", ["linear"], ["zoom"], 13, 9, 16, 12, 19, 15],
      "text-offset": [0, -1.9],
      "text-allow-overlap": true,
      "text-ignore-placement": true
    },
    paint: {
      "text-color": "#606763",
      "text-halo-color": "#f0eee5",
      "text-halo-width": 1.4,
      "text-opacity": 1
    }
  });

  // Precomputed planted median polygons inferred from opposing one-way main-road pairs.
  // They are lightweight vector features; no runtime geometry calculations are needed.
  mapInstance.addLayer({
    id: "city-boulevard-median-shadow", type: "fill", source, "source-layer": "boulevard_medians",
    minzoom: 11,
    paint: {"fill-color": "#40563c", "fill-translate": [0, 2], "fill-opacity": 0.96}
  });
  mapInstance.addLayer({
    id: "city-boulevard-median-green", type: "fill", source, "source-layer": "boulevard_medians",
    minzoom: 11,
    paint: {"fill-color": "#82a866", "fill-opacity": 1}
  });
  mapInstance.addLayer({
    id: "city-boulevard-median-curb", type: "line", source, "source-layer": "boulevard_medians",
    minzoom: 12,
    paint: {
      "line-color": "#c5d99b",
      "line-width": ["interpolate", ["linear"], ["zoom"], 12, 0.8, 15, 1.5, 19, 2.5],
      "line-opacity": 0.98
    }
  });
  // Small warm lamp symbols repeat along main streets to give the map a friendly game-world feel.
  mapInstance.addLayer({
    id: "city-schematic-street-lamps", type: "symbol", source, "source-layer": "roads",
    minzoom: 15, filter: ["all", line,
      ["in", ["get", "highway"], ["literal", ["trunk", "primary", "secondary"]]]
    ],
    layout: {
      "symbol-placement": "line",
      "symbol-spacing": 115,
      "text-field": "✦",
      "text-size": ["interpolate", ["linear"], ["zoom"], 15, 7, 19, 11],
      "text-allow-overlap": false,
      "text-ignore-placement": false
    },
    paint: {
      "text-color": "#f6d783",
      "text-halo-color": "#5c6254",
      "text-halo-width": 1.2,
      "text-opacity": 0.9
    }
  });
  // Synthetic lane markings are a deliberate cartographic aid, not surveyed OSM data.
  // Apply to motor-vehicle roads only; narrow access and pedestrian ways stay unmarked.
  const markedRoad = ["all", line,
    ["in", ["get", "highway"], ["literal", ["motorway", "trunk", "primary", "secondary"]]],
    ["!", ["in", ["get", "oneway"], ["literal", ["yes", "1", "true", "-1"]]]]
  ];
  const laneMarkWidth = ["interpolate", ["linear"], ["zoom"], 13, 0.8, 16, 1.25, 19, 1.7];
  mapInstance.addLayer({
    id: "city-synthetic-centerline", type: "line", source, "source-layer": "roads",
    minzoom: 13, filter: markedRoad,
    paint: {
      "line-color": "#f4f1e7",
      "line-width": laneMarkWidth,
      "line-dasharray": [3.2, 3.2],
      "line-opacity": 0.88
    }
  });
  // On roads explicitly tagged with 3+ lanes, add two schematic separators.
  const multiLaneRoad = ["all", markedRoad, [">=", ["to-number", ["get", "lanes"], 0], 3]];
  for (const [side, offsetSign] of [["left", -1], ["right", 1]]) {
    mapInstance.addLayer({
      id: "city-synthetic-lane-divider-" + side, type: "line", source, "source-layer": "roads",
      minzoom: 14, filter: multiLaneRoad,
      paint: {
        "line-color": "#e9e6dc",
        "line-width": laneMarkWidth,
        "line-offset": ["*", offsetSign, ["/", roadPx, 6]],
        "line-dasharray": [3.2, 3.2],
        "line-opacity": 0.78
      }
    });
  }
  // One-way multi-lane streets do not get a centerline. Add one or more
  // dashed lane separators only when the source explicitly records 2+ lanes.
  const mappedOneWayMultiLane = ["all", line,
    ["in", ["get", "oneway"], ["literal", ["yes", "1", "true", "-1"]]],
    [">=", ["to-number", ["get", "lanes"], 0], 2],
    ["in", ["get", "highway"], ["literal", ["motorway", "trunk", "primary", "secondary"]]]
  ];
  mapInstance.addLayer({
    id: "city-oneway-lane-separators", type: "line", source, "source-layer": "roads",
    minzoom: 14, filter: mappedOneWayMultiLane,
    paint: {
      "line-color": "#e9e6dc",
      "line-width": laneMarkWidth,
      "line-offset": 0,
      "line-dasharray": [3.2, 3.2],
      "line-opacity": 0.82
    }
  });
  // Roundabout/circular geometry is styled only where the source explicitly maps it.
  // Polygon footprints are paved areas; no unrecorded central island is fabricated.
  const mappedRoundabout = ["in", ["get", "junction"], ["literal", ["roundabout", "circular"]]];
  const roundaboutPolygon = ["all", ["==", ["geometry-type"], "Polygon"], mappedRoundabout];
  mapInstance.addLayer({
    id: "city-roundabout-pavement", type: "fill", source, "source-layer": "roads", minzoom: 13,
    filter: roundaboutPolygon,
    paint: { "fill-color": "#626763", "fill-opacity": 0.96 }
  });
  mapInstance.addLayer({
    id: "city-roundabout-relief", type: "fill-extrusion", source, "source-layer": "roads", minzoom: 14,
    filter: roundaboutPolygon,
    paint: {
      "fill-extrusion-color": "#505653",
      "fill-extrusion-height": 0.45,
      "fill-extrusion-base": 0,
      "fill-extrusion-opacity": 0.96
    }
  });
  mapInstance.addLayer({
    id: "city-roundabout-boundaries", type: "line", source, "source-layer": "roads", minzoom: 13,
    filter: roundaboutPolygon,
    paint: {
      "line-color": "#b7b8ad",
      "line-width": ["interpolate", ["linear"], ["zoom"], 13, 0.9, 18, 2.2],
      "line-opacity": 0.96
    }
  });
  // Roundabout ring: a raised pale curb plus a restrained green inset accent.
  // Both follow the mapped circular road geometry; no central island shape is fabricated.
  mapInstance.addLayer({
    id: "city-roundabout-way-edge", type: "line", source, "source-layer": "roads", minzoom: 14,
    filter: ["all", line, mappedRoundabout],
    paint: {
      "line-color": "#b7b8ad",
      "line-width": ["+", roadPx, ["*", 1.8, metresToPixels]],
      "line-gap-width": roadPx,
      "line-opacity": 0.96
    }
  });
  mapInstance.addLayer({
    id: "city-roundabout-green-accent", type: "line", source, "source-layer": "roads", minzoom: 15,
    filter: ["all", line, mappedRoundabout],
    paint: {
      "line-color": "#8fae70",
      "line-width": ["interpolate", ["linear"], ["zoom"], 15, 1.0, 19, 3.2],
      "line-offset": 2.8,
      "line-opacity": 0.82,
      "line-blur": 0.25
    }
  });
  // Grade-separated roads around Velayat and other mapped bridges get a small directional shadow.
  mapInstance.addLayer({
    id: "city-bridge-deck-shadow", type: "line", source, "source-layer": "roads", minzoom: 13,
    filter: ["all", line, ["has", "bridge"], ["!=", ["get", "bridge"], "no"]],
    paint: {
      "line-color": "#252b29",
      "line-width": ["+", roadPx, ["*", 2.4, metresToPixels]],
      "line-translate": [0, 3],
      "line-translate-anchor": "viewport",
      "line-opacity": 0.42,
      "line-blur": 1.2
    }
  });
  // Repaint explicitly mapped bridge decks above crossing roads so grade separation reads clearly.
  mapInstance.addLayer({
    id: "city-bridge-deck-asphalt", type: "line", source, "source-layer": "roads", minzoom: 14,
    filter: ["all", line, ["has", "bridge"], ["!=", ["get", "bridge"], "no"]],
    paint: { "line-color": "#555a58", "line-width": roadPx, "line-opacity": 1 }
  });
  mapInstance.addLayer({
    id: "city-bridge-deck-centerline", type: "line", source, "source-layer": "roads", minzoom: 14,
    filter: ["all", markedRoad, ["has", "bridge"], ["!=", ["get", "bridge"], "no"]],
    paint: { "line-color": "#f4f1e7", "line-width": laneMarkWidth, "line-dasharray": [3.2, 3.2], "line-opacity": 0.88 }
  });
  mapInstance.addLayer({
    id: "city-bridge-deck-edges", type: "line", source, "source-layer": "roads", minzoom: 14,
    filter: ["all", line, ["has", "bridge"], ["!=", ["get", "bridge"], "no"]],
    paint: {
      "line-color": "#858c87",
      "line-width": ["+", roadPx, ["*", 2.8, metresToPixels]],
      "line-gap-width": roadPx,
      "line-opacity": 0.96
    }
  });
  // Explicit negative OSM layer values identify roads passing below grade even
  // when a mapper did not add tunnel=yes. Keep this separate from tunnel styling.
  const mappedUnderpass = ["all", line,
    ["<", ["to-number", ["get", "layer"], 0], 0],
    ["!", ["has", "tunnel"]],
    ["!", ["has", "bridge"]]
  ];
  mapInstance.addLayer({
    id: "city-underpass-shadow", type: "line", source, "source-layer": "roads", minzoom: 14,
    filter: mappedUnderpass,
    paint: {
      "line-color": "#252b29",
      "line-width": ["+", roadPx, ["*", 2.2, metresToPixels]],
      "line-translate": [0, 2.5],
      "line-translate-anchor": "viewport",
      "line-opacity": 0.38,
      "line-blur": 1.1
    }
  });
  mapInstance.addLayer({
    id: "city-underpass-edge-casing", type: "line", source, "source-layer": "roads", minzoom: 14,
    filter: mappedUnderpass,
    paint: {
      "line-color": "#393e3d",
      "line-width": ["+", roadPx, ["*", 1.8, metresToPixels]],
      "line-gap-width": roadPx,
      "line-opacity": 0.96
    }
  });
  mapInstance.addLayer({
    id: "city-tunnel-edge-casing", type: "line", source, "source-layer": "roads", minzoom: 14,
    filter: ["all", line, ["has", "tunnel"], ["!=", ["get", "tunnel"], "no"]],
    paint: { "line-color": "#393e3d", "line-width": ["+", roadPx, ["*", 1.5, metresToPixels]], "line-gap-width": roadPx, "line-opacity": 0.95 }
  });
  mapInstance.addLayer({
    id: "city-tunnel-centerline", type: "line", source, "source-layer": "roads", minzoom: 15,
    filter: ["all", line, ["has", "tunnel"], ["!=", ["get", "tunnel"], "no"]],
    paint: {
      "line-color": "#e4dfd4",
      "line-width": ["interpolate", ["linear"], ["zoom"], 15, 0.55, 19, 1.1],
      "line-dasharray": [2, 2], "line-opacity": 0.82
    }
  });
  // Schematic sidewalks for roads without sidewalk tags. Widths are cartographic estimates,
  // not aerially surveyed measurements; explicit OSM sidewalk tags above remain authoritative.
  // Estimate only the side with missing sidewalk evidence. Preserve explicit
  // side-specific "no" values and global declarations such as sidewalk=no/both.
  const estimatedSidewalkRoad = (side) => ["all", line,
    ["in", ["get", "highway"], ["literal", ["trunk", "primary", "secondary", "tertiary"]]],
    ["!", ["has", "sidewalk:" + side]],
    ["!", ["has", "sidewalk:both"]],
    ["!", ["in", ["get", "sidewalk"], ["literal", ["both", "yes", "no", "separate"]]]],
    ["!=", ["get", "sidewalk"], side]
  ];
  const estimatedSidewalkM = ["match", ["get", "highway"],
    "trunk", 4, "primary", 3.5, "secondary", 3, "tertiary", 2.5, 2.5
  ];
  const estimatedSidewalkPx = ["*", estimatedSidewalkM, metresToPixels];
  for (const [side, sign] of [["left", -1], ["right", 1]]) {
    mapInstance.addLayer({
      id: "city-estimated-sidewalk-" + side, type: "line", source, "source-layer": "roads", minzoom: 14,
      filter: estimatedSidewalkRoad(side),
      paint: { "line-cap": "round", "line-join": "round",
        "line-color": "#c5c8c3", "line-width": estimatedSidewalkPx,
        "line-offset": ["*", sign, ["+", ["/", roadPx, 2], ["/", estimatedSidewalkPx, 2]]],
        "line-opacity": 0.9
      }
    });
    mapInstance.addLayer({
      id: "city-estimated-curb-" + side, type: "line", source, "source-layer": "roads", minzoom: 14,
      filter: estimatedSidewalkRoad(side),
      paint: { "line-cap": "round", "line-join": "round",
        "line-color": "#747b77", "line-width": ["*", 0.35, metresToPixels],
        "line-offset": ["*", sign, ["+", ["/", roadPx, 2], estimatedSidewalkPx, ["*", 0.175, metresToPixels]]],
        "line-opacity": 0.9
      }
    });
  }
  const bothSidewalkWidthPx = ["*", 2, ["min", 8, ["max", 0.8, ["coalesce",
    ["to-number", ["get", "sidewalk:both:width"]],
    ["to-number", ["get", "sidewalk:width"]],
    ["to-number", ["get", "width:sidewalk"]],
    2.8
  ]]], metresToPixels];
  const curbWidthPx = ["*", 0.35, metresToPixels];
  mapInstance.addLayer({
    id: "city-sidewalks", type: "line", source, "source-layer": "roads", minzoom: 14,
    filter: ["all", line, hasBothSidewalks],
    paint: { "line-cap": "round", "line-join": "round", "line-color": "#c5c8c3", "line-width": ["+", roadPx, bothSidewalkWidthPx], "line-gap-width": roadPx, "line-opacity": 0.98 }
  });
  mapInstance.addLayer({
    id: "city-curb-edges", type: "line", source, "source-layer": "roads", minzoom: 14,
    filter: ["all", line, hasBothSidewalks],
    paint: { "line-cap": "round", "line-join": "round", "line-color": "#747b77", "line-width": ["+", roadPx, bothSidewalkWidthPx, curbWidthPx], "line-gap-width": ["+", roadPx, bothSidewalkWidthPx], "line-opacity": 0.9 }
  });

  for (const [side, sign] of [["left", -1], ["right", 1]]) {
    mapInstance.addLayer({
      id: "city-sidewalk-" + side, type: "line", source, "source-layer": "roads", minzoom: 15,
      filter: ["all", line, sidewalkOnSide(side)],
      paint: { "line-cap": "round", "line-join": "round",
        "line-color": "#c5c8c3",
        "line-width": mappedSidewalkPx(side),
        "line-offset": ["*", sign, ["+", ["/", roadPx, 2], ["/", mappedSidewalkPx(side), 2]]],
        "line-opacity": 0.98
      }
    });
    mapInstance.addLayer({
      id: "city-curb-" + side, type: "line", source, "source-layer": "roads", minzoom: 15,
      filter: ["all", line, sidewalkOnSide(side)],
      paint: { "line-cap": "round", "line-join": "round",
        "line-color": "#747b77",
        "line-width": ["*", 0.35, metresToPixels],
        "line-offset": ["*", sign, ["+", ["/", roadPx, 2], mappedSidewalkPx(side), ["*", 0.175, metresToPixels]]],
        "line-opacity": 0.95
      }
    });
  }

  const mappedCrossing = ["all", line, ["==", ["get", "footway"], "crossing"]];
  mapInstance.addLayer({
    id: "city-pedestrian-crossings-bed", type: "line", source, "source-layer": "roads", minzoom: 15,
    filter: mappedCrossing,
    paint: {
      "line-color": "#454b48",
      "line-width": ["interpolate", ["linear"], ["zoom"], 15, 3.8, 19, 8],
      "line-opacity": 0.96
    }
  });
  mapInstance.addLayer({
    id: "city-pedestrian-crossings", type: "line", source, "source-layer": "roads", minzoom: 15,
    filter: mappedCrossing,
    paint: {
      "line-color": "#f8f5e9",
      "line-width": ["interpolate", ["linear"], ["zoom"], 15, 1.15, 19, 3.2],
      "line-dasharray": [1.2, 1.2], "line-opacity": 0.99
    }
  });
  // City streetscape: parks/green areas, mapped trees and street lamps.
  // These are drawn only from mapped OSM geometries; no arbitrary tree rows or lamp points are fabricated.
  mapInstance.addLayer({
    id: "city-green-areas", type: "fill", source, "source-layer": "green_open", minzoom: 11,
    filter: ["all", ["==", ["geometry-type"], "Polygon"],
      ["any",
        ["in", ["get", "leisure"], ["literal", ["park", "garden", "playground", "recreation_ground"]]],
        ["in", ["get", "landuse"], ["literal", ["grass", "recreation_ground", "village_green", "forest", "meadow"]]],
        ["==", ["get", "natural"], "wood"]
      ]
    ],
    paint: {
      "fill-color": ["case",
        ["==", ["get", "natural"], "wood"], "#719267",
        ["==", ["get", "leisure"], "playground"], "#a8c987",
        ["==", ["get", "leisure"], "garden"], "#8fb875",
        ["==", ["get", "leisure"], "park"], "#8fba78",
        ["==", ["get", "landuse"], "forest"], "#78986b",
        "#a3c487"
      ],
      "fill-opacity": 0.94
    }
  });
  // A soft outer rim gives mapped park polygons the raised, toy-city look of the selected style.
  mapInstance.addLayer({
    id: "city-park-boundary-shadow", type: "line", source, "source-layer": "green_open", minzoom: 12,
    filter: ["all", ["==", ["geometry-type"], "Polygon"],
      ["any", ["in", ["get", "leisure"], ["literal", ["park", "garden", "playground", "recreation_ground"]]],
        ["in", ["get", "landuse"], ["literal", ["grass", "recreation_ground", "village_green", "forest", "meadow"]]]]],
    paint: { "line-color": "#536e4b", "line-width": ["interpolate", ["linear"], ["zoom"], 12, 1.1, 17, 3.2],
      "line-opacity": 0.48, "line-blur": 0.7 }
  });
  mapInstance.addLayer({
    id: "city-green-area-edges", type: "line", source, "source-layer": "green_open", minzoom: 13,
    filter: ["all", ["==", ["geometry-type"], "Polygon"],
      ["any", ["has", "leisure"], ["has", "landuse"], ["has", "natural"]]],
    paint: { "line-color": "#58774f", "line-width": ["interpolate", ["linear"], ["zoom"], 13, 1.0, 18, 2.3], "line-opacity": 0.92 }
  });
  // Street names improve orientation; labels appear only for named roads at useful zoom levels.
  mapInstance.addLayer({
    id: "city-street-name-labels", type: "symbol", source, "source-layer": "roads", minzoom: 15,
    filter: ["all", line, ["has", "name"],
      ["in", ["get", "highway"], [ "literal", [
        "motorway", "trunk", "primary", "secondary", "tertiary",
        "residential", "unclassified", "living_street"
      ]]]
    ],
    layout: {
      "symbol-placement": "line",
      "symbol-spacing": 320,
      "text-field": ["coalesce", ["get", "name:fa"], ["get", "name"], ["get", "name:en"]],
      "text-font": ["Open Sans Regular", "Arial Unicode MS Regular"],
      "text-size": ["interpolate", ["linear"], ["zoom"], 15, 9, 18, 12],
      "text-max-angle": 28,
      "text-padding": 5,
      "text-keep-upright": true,
      "text-allow-overlap": false,
      "text-ignore-placement": false
    },
    paint: {
      "text-color": "#4b514c",
      "text-halo-color": "#e9eee2",
      "text-halo-width": 1.7,
      "text-opacity": 0.94
    }
  });
  // Show names only when the green-space feature is actually named in the source.
  mapInstance.addLayer({
    id: "city-park-labels", type: "symbol", source, "source-layer": "green_open", minzoom: 14,
    filter: ["all", ["==", ["geometry-type"], "Polygon"], ["has", "name"],
      ["any",
        ["in", ["get", "leisure"], ["literal", ["park", "garden", "playground", "recreation_ground"]]],
        ["in", ["get", "landuse"], ["literal", ["grass", "recreation_ground", "village_green", "forest", "meadow"]]],
        ["==", ["get", "natural"], "wood"]
      ]
    ],
    layout: {
      "text-field": ["coalesce", ["get", "name:fa"], ["get", "name"], ["get", "name:en"]],
      "text-size": ["interpolate", ["linear"], ["zoom"], 14, 10, 18, 14],
      "text-font": ["Open Sans Regular", "Arial Unicode MS Regular"],
      "text-max-width": 9,
      "text-allow-overlap": false,
      "text-ignore-placement": false
    },
    paint: {
      "text-color": "#405c3c",
      "text-halo-color": "#e6efd9",
      "text-halo-width": 1.8,
      "text-opacity": 0.96
    }
  });
  // Park paths use existing mapped pedestrian ways; the warm surface reads like a miniature park trail.
  mapInstance.addLayer({
    id: "city-park-walkway-shadow", type: "line", source, "source-layer": "roads", minzoom: 14,
    filter: ["all", line, ["in", ["get", "highway"], ["literal", ["footway", "path", "pedestrian"]]]],
    paint: { "line-color": "#71816a", "line-width": ["interpolate", ["linear"], ["zoom"], 14, 1.4, 18, 4.8],
      "line-opacity": 0.58, "line-blur": 0.4 }
  });
  mapInstance.addLayer({
    id: "city-park-walkways", type: "line", source, "source-layer": "roads", minzoom: 14,
    filter: ["all", line, ["in", ["get", "highway"], ["literal", ["footway", "path", "pedestrian"]]]],
    paint: { "line-color": "#e6d6a8", "line-width": ["interpolate", ["linear"], ["zoom"], 14, 0.8, 18, 2.8],
      "line-opacity": 0.98, "line-dasharray": [1.4, 0.7] }
  });
  // Boulevard medians and traffic islands are drawn only from explicit OSM geometry.
  // They are not inferred from arbitrary gaps between parallel roads.
  mapInstance.addLayer({
    id: "city-boulevard-medians",
    type: "fill",
    source,
    "source-layer": "green_open",
    minzoom: 13,
    filter: ["all", ["==", ["geometry-type"], "Polygon"],
      ["in", ["get", "area:highway"], ["literal", ["traffic_island", "green", "grass", "separator"]]]],
    paint: { "fill-color": "#829a70", "fill-opacity": 0.96 }
  });
  // Give mapped planted medians and traffic islands a small raised curb.
  // This is a lightweight outline treatment; it does not add or reshape geometry.
  mapInstance.addLayer({
    id: "city-boulevard-median-curb-shadow",
    type: "line",
    source,
    "source-layer": "green_open",
    minzoom: 13,
    filter: ["all", ["==", ["geometry-type"], "Polygon"],
      ["in", ["get", "area:highway"], ["literal", ["traffic_island", "green", "grass", "separator"]]]],
    paint: {
      "line-color": "#53634b",
      "line-width": ["interpolate", ["linear"], ["zoom"], 13, 1.8, 18, 4.2],
      "line-translate": [0, 1.4],
      "line-translate-anchor": "viewport",
      "line-opacity": 0.38,
      "line-blur": 0.7
    }
  });
  mapInstance.addLayer({
    id: "city-boulevard-median-edges",
    type: "line",
    source,
    "source-layer": "green_open",
    minzoom: 13,
    filter: ["all", ["==", ["geometry-type"], "Polygon"],
      ["in", ["get", "area:highway"], ["literal", ["traffic_island", "green", "grass", "separator"]]]],
    paint: { "line-color": "#536d4b",
      "line-width": ["interpolate", ["linear"], ["zoom"], 13, 0.8, 18, 2.0],
      "line-opacity": 0.98 }
  });
  mapInstance.addLayer({
    id: "city-boulevard-median-curb-highlight",
    type: "line",
    source,
    "source-layer": "green_open",
    minzoom: 14,
    filter: ["all", ["==", ["geometry-type"], "Polygon"],
      ["in", ["get", "area:highway"], ["literal", ["traffic_island", "green", "grass", "separator"]]]],
    paint: {
      "line-color": "#c5d2a7",
      "line-width": ["interpolate", ["linear"], ["zoom"], 14, 0.7, 18, 1.5],
      "line-opacity": 0.9
    }
  });
  mapInstance.addLayer({
    id: "city-traffic-island-points",
    type: "circle",
    source,
    "source-layer": "green_open",
    minzoom: 15,
    filter: ["all", point, ["==", ["get", "highway"], "traffic_island"]],
    paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 15, 2.5, 19, 6],
      "circle-color": "#829a70", "circle-stroke-color": "#536d4b",
      "circle-stroke-width": 1.1, "circle-opacity": 0.98 }
  });
  mapInstance.addLayer({
    id: "city-boulevard-tree-rows",
    type: "line",
    source,
    "source-layer": "green_open",
    minzoom: 14,
    filter: ["all", line, ["==", ["get", "natural"], "tree_row"]],
    paint: { "line-color": "#547a4c",
      "line-width": ["interpolate", ["linear"], ["zoom"], 14, 2.2, 18, 8],
      "line-opacity": 0.95, "line-blur": 0.35 }
  });
  mapInstance.addLayer({
    id: "city-boulevard-hedges",
    type: "line",
    source,
    "source-layer": "green_open",
    minzoom: 15,
    filter: ["all", line, ["==", ["get", "barrier"], "hedge"]],
    paint: { "line-color": "#466b42",
      "line-width": ["interpolate", ["linear"], ["zoom"], 15, 1.4, 19, 4.5],
      "line-opacity": 0.98 }
  });
  mapInstance.addLayer({
    id: "city-mapped-tree-shadows", type: "circle", source, "source-layer": "green_open", minzoom: 14,
    filter: ["all", point, ["==", ["get", "natural"], "tree"]],
    paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 15, 3.4, 18, 7.8],
      "circle-color": "#34543b", "circle-opacity": 0.58, "circle-translate": [1.8, 2.8] }
  });
  mapInstance.addLayer({
    id: "city-mapped-tree-canopies", type: "circle", source, "source-layer": "green_open", minzoom: 14,
    filter: ["all", point, ["==", ["get", "natural"], "tree"]],
    paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 15, 3.0, 18, 6.8],
      "circle-color": ["match", ["get", "leaf_type"], "needleleaved", "#52794f", "broadleaved", "#78a65d", "#689454"],
      "circle-stroke-color": "#36583c", "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 15, 0.7, 18, 1.4],
      "circle-opacity": 1 }
  });
  mapInstance.addLayer({
    id: "city-mapped-street-lamps", type: "circle", source, "source-layer": "amenities", minzoom: 14,
    filter: ["all", point, ["any", ["==", ["get", "highway"], "street_lamp"], ["==", ["get", "man_made"], "street_lamp"]]],
    paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 16, 1.1, 19, 2.4],
      "circle-color": "#f7e3a4", "circle-stroke-color": "#4c514d",
      "circle-stroke-width": 0.8, "circle-opacity": 1 }
  });
  // Buildings are intentionally out of scope while the street map is being completed.
  // Building layers are created below with visibility:none. Do not call
  // setLayoutProperty before a layer exists: MapLibre would abort layer setup.
  mapInstance.addLayer({
    id: "city-custom-building-sprites",
    type: "symbol",
    source: "custom-building-sprites",
    minzoom: 14,
    layout: {
      visibility: "none",
      "icon-image": ["get", "sprite"],
      "icon-size": ["coalesce", ["to-number", ["get", "scale"]], 1],
      "icon-anchor": ["match", ["get", "sprite_anchor"], "center", "center", "bottom"],
      "icon-rotate": ["coalesce", ["to-number", ["get", "rotation"]], 0],
      "icon-pitch-alignment": "viewport",
      "icon-rotation-alignment": "viewport",
      "icon-allow-overlap": true,
      "icon-ignore-placement": true,
      "icon-padding": 0
    }
  });
  // Temporary local preview layer: a sprite can be tested on a hand-drawn footprint
  // without creating an approved/public building record.
  mapInstance.addSource("building-sprite-preview", {
    type: "geojson",
    data: { type: "FeatureCollection", features: [] }
  });
  mapInstance.addLayer({
    id: "city-building-sprite-preview",
    type: "symbol",
    source: "building-sprite-preview",
    minzoom: 14,
    layout: {
      visibility: "none",
      "icon-image": ["get", "sprite"],
      "icon-size": ["interpolate", ["linear"], ["zoom"], 14, 0.015, 16, 0.06, 18, 0.24, 20, 0.96],
      "icon-anchor": "bottom",
      "icon-allow-overlap": true,
      "icon-ignore-placement": true,
      "icon-padding": 0
    }
  });

}

function addAerialTracedSurfaces(mapInstance) {
  // Separate hand-traced polygons, intended for approximate digitizing from the city aerial reference.
  mapInstance.addSource("aerial-traced-surfaces", {
    type: "geojson",
    data: "/data/shahrud-aerial-traced-surfaces.geojson"
  });
  const before = "city-roads-casing";
  mapInstance.addLayer({
    id: "aerial-traced-surface-fill",
    type: "fill",
    source: "aerial-traced-surfaces",
    filter: ["==", ["geometry-type"], "Polygon"],
    paint: {
      "fill-color": ["match", ["get", "surface_type"],
        "asphalt", "#555b58", "sidewalk", "#c5c8c3",
        "median", "#87977d", "island", "#a4aa91",
        "crossing", "#f4f1e7", "#555b58"
      ],
      "fill-opacity": 0.98
    }
  }, before);
  mapInstance.addLayer({
    id: "aerial-traced-surface-outline",
    type: "line",
    source: "aerial-traced-surfaces",
    filter: ["==", ["geometry-type"], "Polygon"],
    paint: {
      "line-color": ["match", ["get", "surface_type"],
        "asphalt", "#424947", "sidewalk", "#747b77",
        "median", "#68765f", "island", "#747b77",
        "crossing", "#ddd8ca", "#424947"
      ],
      "line-width": ["interpolate", ["linear"], ["zoom"], 13, 0.6, 18, 1.8],
      "line-opacity": 0.95
    }
  }, before);
}

function addAerialReference(mapInstance) {
  mapInstance.addSource("oam-aerial", {
    type: "raster",
    tiles: ["https://global.imagery.hotosm.org/{z}/{x}/{y}.png"],
    tileSize: 256,
    attribution: "Imagery © OpenAerialMap contributors"
  });
  mapInstance.addLayer({
    id: "oam-aerial-reference", type: "raster", source: "oam-aerial",
    layout: { visibility: "none" },
    paint: { "raster-opacity": 1, "raster-fade-duration": 0 }
  }, "city-roads-casing");
}

async function loadCustomBuildingSprites(mapInstance) {
  try {
    const assets = new Map();
    const catalogResponse = await fetch("/data/building-sprites.json", { cache: "no-store" });
    if (catalogResponse.ok) {
      const catalog = await catalogResponse.json();
      if (catalog && Array.isArray(catalog.assets)) {
        for (const asset of catalog.assets) {
          if (asset && typeof asset.id === "string" &&
              /^[a-z0-9][a-z0-9_-]{0,63}$/.test(asset.id) &&
              typeof asset.url === "string" &&
              asset.url.startsWith("/assets/buildings/") &&
              /\.(png|svg)$/i.test(asset.url)) {
            assets.set(asset.id, asset.url);
          }
        }
      }
    }

    const registerImage = async (id, url) => {
      if (mapInstance.hasImage(id)) return;
      await new Promise((resolve) => {
        const image = new Image();
        image.onload = () => {
          if (!mapInstance.hasImage(id)) mapInstance.addImage(id, image);
          resolve();
        };
        image.onerror = () => {
          console.warn("Building sprite could not be loaded:", url);
          resolve();
        };
        image.src = url;
      });
    };

    const response = await fetch("/api/buildings", { cache: "no-store" });
    if (!response.ok) {
      for (const [id, url] of assets) await registerImage(id, url);
      return;
    }
    const collection = await response.json();
    if (collection.type !== "FeatureCollection" || !Array.isArray(collection.features)) return;
    const source = mapInstance.getSource("custom-building-sprites");
    if (source) source.setData(collection);

    // Hide OSM extrusion polygons that are completely covered by an approved
    // custom-building footprint. Partial intersections need source-side clipping
    // and are deliberately not approximated by a bounding box here.
    const approvedFootprints = collection.features
      .map((feature) => feature && feature.properties && feature.properties.footprint)
      .filter((geometry) => geometry && ["Polygon", "MultiPolygon"].includes(geometry.type));
    const maskExpressions = approvedFootprints.flatMap((geometry) =>
      geometry.type === "Polygon"
        ? [["!", ["within", geometry]]]
        : geometry.coordinates.map((coordinates) => ["!", ["within", { type: "Polygon", coordinates }]])
    );
    if (mapInstance.getLayer("city-building-blocks")) {
      mapInstance.setFilter("city-building-blocks", ["all",
        ["==", ["geometry-type"], "Polygon"],
        ...maskExpressions
      ]);
    }

    for (const feature of collection.features) {
      const properties = feature && feature.properties;
      if (!properties || typeof properties.sprite !== "string" ||
          !/^[a-z0-9][a-z0-9_-]{0,63}$/.test(properties.sprite) ||
          typeof properties.asset_url !== "string" ||
          !properties.asset_url.startsWith("/assets/buildings/") ||
          !/\.(png|svg)$/i.test(properties.asset_url)) continue;
      assets.set(properties.sprite, properties.asset_url);
    }
    for (const [id, url] of assets) await registerImage(id, url);
  } catch (error) {
    console.warn("Approved custom buildings could not be loaded:", error);
  }
}


const EDIT_TILE_SIZE_M = 20;
// Local metric grid for the Shahrud project area. IDs are based on integer
// grid coordinates, never on screen pixels or current zoom.
const EDIT_GRID_ORIGIN = { longitude: 55.0, latitude: 36.4 };
const EDIT_GRID_METRES_PER_DEGREE_LAT = 111320;
const EDIT_GRID_METRES_PER_DEGREE_LON =
  111320 * Math.cos(EDIT_GRID_ORIGIN.latitude * Math.PI / 180);

function editGridProject(longitude, latitude) {
  return {
    x: (longitude - EDIT_GRID_ORIGIN.longitude) * EDIT_GRID_METRES_PER_DEGREE_LON,
    y: (latitude - EDIT_GRID_ORIGIN.latitude) * EDIT_GRID_METRES_PER_DEGREE_LAT
  };
}

function editGridUnproject(x, y) {
  return [
    EDIT_GRID_ORIGIN.longitude + x / EDIT_GRID_METRES_PER_DEGREE_LON,
    EDIT_GRID_ORIGIN.latitude + y / EDIT_GRID_METRES_PER_DEGREE_LAT
  ];
}

function editTileId(eastIndex, northIndex) {
  return "T20-E" + eastIndex + "-N" + northIndex;
}

function buildVisibleEditTiles(bounds) {
  const corners = [
    editGridProject(bounds.getWest(), bounds.getSouth()),
    editGridProject(bounds.getWest(), bounds.getNorth()),
    editGridProject(bounds.getEast(), bounds.getSouth()),
    editGridProject(bounds.getEast(), bounds.getNorth())
  ];
  const minEast = Math.floor(Math.min(...corners.map((p) => p.x)) / EDIT_TILE_SIZE_M);
  const maxEast = Math.floor(Math.max(...corners.map((p) => p.x)) / EDIT_TILE_SIZE_M);
  const minNorth = Math.floor(Math.min(...corners.map((p) => p.y)) / EDIT_TILE_SIZE_M);
  const maxNorth = Math.floor(Math.max(...corners.map((p) => p.y)) / EDIT_TILE_SIZE_M);
  const features = [];
  // Bound work on mobile devices; the grid appears only at close zoom.
  for (let north = minNorth; north <= maxNorth && features.length < 1600; north++) {
    for (let east = minEast; east <= maxEast && features.length < 1600; east++) {
      const west = east * EDIT_TILE_SIZE_M;
      const south = north * EDIT_TILE_SIZE_M;
      const eastEdge = west + EDIT_TILE_SIZE_M;
      const northEdge = south + EDIT_TILE_SIZE_M;
      const ring = [
        editGridUnproject(west, south),
        editGridUnproject(eastEdge, south),
        editGridUnproject(eastEdge, northEdge),
        editGridUnproject(west, northEdge),
        editGridUnproject(west, south)
      ];
      features.push({
        type: "Feature",
        id: editTileId(east, north),
        properties: { tile_id: editTileId(east, north), east_index: east, north_index: north },
        geometry: { type: "Polygon", coordinates: [ring] }
      });
    }
  }
  return { type: "FeatureCollection", features };
}

function addEditableTileGrid(mapInstance) {
  mapInstance.addSource("editable-20m-tiles", {
    type: "geojson",
    data: { type: "FeatureCollection", features: [] },
    promoteId: "tile_id"
  });
  mapInstance.addLayer({
    id: "editable-20m-tile-fills",
    type: "fill",
    source: "editable-20m-tiles",
    minzoom: 17,
    paint: {
      "fill-color": ["case", ["boolean", ["feature-state", "selected"], false], "#e7b85c", "#ffffff"],
      "fill-opacity": ["case", ["boolean", ["feature-state", "selected"], false], 0.13, 0.015]
    }
  });
  mapInstance.addLayer({
    id: "editable-20m-tile-borders",
    type: "line",
    source: "editable-20m-tiles",
    minzoom: 17,
    paint: {
      "line-color": ["case", ["boolean", ["feature-state", "selected"], false], "#c58a27", "#e7c77f"],
      "line-width": ["interpolate", ["linear"], ["zoom"], 17, 0.65, 20, 1.25, 22, 2],
      "line-opacity": 0.82
    }
  });

  let selectedTileId = null;
  const refresh = () => {
    if (mapInstance.getZoom() < 17) {
      mapInstance.getSource("editable-20m-tiles").setData({ type: "FeatureCollection", features: [] });
      return;
    }
    mapInstance.getSource("editable-20m-tiles").setData(buildVisibleEditTiles(mapInstance.getBounds()));
  };
  mapInstance.on("moveend", refresh);
  mapInstance.on("click", "editable-20m-tile-fills", (event) => {
    const feature = event.features && event.features[0];
    if (!feature) return;
    if (selectedTileId) {
      mapInstance.setFeatureState({ source: "editable-20m-tiles", id: selectedTileId }, { selected: false });
    }
    selectedTileId = feature.properties.tile_id;
    mapInstance.setFeatureState({ source: "editable-20m-tiles", id: selectedTileId }, { selected: true });
    showNotice("تایل انتخاب شد: " + selectedTileId,
      "ابعاد تایل ۲۰×۲۰ متر است. این شناسه از مختصات شبکه ساخته شده و برای مدیریت محدوده استفاده می‌شود؛ ساختمان‌های عبوری از مرز همچنان یک موجودیت واحد باقی می‌مانند.");
  });
  mapInstance.on("mouseenter", "editable-20m-tile-fills", () => { mapInstance.getCanvas().style.cursor = "pointer"; });
  mapInstance.on("mouseleave", "editable-20m-tile-fills", () => { mapInstance.getCanvas().style.cursor = ""; });
  refresh();
}


function addFootprintPreview(mapInstance) {
  mapInstance.addSource("building-footprint-preview", {
    type: "geojson",
    data: { type: "FeatureCollection", features: [] }
  });
  mapInstance.addLayer({
    id: "building-footprint-preview-fill",
    type: "fill",
    source: "building-footprint-preview",
    filter: ["==", ["geometry-type"], "Polygon"],
    paint: { "fill-color": "#d9a441", "fill-opacity": 0.28 }
  });
  mapInstance.addLayer({
    id: "building-footprint-preview-line",
    type: "line",
    source: "building-footprint-preview",
    filter: ["in", ["geometry-type"], ["literal", ["Polygon", "LineString"]]],
    paint: {
      "line-color": "#9b6b20",
      "line-width": 2.5,
      "line-dasharray": [2, 1]
    }
  });
  mapInstance.addLayer({
    id: "building-footprint-preview-points",
    type: "circle",
    source: "building-footprint-preview",
    filter: ["==", ["geometry-type"], "Point"],
    paint: {
      "circle-radius": 5,
      "circle-color": "#f0c46b",
      "circle-stroke-color": "#76501a",
      "circle-stroke-width": 1.5
    }
  });

  const startButton = document.querySelector("#footprint-start-button");
  const finishButton = document.querySelector("#footprint-finish-button");
  const clearButton = document.querySelector("#footprint-clear-button");
  const undoButton = document.querySelector("#footprint-undo-button");
  const exportButton = document.querySelector("#footprint-export-button");
  const spritePreviewButton = document.querySelector("#footprint-sprite-preview-button");
  const spriteSelect = document.querySelector("#footprint-sprite-select");
  let drawing = false;
  let coordinates = [];
  let completedFeature = null;

  const source = () => mapInstance.getSource("building-footprint-preview");
  const render = () => {
    const features = [];
    if (completedFeature) {
      features.push(completedFeature);
    } else if (coordinates.length >= 2) {
      if (coordinates.length >= 3) {
        features.push({
          type: "Feature",
          properties: { preview: true },
          geometry: { type: "Polygon", coordinates: [[...coordinates, coordinates[0]]] }
        });
      } else {
        features.push({
          type: "Feature",
          properties: { preview: true },
          geometry: { type: "LineString", coordinates }
        });
      }
    }
    for (const coordinate of coordinates) {
      features.push({
        type: "Feature",
        properties: { vertex: true },
        geometry: { type: "Point", coordinates: coordinate }
      });
    }
    source().setData({ type: "FeatureCollection", features });
  };
  const approximateArea = (ring) => {
    const latitude = ring.reduce((sum, point) => sum + point[1], 0) / ring.length;
    const metresPerDegreeLon = 111320 * Math.cos(latitude * Math.PI / 180);
    const originLon = ring[0][0];
    const originLat = ring[0][1];
    const points = ring.map(([lon, lat]) => ({
      x: (lon - originLon) * metresPerDegreeLon,
      y: (lat - originLat) * 111320
    }));
    let twiceArea = 0;
    for (let i = 0; i < points.length; i++) {
      const next = points[(i + 1) % points.length];
      twiceArea += points[i].x * next.y - next.x * points[i].y;
    }
    return Math.abs(twiceArea) / 2;
  };
  const finish = () => {
    if (coordinates.length < 3) {
      showNotice("نقاط کافی نیست", "برای ساخت محدودهٔ ساختمان حداقل سه نقطه روی نقشه ثبت کن.");
      return;
    }
    completedFeature = {
      type: "Feature",
      properties: { preview: true, persistent: false },
      geometry: { type: "Polygon", coordinates: [[...coordinates, coordinates[0]]] }
    };
    drawing = false;
    mapInstance.doubleClickZoom.enable();
    startButton.textContent = "ترسیم دوباره";
    finishButton.disabled = true;
    undoButton.disabled = true;
    exportButton.disabled = false;
    spritePreviewButton.disabled = false;
    render();
    const area = approximateArea(coordinates);
    showNotice("پیش‌نمایش محدودهٔ ساختمان آماده است",
      "مساحت تقریبی: " + area.toFixed(1) + " مترمربع. این فقط پیش‌نمایش محلی است و در پایگاه داده ذخیره نشده؛ اندازه‌گیری شبکه‌ای و ثبت نهایی بعد از آماده‌شدن ابزار ادمین انجام می‌شود.");
  };

  startButton.addEventListener("click", () => {
    if (drawing) {
      drawing = false;
      mapInstance.doubleClickZoom.enable();
      startButton.textContent = "ادامهٔ ترسیم";
      showNotice("ترسیم متوقف شد", "برای ادامه، دوباره دکمهٔ ترسیم را بزن یا محدودهٔ فعلی را پاک کن.");
      return;
    }
    if (completedFeature) {
      coordinates = [];
      completedFeature = null;
      exportButton.disabled = true;
      spritePreviewButton.disabled = true;
      mapInstance.getSource("building-sprite-preview").setData({ type: "FeatureCollection", features: [] });
      undoButton.disabled = true;
      render();
    }
    drawing = true;
    mapInstance.doubleClickZoom.disable();
    startButton.textContent = "توقف ترسیم";
    finishButton.disabled = false;
    showNotice("ترسیم محدوده فعال شد", "روی گوشه‌های محدودهٔ ساختمان ضربه بزن؛ حداقل سه نقطه لازم است. سپس «پایان محدوده» را انتخاب کن.");
  });
  finishButton.addEventListener("click", finish);
  undoButton.addEventListener("click", () => {
    if (!drawing || coordinates.length === 0) return;
    coordinates.pop();
    finishButton.disabled = coordinates.length < 3;
    undoButton.disabled = coordinates.length === 0;
    render();
    showNotice("آخرین نقطه برگشت", coordinates.length
      ? "تعداد نقاط فعلی: " + coordinates.length + ". می‌توانی نقطهٔ دیگری اضافه کنی یا محدوده را نهایی کنی."
      : "هنوز نقطه‌ای برای محدوده ثبت نشده است.");
  });
  spritePreviewButton.addEventListener("click", () => {
    if (!completedFeature) return;
    const ring = completedFeature.geometry.coordinates[0].slice(0, -1);
    if (ring.length < 3) return;
    const anchor = ring.reduce((sum, point) => [sum[0] + point[0] / ring.length, sum[1] + point[1] / ring.length], [0, 0]);
    const preview = {
      type: "FeatureCollection",
      features: [{
        type: "Feature",
        properties: { sprite: spriteSelect.value, scale: 0.34 },
        geometry: { type: "Point", coordinates: anchor }
      }]
    };
    mapInstance.getSource("building-sprite-preview").setData(preview);
    const selectedLabel = spriteSelect.options[spriteSelect.selectedIndex]?.textContent || "مدل انتخاب‌شده";
    showNotice("پیش‌نمایش " + selectedLabel + " روی محدوده قرار گرفت",
      "این فقط پیش‌نمایش یک مدل گرافیکی عمومی است؛ ساختمان واقعی این محل را شناسایی نمی‌کند و در پایگاه داده ذخیره نمی‌شود. اندازه و جهت مدل در مرحلهٔ تنظیم نهایی اصلاح می‌شود.");
  });
  exportButton.addEventListener("click", () => {
    if (!completedFeature) return;
    const collection = {
      type: "FeatureCollection",
      name: "shahrud-building-footprint-preview",
      features: [completedFeature]
    };
    const blob = new Blob([JSON.stringify(collection, null, 2)], { type: "application/geo+json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "shahrud-building-footprint.geojson";
    link.click();
    URL.revokeObjectURL(url);
    showNotice("فایل محدوده آماده شد", "فایل GeoJSON روی دستگاهت ذخیره می‌شود. این فایل هنوز به سرور یا پایگاه داده ارسال نشده است.");
  });

  clearButton.addEventListener("click", () => {
    drawing = false;
    coordinates = [];
    completedFeature = null;
    mapInstance.doubleClickZoom.enable();
    startButton.textContent = "شروع ترسیم";
    finishButton.disabled = true;
    undoButton.disabled = true;
    exportButton.disabled = true;
    spritePreviewButton.disabled = true;
    mapInstance.getSource("building-sprite-preview").setData({ type: "FeatureCollection", features: [] });
    render();
    showNotice("محدوده پاک شد", "هیچ اطلاعاتی ذخیره نشده بود؛ پیش‌نمایش محلی پاک شد.");
  });

  mapInstance.on("click", (event) => {
    if (!drawing) return;
    coordinates.push([event.lngLat.lng, event.lngLat.lat]);
    finishButton.disabled = coordinates.length < 3;
    undoButton.disabled = false;
    render();
    showNotice("نقطهٔ " + coordinates.length + " ثبت شد",
      "گوشه‌های بعدی محدوده را روی نقشه انتخاب کن. پس از حداقل سه نقطه می‌توانی محدوده را نهایی کنی.");
  });
}

async function initMap() {
  let config = {};
  try {
    const response = await fetch("/map-config.json", { cache: "no-store" });
    if (response.ok) config = await response.json();
  } catch {
    // A missing optional map configuration must not block the base map.
  }

  const svgUrl = typeof config.citySvgUrl === "string" ? config.citySvgUrl.trim() : "";
  if (svgUrl) {
    if (!window.L) {
      showNotice("نقشهٔ اصلی بارگذاری نشد", "کتابخانهٔ نمایش نقشه در دسترس نیست؛ برای جلوگیری از نمایش نقشه‌ای متفاوت، به نقشهٔ جایگزین سوییچ نمی‌کنیم.");
      return;
    }
    try {
      const boundsResponse = await fetch("/data/shahrud-city-base.json", { cache: "no-cache" });
      if (!boundsResponse.ok) throw new Error("SVG bounds manifest unavailable");
      const boundsData = await boundsResponse.json();
      const bounds = L.latLngBounds(boundsData.southWest, boundsData.northEast);
      initLeaflet();
      if (!map) throw new Error("Leaflet map unavailable");
      const svgVersion = String(config.svgPublishedAtRun || "base");
      const versionedSvgUrl = svgUrl + (svgUrl.includes("?") ? "&" : "?") + "v=" + encodeURIComponent(svgVersion);
      L.imageOverlay(versionedSvgUrl, bounds, { opacity: 1, interactive: false }).addTo(map);
      map.fitBounds(bounds, { animate: false });
      map.setMaxBounds(bounds.pad(0.18));
      map.options.maxZoom = 22;
      document.querySelector("#view-mode-button").textContent = "نقشهٔ SVG حجمی";
      document.querySelector("#view-mode-button").disabled = true;
      document.querySelector("#aerial-mode-button").hidden = true;
      showNotice("نقشهٔ یکپارچهٔ SVG شاهرود فعال شد",
        "هندسهٔ خیابان‌ها، پیاده‌روها، جدول‌ها، رودخانه و پل‌های ساحلی از فایل SVG اصلی نمایش داده می‌شوند. ساختمان‌ها و فروشگاه‌ها روی نقشهٔ پایه قرار نگرفته‌اند.");
      return;
    } catch (error) {
      console.error("SVG base map initialization failed; alternate map intentionally disabled.", error);
      showNotice("نقشهٔ اصلی شاهرود بارگذاری نشد", "نمایش فایل پایهٔ مشترک با پنل مدیریت ناموفق بود. صفحه عمداً نقشهٔ PMTiles را جایگزین نمی‌کند تا دو نقشه متفاوت نمایش داده نشوند.");
      return;
    }
  }

  const cityUrl = typeof config.cityPmtilesUrl === "string" ? config.cityPmtilesUrl.trim() : "";
  const pilotUrl = typeof config.pilotPmtilesUrl === "string" ? config.pilotPmtilesUrl.trim() : "";
  const selectedUrl = cityUrl || pilotUrl;
  const isCityMap = Boolean(cityUrl);

  if (selectedUrl && window.maplibregl && window.pmtiles) {
    try {
      mapEngine = "maplibre";
      const protocol = new pmtiles.Protocol();
      maplibregl.addProtocol("pmtiles", protocol.tile);
      const archive = new pmtiles.PMTiles(selectedUrl);
      protocol.add(archive);
      const vectorSource = isCityMap ? "city" : "pilot";
      map = new maplibregl.Map({
        container: "map",
        center: isCityMap ? [55.003738, 36.4339889] : [54.963611, 36.4225],
        zoom: isCityMap ? 14 : 15.8,
        // Keep the default map strictly flat and north-up. 2.5D remains an explicit user choice.
        pitch: is2_5DView ? (isCityMap ? 42 : 32) : 0,
        bearing: 0,
        maxPitch: 55,
        style: {
          version: 8,
          light: {
            anchor: "viewport",
            color: "#fff4df",
            intensity: 0.38,
            position: [1.35, 90, 38]
          },
          sources: {
            [vectorSource]: { type: "vector", url: "pmtiles://" + selectedUrl, attribution: "© OpenStreetMap contributors" }
          },
          layers: [{ id: "map-background", type: "background", paint: { "background-color": "#dfe6d6" } }]
        },
        maxZoom: 22
      });
      map.addControl(new maplibregl.NavigationControl(), "top-left");
      map.on("load", () => {
        if (isCityMap) {
          addCityLayers(map);
          addEditableTileGrid(map);
          addFootprintPreview(map);
          loadCustomBuildingSprites(map);
          addAerialTracedSurfaces(map);
          addAerialReference(map);
          showNotice("شبکهٔ معابر شاهرود متصل شد", "نمای آغازین ۲٫۵بعدی و شمال‌بالاست؛ برای بازگشت به نمای تخت از دکمهٔ تغییر نما استفاده کن. عرض آسفالت فقط در موارد دارای دادهٔ صریح اندازه‌گیری‌شده است؛ در بقیهٔ معابر ضخامت نمایشی تخمینی و بر اساس ردهٔ راه یا تعداد خطوط است. خط‌کشی‌ها، پیاده‌روها، جدول‌ها و نوار میانی بلوار در بخش‌هایی به‌صورت شماتیک و تخمینی نمایش داده می‌شوند؛ این موارد برداشت نقشه‌برداری یا اندازه‌گیری هوایی نیستند. میدان‌های دارای هندسهٔ واقعی در دادهٔ معابر با برجستگی ملایم نمایش داده می‌شوند؛ در میدان ولایت نیز سایهٔ پل‌های ثبت‌شده و اختلاف سطح مسیرهای پل و زیرگذر قابل تشخیص است. هندسهٔ جزیره‌ها و فضای سبزِ فاقد دادهٔ معتبر حدس زده نمی‌شود. ساختمان‌ها و مکان‌های عمومی بعداً تایل‌به‌تایل اضافه می‌شوند و فروشگاه‌ها فقط با ثبت و تأیید ادمین نمایش داده می‌شوند.");
        } else {
          addPilotStreetLayers(map);
          showNotice("شبکهٔ معابر آزمایشی متصل شد", "در این مرحله فقط خیابان‌ها و کوچه‌ها نمایش داده می‌شوند؛ قطعات زمین پس از دریافت هندسهٔ معتبر ثبتی اضافه خواهند شد.");
        }
      });
      map.on("error", (event) => {
        if (event?.error) console.warn("MapLibre map error:", event.error.message);
      });
      return;
    } catch (error) {
      console.warn("PMTiles initialization failed; falling back to Leaflet.", error);
    }
  }

  initLeaflet();
  if (selectedUrl) {
    showNotice("نقشهٔ پایه فعال است", "اتصال لایهٔ برداری ممکن نشد؛ نقشهٔ پایه نمایش داده می‌شود.");
  } else {
    showNotice("نقشهٔ پایه فعال است", "نقشهٔ پایهٔ شاهرود فعال است. پس از آماده‌شدن میزبانی فایل PMTiles، نشانی نقشهٔ چندلایه از طریق تنظیمات متصل خواهد شد.");
  }
}

function moveTo(longitude, latitude, zoom) {
  if (!map) return;
  if (mapEngine === "maplibre") {
    map.flyTo({ center: [longitude, latitude], zoom, duration: 1200 });
  } else {
    map.flyTo([latitude, longitude], zoom, { duration: 1.2 });
    if (userMarker) userMarker.remove();
    userMarker = L.circleMarker([latitude, longitude], {
      radius: 8, color: "#ffffff", weight: 3, fillColor: "#2675d8", fillOpacity: 1
    }).addTo(map).bindPopup("موقعیت فعلی شما").openPopup();
  }
}

document.querySelector("#search-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const query = document.querySelector("#search-input").value.trim();
  if (!query) return;
  showNotice("جست‌وجوی مکان", "جست‌وجوی نام «" + query + "» هنوز به فهرست مکان‌ها متصل نشده است؛ در مرحلهٔ جست‌وجو پیاده‌سازی می‌شود.");
});

document.querySelectorAll(".category").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".category").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    showNotice("فیلتر دسته‌بندی", "فیلتر «" + button.textContent.trim() + "» پس از آماده‌شدن داده‌های تأییدشدهٔ فروشگاه‌ها و مکان‌ها فعال می‌شود.");
  });
});

document.querySelector("#aerial-mode-button").addEventListener("click", () => {
  const button = document.querySelector("#aerial-mode-button");
  if (mapEngine !== "maplibre" || !map || !map.getLayer("oam-aerial-reference")) {
    showNotice("تصویر هوایی در دسترس نیست", "نقشهٔ برداری برای نمایش لایهٔ مرجع هوایی باید بارگذاری شود.");
    return;
  }
  const enabled = map.getLayoutProperty("oam-aerial-reference", "visibility") !== "visible";
  map.setLayoutProperty("oam-aerial-reference", "visibility", enabled ? "visible" : "none");
  if (map.getLayer("city-roads")) map.setPaintProperty("city-roads", "line-opacity", enabled ? 0.42 : 1);
      if (map.getLayer("city-roads-casing")) map.setPaintProperty("city-roads-casing", "line-opacity", enabled ? 0.42 : 1);
  if (enabled) map.easeTo({ pitch: 0, duration: 450 });
  button.setAttribute("aria-pressed", String(enabled));
  button.textContent = enabled ? "تصویر هوایی: روشن" : "تصویر هوایی";
  showNotice(
    enabled ? "لایهٔ مرجع هوایی روشن شد" : "نمای برداری خالص فعال شد",
    enabled
      ? "در بررسی کاتالوگ OpenAerialMap برای محدودهٔ شاهرود تصویر دارای فایل تصویری قابل استفاده پیدا نشد؛ بنابراین ممکن است این لایه در این محدوده تصویری نشان ندهد. هندسه‌های فعلی خیابان‌ها از تصویر هوایی استخراج نشده‌اند."
      : "تصویر هوایی خاموش شد و نقشهٔ برداری با رنگ کامل نمایش داده می‌شود."
  );
});

document.querySelector("#view-mode-button").addEventListener("click", () => {
  if (mapEngine !== "maplibre" || !map) {
    showNotice("تغییر نما در دسترس نیست", "برای تغییر بین نمای دوبعدی و ۲٫۵بعدی، لایهٔ برداری باید بارگذاری شده باشد.");
    return;
  }
  is2_5DView = !is2_5DView;
  map.easeTo({ pitch: is2_5DView ? (map.getZoom() < 13 ? 32 : 52) : 0, duration: 650 });
  viewModeButton.textContent = is2_5DView ? "نمای ۲٫۵بعدی" : "نمای ۲بعدی";
  viewModeButton.setAttribute("aria-pressed", String(is2_5DView));
});

document.querySelector("#locate-button").addEventListener("click", () => {
  if (!("geolocation" in navigator)) {
    showNotice("موقعیت‌یابی در دسترس نیست", "این مرورگر امکان دریافت موقعیت را فراهم نمی‌کند.");
    return;
  }
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      moveTo(coords.longitude, coords.latitude, 16);
      showNotice("موقعیت دریافت شد", "نقشه به موقعیت فعلی منتقل شد. موقعیت شما در سرور ذخیره نمی‌شود.");
    },
    () => showNotice("موقعیت دریافت نشد", "اجازهٔ دسترسی به موقعیت را بررسی کن و دوباره تلاش کن."),
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
  );
});

initMap();
checkService();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // The app remains usable online if service-worker registration is unavailable.
    });
  });
}

window.addEventListener("offline", () => {
  showNotice("اتصال اینترنت قطع شد", "پوستهٔ برنامه از حافظهٔ محلی در دسترس است؛ نقشهٔ پایه و داده‌های آنلاین بارگذاری نمی‌شوند.");
});

window.addEventListener("online", () => {
  showNotice("اتصال اینترنت برقرار شد", "برای دریافت آخرین اطلاعات نقشه، صفحه را دوباره بارگذاری کن.");
});
