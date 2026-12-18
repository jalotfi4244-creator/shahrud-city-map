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
  map = L.map("map", { zoomControl: true, scrollWheelZoom: true }).setView([36.4195, 54.965], 14);
  setTimeout(() => map.invalidateSize(), 150);
}

function addPilotLayers(mapInstance) {
  mapInstance.addLayer({
    id: "pilot-polygons", type: "fill", source: "pilot",
    "source-layer": "pilot",
    filter: ["==", ["geometry-type"], "Polygon"],
    paint: { "fill-color": "#9eaf91", "fill-opacity": 0.28, "fill-outline-color": "#667b65" }
  });

  const pilotBuildingHeight = [
    "min", 60, ["max", 3, ["coalesce",
      ["to-number", ["get", "height"]],
      ["*", ["to-number", ["get", "building:levels"]], 3],
      3
    ]]
  ];
  const pilotBuildingFilter = ["all", ["==", ["geometry-type"], "Polygon"], ["has", "building"],
    ["any", ["has", "height"], ["has", "building:levels"]]];

  // A low-opacity displaced extrusion gives the live pilot the same depth cue as the city style.
  mapInstance.addLayer({
    id: "pilot-building-shadows",
    type: "fill-extrusion",
    source: "pilot",
    "source-layer": "pilot",
    minzoom: 16,
    filter: pilotBuildingFilter,
    paint: {
      "fill-extrusion-color": "#665e52",
      "fill-extrusion-height": pilotBuildingHeight,
      "fill-extrusion-base": 0,
      "fill-extrusion-opacity": 0.2,
      "fill-extrusion-vertical-gradient": false,
      "fill-extrusion-translate": [2, 3],
      "fill-extrusion-translate-anchor": "viewport"
    }
  });

  mapInstance.addLayer({
    id: "pilot-buildings-2-5d",
    type: "fill-extrusion",
    source: "pilot",
    "source-layer": "pilot",
    minzoom: 16,
    filter: pilotBuildingFilter,
    paint: {
      "fill-extrusion-color": [
        "match", ["get", "building"],
        "commercial", "#c5b49b",
        "industrial", "#b8b2a7",
        "apartments", "#c7b9a5",
        "house", "#d0c2ac",
        "#cbbda7"
      ],
      "fill-extrusion-height": pilotBuildingHeight,
      "fill-extrusion-base": 0,
      "fill-extrusion-opacity": 0.96,
      "fill-extrusion-vertical-gradient": true
    }
  });
  mapInstance.addLayer({
    id: "pilot-lines", type: "line", source: "pilot",
    "source-layer": "pilot",
    filter: ["==", ["geometry-type"], "LineString"],
    paint: { "line-color": "#527467", "line-width": ["interpolate", ["linear"], ["zoom"], 12, 1, 18, 3] }
  });
  mapInstance.addLayer({
    id: "pilot-points", type: "circle", source: "pilot",
    "source-layer": "pilot",
    filter: ["==", ["geometry-type"], "Point"],
    paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 12, 2, 18, 5], "circle-color": "#b18b4a", "circle-stroke-color": "#fff", "circle-stroke-width": 1 }
  });
}

function addPilotStreetLayers(mapInstance) {
  const source = "pilot";
  const sourceLayer = "pilot";
  const line = ["==", ["geometry-type"], "LineString"];
  const point = ["==", ["geometry-type"], "Point"];
  const asphaltWidthM = ["coalesce",
    ["to-number", ["get", "width"]],
    ["*", ["to-number", ["get", "lanes"]], 3.2],
    ["match", ["get", "highway"],
      "motorway", 14, "trunk", 12, "primary", 10, "secondary", 8,
      "tertiary", 7, "unclassified", 6, "residential", 5.5,
      "living_street", 5, "service", 4, "track", 3.2,
      "path", 1.8, "footway", 1.8, "pedestrian", 3, 5
    ]
  ];
  // Ground metres -> CSS pixels at Shahrud latitude (~36.42 N), MapLibre 512px tiles.
  const metresToPixels = ["interpolate", ["linear"], ["zoom"],
    12, 0.04211, 14, 0.16844, 16, 0.67376, 18, 2.69503, 19, 5.39005
  ];
  const roadPx = ["*", asphaltWidthM, metresToPixels];
  const bothSidewalks = ["in", ["get", "sidewalk"], ["literal", ["both", "yes"]]];

  mapInstance.addLayer({
    id: "pilot-road-casing", type: "line", source, "source-layer": sourceLayer, minzoom: 10,
    filter: line,
    paint: { "line-color": "#b9b3a8", "line-width": ["+", roadPx, ["*", 0.55, metresToPixels]] }
  });
  mapInstance.addLayer({
    id: "pilot-road-asphalt", type: "line", source, "source-layer": sourceLayer, minzoom: 10,
    filter: line,
    paint: {
      "line-color": ["match", ["get", "surface"],

        "asphalt", "#555a58", "paved", "#666b67", "concrete", "#85877f",
        "concrete:plates", "#929187", "paving_stones", "#aaa394",
        "sett", "#8d887d", "compacted", "#b0a58e", "gravel", "#b9ad96",
        "ground", "#b8aa8e", "dirt", "#b9a17f", "sand", "#c7b58f",
        ["match", ["get", "highway"], "motorway", "#a9a49a", "trunk", "#b4aea2",
          "primary", "#4d5351", "secondary", "#555b58", "tertiary", "#626864",
          "residential", "#747975", "service", "#858a84", "footway", "#c7c1b4", "#777d77"]],
      "line-width": roadPx
    }
  });
  // Explicitly mapped bridges receive a subtle deck-edge treatment.
  mapInstance.addLayer({
    id: "pilot-bridge-deck-edges", type: "line", source, "source-layer": sourceLayer, minzoom: 14,
    filter: ["all", line, ["has", "bridge"], ["!=", ["get", "bridge"], "no"]],
    paint: {
      "line-color": "#a79f91",
      "line-width": ["+", roadPx, ["*", 1.2, metresToPixels]],
      "line-gap-width": roadPx,
      "line-opacity": 0.9
    }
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
  mapInstance.addLayer({
    id: "pilot-sidewalks", type: "line", source, "source-layer": sourceLayer, minzoom: 14,
    filter: ["all", line, bothSidewalks],
    paint: { "line-color": "#d8d2c4", "line-width": ["+", roadPx, ["*", 3.2, metresToPixels]], "line-opacity": 0.98 }
  });
  mapInstance.addLayer({
    id: "pilot-curb-edges", type: "line", source, "source-layer": sourceLayer, minzoom: 14,
    filter: ["all", line, bothSidewalks],
    paint: { "line-color": "#aaa397", "line-width": ["+", roadPx, ["*", 3.65, metresToPixels]], "line-opacity": 0.9 }
  });

  for (const [side, sign] of [["left", -1], ["right", 1]]) {
    mapInstance.addLayer({
      id: "pilot-sidewalk-" + side, type: "line", source, "source-layer": sourceLayer, minzoom: 15,
      filter: ["all", line, ["==", ["get", "sidewalk"], side]],
      paint: {
        "line-color": "#d8d2c4", "line-width": ["*", 2.8, metresToPixels],
        "line-offset": ["*", sign, ["+", ["/", roadPx, 2], ["*", 1.4, metresToPixels]]],
        "line-opacity": 0.98
      }
    });
    mapInstance.addLayer({
      id: "pilot-curb-" + side, type: "line", source, "source-layer": sourceLayer, minzoom: 15,
      filter: ["all", line, ["==", ["get", "sidewalk"], side]],
      paint: {
        "line-color": "#aaa397", "line-width": ["*", 0.35, metresToPixels],
        "line-offset": ["*", sign, ["+", ["/", roadPx, 2], ["*", 2.95, metresToPixels]]],
        "line-opacity": 0.95
      }
    });
  }
  mapInstance.addLayer({
    id: "pilot-lane-markings", type: "line", source, "source-layer": sourceLayer, minzoom: 16,
    filter: ["all", line, [">", ["to-number", ["get", "lanes"], 0], 1]],
    paint: {
      "line-color": "#f8f5e9", "line-width": ["interpolate", ["linear"], ["zoom"], 16, 0.65, 19, 1.25],
      "line-dasharray": [3, 3], "line-opacity": 0.88
    }
  });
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
  const polygon = ["==", ["geometry-type"], "Polygon"];
  const line = ["==", ["geometry-type"], "LineString"];
  const point = ["==", ["geometry-type"], "Point"];

  layer("city-green-polygons", "green_open", "fill", polygon,
    { "fill-color": "#91aa83", "fill-opacity": 0.34, "fill-outline-color": "#6d8d68" }, 10);
  layer("city-green-lines", "green_open", "line", line,
    { "line-color": "#77966f", "line-width": 1.4, "line-opacity": 0.8 }, 12);
  layer("city-water-polygons", "waterways", "fill", polygon,
    { "fill-color": "#8bb9c8", "fill-opacity": 0.62, "fill-outline-color": "#679cad" }, 9);
  layer("city-water-lines", "waterways", "line", line,
    { "line-color": "#6fa9bf", "line-width": ["interpolate", ["linear"], ["zoom"], 9, 1, 17, 3.5] }, 9);
  layer("city-buildings", "buildings", "fill", polygon,
    {
      "fill-color": [
        "match", ["get", "building"],
        "industrial", "#b8b2a7",
        "commercial", "#c5b49b",
        "retail", "#cbb89c",
        "warehouse", "#b7ad9e",
        "house", "#d0c2ac",
        "apartments", "#c7b9a5",
        "school", "#b9c0b1",
        "hospital", "#b7c1bd",
        "yes", "#c8bda8",
        "#c8bda8"
      ],
      "fill-opacity": 0.82,
      "fill-outline-color": "#958875"
    }, 14);

  // Use only explicit height or level tags; the same bounded expression drives
  // both the soft offset shadow and the actual building extrusion.
  const buildingHeight = [
    "min", 60, [
      "max", 3, [
        "coalesce",
        ["to-number", ["get", "height"]],
        ["*", ["to-number", ["get", "building:levels"]], 3],
        3
      ]
    ]
  ];

  // A subtle displaced volume creates depth without changing north-up bearing.
  mapInstance.addLayer({
    id: "city-building-shadows",
    type: "fill-extrusion",
    source,
    "source-layer": "buildings",
    minzoom: 15.5,
    filter: ["all", polygon, ["any", ["has", "height"], ["has", "building:levels"]]],
    paint: {
      "fill-extrusion-color": "#665e52",
      "fill-extrusion-height": buildingHeight,
      "fill-extrusion-base": 0,
      "fill-extrusion-opacity": 0.2,
      "fill-extrusion-vertical-gradient": false,
      "fill-extrusion-translate": [2, 3],
      "fill-extrusion-translate-anchor": "viewport"
    }
  });

  // 2.5D building massing: extrude only footprints with explicit height/level data.
  // Footprints without reliable vertical attributes remain flat rather than inventing height.
  mapInstance.addLayer({
    id: "city-buildings-2-5d",
    type: "fill-extrusion",
    source,
    "source-layer": "buildings",
    minzoom: 15.5,
    filter: ["all", polygon, ["any", ["has", "height"], ["has", "building:levels"]]],
    paint: {
      "fill-extrusion-color": [
        "match", ["get", "building"],
        "industrial", "#b9ad9b",
        "commercial", "#c8b79e",
        "yes", "#d0c3ad",
        "#cbbda7"
      ],
      "fill-extrusion-height": buildingHeight,
      "fill-extrusion-base": 0,
      "fill-extrusion-opacity": 0.96,
      "fill-extrusion-vertical-gradient": true
    }
  });
  layer("city-building-footprint-edges", "buildings", "line", polygon,
    { "line-color": "#8f806b", "line-width": 0.65, "line-opacity": 0.48 }, 15.5);
  layer("city-building-points", "buildings", "circle", point,
    { "circle-radius": ["interpolate", ["linear"], ["zoom"], 15, 1.4, 19, 3.2], "circle-color": "#b9aa91", "circle-stroke-color": "#8f826e", "circle-stroke-width": 0.6 }, 16);
  layer("city-amenity-polygons", "amenities", "fill", polygon,
    { "fill-color": "#7897aa", "fill-opacity": 0.22, "fill-outline-color": "#577e9a" }, 13);
  layer("city-amenity-lines", "amenities", "line", line,
    { "line-color": "#577e9a", "line-width": 1.4, "line-opacity": 0.7 }, 13);
  // Widths use mapped OSM width first, then lane count, then a cartographic class estimate.
  const asphaltWidthM = ["coalesce",
    ["to-number", ["get", "width"]],
    ["*", ["to-number", ["get", "lanes"]], 3.2],
    ["match", ["get", "highway"],
      "motorway", 14, "trunk", 12, "primary", 10, "secondary", 8,
      "tertiary", 7, "unclassified", 6, "residential", 5.5,
      "living_street", 5, "service", 4, "track", 3.2,
      "path", 1.8, "footway", 1.8, "pedestrian", 3, 5
    ]
  ];
  // Ground metres -> CSS pixels at Shahrud latitude (~36.42 N), MapLibre 512px tiles.
  const metresToPixels = ["interpolate", ["linear"], ["zoom"],
    12, 0.04211, 14, 0.16844, 16, 0.67376, 18, 2.69503, 19, 5.39005
  ];
  const roadPx = ["*", asphaltWidthM, metresToPixels];
  const hasMappedSidewalk = ["in", ["get", "sidewalk"], ["literal", ["both", "left", "right", "yes"]]];

  // OSM left/right tags are directional, so draw a single offset sidewalk rather than both sides.
  layer("city-roads-casing", "roads", "line", line,
    { "line-color": "#b9b3a8", "line-width": ["+", roadPx, ["*", 0.55, metresToPixels]], "line-opacity": 1 }, 10);
  layer("city-roads", "roads", "line", line,
    { "line-color": ["match", ["get", "surface"],

      "asphalt", "#555a58", "paved", "#666b67", "concrete", "#85877f",
      "concrete:plates", "#929187", "paving_stones", "#aaa394",
      "sett", "#8d887d", "compacted", "#b0a58e", "gravel", "#b9ad96",
      "ground", "#b8aa8e", "dirt", "#b9a17f", "sand", "#c7b58f",
      ["match", ["get", "highway"], "motorway", "#a9a49a", "trunk", "#b4aea2",
        "primary", "#4d5351", "secondary", "#555b58", "tertiary", "#626864",
        "residential", "#747975", "service", "#858a84", "footway", "#c7c1b4", "#777d77"]],
      "line-width": roadPx }, 10);
  mapInstance.addLayer({
    id: "city-bridge-deck-edges", type: "line", source, "source-layer": "roads", minzoom: 14,
    filter: ["all", line, ["has", "bridge"], ["!=", ["get", "bridge"], "no"]],
    paint: {
      "line-color": "#a79f91",
      "line-width": ["+", roadPx, ["*", 1.2, metresToPixels]],
      "line-gap-width": roadPx,
      "line-opacity": 0.9
    }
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
  mapInstance.addLayer({
    id: "city-sidewalks", type: "line", source, "source-layer": "roads", minzoom: 14,
    filter: ["all", line, hasMappedSidewalk],
    paint: { "line-color": "#d8d2c4", "line-width": ["+", roadPx, ["*", 3.2, metresToPixels]], "line-opacity": 0.98 }
  });
  mapInstance.addLayer({
    id: "city-curb-edges", type: "line", source, "source-layer": "roads", minzoom: 14,
    filter: ["all", line, hasMappedSidewalk],
    paint: { "line-color": "#aaa397", "line-width": ["+", roadPx, ["*", 3.65, metresToPixels]], "line-opacity": 0.9 }
  });

  for (const [side, sign] of [["left", -1], ["right", 1]]) {
    mapInstance.addLayer({
      id: "city-sidewalk-" + side, type: "line", source, "source-layer": "roads", minzoom: 15,
      filter: ["all", line, ["==", ["get", "sidewalk"], side]],
      paint: {
        "line-color": "#d8d2c4",
        "line-width": ["*", 2.8, metresToPixels],
        "line-offset": ["*", sign, ["+", ["/", roadPx, 2], ["*", 1.4, metresToPixels]]],
        "line-opacity": 0.98
      }
    });
    mapInstance.addLayer({
      id: "city-curb-" + side, type: "line", source, "source-layer": "roads", minzoom: 15,
      filter: ["all", line, ["==", ["get", "sidewalk"], side]],
      paint: {
        "line-color": "#aaa397",
        "line-width": ["*", 0.35, metresToPixels],
        "line-offset": ["*", sign, ["+", ["/", roadPx, 2], ["*", 2.95, metresToPixels]]],
        "line-opacity": 0.95
      }
    });
  }

  mapInstance.addLayer({
    id: "city-lane-markings", type: "line", source, "source-layer": "roads", minzoom: 16,
    filter: ["all", line, [">", ["to-number", ["get", "lanes"], 0], 1]],
    paint: { "line-color": "#f8f5e9", "line-width": ["interpolate", ["linear"], ["zoom"], 16, 0.65, 19, 1.25], "line-dasharray": [3, 3], "line-opacity": 0.88 }
  });
  mapInstance.addLayer({
    id: "city-pedestrian-crossings", type: "line", source, "source-layer": "roads", minzoom: 16,
    filter: ["all", line, ["==", ["get", "footway"], "crossing"]],
    paint: {
      "line-color": "#f8f5e9",
      "line-width": ["interpolate", ["linear"], ["zoom"], 16, 1.4, 19, 3.2],
      "line-dasharray": [1.2, 1.2], "line-opacity": 0.98
    }
  });
  layer("city-amenities", "amenities", "circle", point,
    { "circle-radius": ["interpolate", ["linear"], ["zoom"], 11, 1.8, 17, 5], "circle-color": "#577e9a", "circle-stroke-color": "#fff", "circle-stroke-width": 1 }, 11);
  layer("city-green-points", "green_open", "circle", point,
    { "circle-radius": ["interpolate", ["linear"], ["zoom"], 13, 1.5, 18, 4], "circle-color": "#64875d", "circle-opacity": 0.8 }, 13);
  // Only individually mapped OSM trees are rendered; no synthetic rows are invented.
  mapInstance.addLayer({
    id: "city-tree-canopies", type: "circle", source, "source-layer": "green_open", minzoom: 15,
    filter: ["all", point, ["==", ["get", "natural"], "tree"]],
    paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 15, 2.8, 18, 6.5],
      "circle-color": "#557b50", "circle-stroke-color": "#365c3b",
      "circle-stroke-width": 1.1, "circle-opacity": 0.96,
      "circle-translate": [1.2, 1.8], "circle-translate-anchor": "viewport"
    }
  });
  mapInstance.addLayer({
    id: "city-tree-highlights", type: "circle", source, "source-layer": "green_open", minzoom: 15,
    filter: ["all", point, ["==", ["get", "natural"], "tree"]],
    paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 15, 1.6, 18, 4.1],
      "circle-color": "#82a56d", "circle-opacity": 0.94,
      "circle-translate": [-0.8, -1.2], "circle-translate-anchor": "viewport"
    }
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
        zoom: isCityMap ? 13.5 : 15.8,
        // North-up is preserved; pitch adds depth without rotating the map.
        pitch: is2_5DView ? (isCityMap ? 52 : 32) : 0,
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
          layers: [{ id: "map-background", type: "background", paint: { "background-color": "#eae8e0" } }]
        },
        maxZoom: 19
      });
      map.addControl(new maplibregl.NavigationControl(), "top-left");
      map.on("load", () => {
        if (isCityMap) {
          addCityLayers(map);
          showNotice("لایه‌های نقشهٔ شاهرود متصل شد", "معابر، ساختمان‌ها، خدمات شهری، آبراهه‌ها و فضای سبز؛ فروشگاه‌ها فقط با ثبت و تأیید ادمین نمایش داده می‌شوند.");
        } else {
          addPilotLayers(map);
          addPilotStreetLayers(map);
          showNotice("لایهٔ آزمایشی برداری متصل شد", "دادهٔ PMTiles محدودهٔ بازار روی نقشهٔ پایه نمایش داده می‌شود؛ این پوشش هنوز کل شاهرود را شامل نمی‌شود.");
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
