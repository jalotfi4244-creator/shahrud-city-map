[out:json][timeout:180];

// Administrative boundary candidates around Shahrud.
// This intentionally does not assume which admin_level represents the city.
// Inspect name, admin_level, relation members and geometry before acceptance.
(
  relation["boundary"="administrative"]["admin_level"~"^(5|6|7)$"](36.30,54.75,36.55,55.20);
  relation["type"="boundary"]["boundary"="administrative"](36.30,54.75,36.55,55.20);
);
out tags geom;
