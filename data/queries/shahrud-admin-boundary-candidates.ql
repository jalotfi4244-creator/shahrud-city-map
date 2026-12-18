[out:json][timeout:180];

// Iran-specific OSM hierarchy candidate scan.
// In Iranian presets, admin_level=8 is used for city boundaries;
// admin_level=9/10/11 can describe lower urban subdivisions.
// Levels 5-7 are retained to identify parent county/district context.
// No candidate is accepted automatically as the legal municipal boundary.
(
  relation["boundary"="administrative"]["admin_level"~"^(5|6|7|8|9|10|11)$"](36.30,54.75,36.55,55.20);
  relation["type"="boundary"]["boundary"="administrative"]["admin_level"~"^(5|6|7|8|9|10|11)$"](36.30,54.75,36.55,55.20);
  way["boundary"="administrative"]["admin_level"~"^(5|6|7|8|9|10|11)$"](36.30,54.75,36.55,55.20);
);
out tags geom;
