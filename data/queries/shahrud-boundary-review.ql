[out:json][timeout:180];

// Candidate discovery only — this is NOT an approved city boundary.
// Broad search window around Shahrud city; inspect tags and relation members
// before accepting any administrative geometry.
(
  relation["boundary"="administrative"]["name"~"شاهرود|Shahrud|Shahrood",i](36.30,54.75,36.55,55.20);
  relation["type"="boundary"]["name:en"~"Shahrud|Shahrood",i](36.30,54.75,36.55,55.20);
  relation["type"="boundary"]["name"~"شاهرود",i](36.30,54.75,36.55,55.20);
  way["boundary"="administrative"]["name"~"شاهرود|Shahrud|Shahrood",i](36.30,54.75,36.55,55.20);
  node["place"="city"]["name"~"شاهرود|Shahrud|Shahrood",i](36.30,54.75,36.55,55.20);
  node["place"="town"]["name"~"شاهرود|Shahrud|Shahrood",i](36.30,54.75,36.55,55.20);
);
out body;
>;
out skel qt;
