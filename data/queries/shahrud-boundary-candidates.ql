[out:json][timeout:90];
(
  relation["boundary"="administrative"]["name"~"شاهرود|Shahrud|Shahrood",i];
  relation["place"~"^(city|town)$"]["name"~"شاهرود|Shahrud|Shahrood",i];
  way["place"~"^(city|town)$"]["name"~"شاهرود|Shahrud|Shahrood",i];
);
out tags geom;
