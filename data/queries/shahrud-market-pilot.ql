[out:json][timeout:180];
(
  way["highway"](36.415,54.955,36.430,54.975);
  way["building"](36.415,54.955,36.430,54.975);
  relation["building"](36.415,54.955,36.430,54.975);
  nwr["leisure"~"^(park|garden)$"](36.415,54.955,36.430,54.975);
  nwr["landuse"~"^(grass|forest|meadow|orchard)$"](36.415,54.955,36.430,54.975);
  nwr["natural"~"^(tree|water)$"](36.415,54.955,36.430,54.975);
  nwr["waterway"](36.415,54.955,36.430,54.975);
  nwr["amenity"](36.415,54.955,36.430,54.975);
  nwr["shop"](36.415,54.955,36.430,54.975);
  nwr["public_transport"](36.415,54.955,36.430,54.975);
);
out geom;
