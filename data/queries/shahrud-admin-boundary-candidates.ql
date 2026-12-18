[out:json][timeout:180];

// Iran-specific OSM hierarchy candidate scan.
// Iranian JOSM preset: admin_level=8 = large/small city;
// 6 = county, 7 = district, 9 = village, 10 = urban area,
// 11 = neighbourhood. Level 5 is retained as broader context.
// Interpret each candidate's tags and relation geometry; never infer
// the municipal boundary from admin_level alone.
// No candidate is accepted automatically as the legal municipal boundary.
(
  relation["boundary"="administrative"]["admin_level"~"^(5|6|7|8|9|10|11)$"](36.30,54.75,36.55,55.20);
  relation["type"="boundary"]["boundary"="administrative"]["admin_level"~"^(5|6|7|8|9|10|11)$"](36.30,54.75,36.55,55.20);
  way["boundary"="administrative"]["admin_level"~"^(5|6|7|8|9|10|11)$"](36.30,54.75,36.55,55.20);
);
out tags geom;
