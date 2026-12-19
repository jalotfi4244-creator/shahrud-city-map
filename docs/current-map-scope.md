# Current map phase: streets and land parcels

## Scope

The current rendering phase is deliberately limited to the real street framework of Shahrud:
- streets, alleys and service roads;
- carriageways with mapped surface material and width metadata;
- sidewalks and curbs only where the source explicitly records them;
- medians, boulevard geometry, roundabouts and traffic islands only where their actual polygons or boundaries are available;
- lane markings and pedestrian crossings only where mapped;
- individually verified/mapped street-tree points.

Do not render building volumes, building footprints as finished structures, public-place/amenity overlays, shop POIs, or generic park/green-space fills in this phase. Those elements are reserved for later tile-by-tile manual construction/curation.

The pilot renderer must filter line features to OSM `highway` features. It must not reinterpret every line in a mixed pilot archive (e.g. waterways or boundaries) as a road.

## Parcel / plot geometry

A land parcel is a cadastral or independently verified ground polygon, not the footprint of a building and not a guessed rectangle between roads. The current OSM extract does not contain a reliable citywide cadastral parcel layer. Therefore no synthetic parcel boundaries are drawn.

The future `land_parcels` vector layer must be sourced from one of:
1. an authoritative cadastral/municipal parcel dataset with permission to use it; or
2. manual digitization against sufficiently recent, georeferenced aerial imagery, with each feature marked as interpreted/unverified until checked.

Each parcel feature should carry:
- stable `parcel_id` (not an OSM ID);
- polygon geometry in WGS84 for the map pipeline;
- source type and source reference;
- capture/verification date;
- confidence/status (e.g. `surveyed`, `imagery_digitized_unverified`, `needs_review`);
- optional parcel number only if legally/publicly shareable.

Parcel boundaries must be separate from buildings. Later, each manually constructed building object will reference one parcel ID and retain its own footprint, orientation, dimensions, and source evidence. Do not infer parcel shape, area, frontage, setbacks, or building placement from nearby building footprints.

### National archive scale: useful lead, not local coverage proof

A recent public report quoting the head of the National Cartographic Center states that the NCC archive contains more than six million aerial images from different periods. This materially strengthens the case for asking NCC to search its archive for Shahrud, including historical flights, rather than assuming the absence of an OpenAerialMap match means no aerial photographs exist. It does **not** establish that any of those frames cover Shahrud, are digitized/indexed in Rasa, meet the project's required GSD/positional accuracy, or may be used for commercial derivative vectorization. Those points still require an actual frame/flight record and written terms. Reference: https://www.tasnimnews.ir/fa/news/1405/03/27/3619661/

The first enquiry should therefore request a historical-coverage search for the full Shahrud AOI and ask NCC to return available flight years, flight-line and photo identifiers, image scale/GSD, footprint, orthorectification/georeferencing status, price, delivery format, and explicit commercial derivative-use permission. Do not equate archive-wide image count with local availability.

### Current portal and ordering observations (checked 19 December 2026)

- The Rasa portal URL `https://iransdi.ncc.gov.ir/layersf/rasa` currently responds with a Geoportal shell showing search facets for category, time range, geographic extent and metadata text. A text-only page fetch does not expose the map's layer catalogue or prove any Shahrud coverage; the map/client-side service still needs an interactive session.
- The NCC e-shop link from the Rasa guide resolves to `https://eshop.ncc.gov.ir/login`. Its public login page offers account registration and government SSO. At the time checked, it displayed a notice that order preparation/delivery would be delayed by one week because of holidays. This is an operational notice, not an image-availability statement.
- The third-party page hosting the NCC product-service table currently lists it as a paid item (270,000 IRR). Do not buy that reseller file as a prerequisite. Prefer a service list or metadata supplied directly by NCC; the reseller page is not the authoritative source.
- The Rasa guide explicitly describes querying product-index layers by map navigation, geographic name, bounding box, or a single-feature polygon upload. It says product details can include aerial-photo number, flight line and project/flight name or number. This is the exact metadata needed to make an NCC enquiry.
- The portal can also be connected to Google Earth as a WMS overlay according to the guide. That is a way to display NCC's own index/service in Google Earth; it does not grant permission to scrape Google Earth imagery or use Google imagery as the digitizing source.

Current status remains: no product record or flight identifier for Shahrud has yet been extracted, and no source imagery has been obtained. Next step is to interact with Rasa's map and activate aerial-photo index layers over the Shahrud AOI, then record the product identifiers before any order is considered.

## NCC Rasa index: verified role and next check

The public documentation for NCC's Rasa catalogue says the service exposes digital product indexes/footprints and product metadata as map services. The user can navigate to an AOI, switch product-index layers on/off, and identify which NCC products may exist there. It separately instructs users to place an order for the actual aerial photograph or map after identifying the product. The guide states that the old `rasa.ncc.org.ir` address moved to `https://iransdi.ncc.gov.ir/layersf/rasa`.

Important distinction:
- Rasa is a catalogue/index discovery route, not proof that the full-resolution aerial image itself is a free downloadable raster.
- A visible footprint/index tile is not the imagery and must not be used as if it were the source photograph.
- Product existence, Shahrud coverage, image date, GSD, positional accuracy, price, delivery format and commercial derivative rights all remain unverified until the NCC product record and written terms are obtained.
- Do not purchase the third-party reseller's paid URL spreadsheet just to discover services; prefer the official Rasa portal and official NCC ordering channel.
- The existing automated NCC probe already tests `/layersf/rasa`, WMS, WMTS and WFS capability endpoints. Its previous run did not confirm an accessible imagery catalogue, so a manual portal inspection or an official service URL is still needed.

Next operational path: use the Rasa portal's AOI/product-index view for Shahrud; if an aerial-photo index intersects the city, record its product/flight identifiers and request the official metadata and licensing/price quote from NCC. Only after written confirmation of commercial derivative-vector rights can the imagery enter the digitization pipeline.

## Google Earth / Google Maps imagery policy for this project

Reviewed 19 December 2026 against Google's published Geo Guidelines and Maps Platform policies.

Google Earth is useful for a person to visually inspect the city, but it is not an acceptable production source for this commercial map's road digitization workflow:

- Google says Google Earth imagery may not be used on the web or in apps for commercial/promotional purposes; the permitted handful of static exports is limited to non-commercial uses and requires visible attribution.
- Google Maps Platform terms prohibit exporting, scraping, bulk-downloading, storing, or redistributing imagery outside the services.
- Google explicitly prohibits tracing or digitizing roads and other features from satellite imagery for derived datasets under the Maps Platform restrictions.
- Therefore, do not download Google Earth tiles, use unofficial tile endpoints, automate screenshots, remove attribution, trace roads from Google imagery, or publish Google imagery as this application's background layer.
- A separate written commercial license or agreement directly authorizing the exact intended use would need legal review before any exception is considered.

Official policy references:
- https://about.google/brand-resource-center/products-and-services/geo-guidelines/
- https://developers.google.com/maps/faq
- https://cloud.google.com/terms/maps-platform/eea

### Accepted workflow for a lawful aerial base

1. Obtain an orthorectified aerial/satellite image from a provider that explicitly permits commercial use and derivative vector digitization.
2. Require the provider to confirm the Shahrud AOI footprint, acquisition date, GSD, horizontal accuracy/CRS, image delivery format, attribution, and rights to publish derived road vectors in a commercial web application.
3. Keep the original imagery private for editing/QA unless the license separately allows public redistribution.
4. Georeference the source correctly, inspect it in GIS, and digitize carriageway edges, sidewalks, curbs, medians, markings and grade-separated structures as separate layers.
5. Record source ID, license, acquisition date, GSD and editor in the dataset metadata. Do not mix estimated OSM widths with image-digitized measurements without explicit provenance.

Until such a source is approved, retain the current OSM-derived road network as a clearly labeled provisional base. Do not claim that its widths, sidewalks, curbs or markings were measured from aerial imagery.

## Aerial-imagery sourcing status — 19 December 2026

No source has yet been confirmed as a licensed, georeferenced, street-detail image covering the Shahrud working extent.

The expanded all-collections STAC scan completed in [workflow run 50483634110](https://github.com/jalotfi4244-creator/shahrud-city-map/actions/runs/50483634110). It returned two records, both Copernicus 30 m DEM tiles; the revised filter correctly excluded both as elevation products. The final report contains zero qualifying visual imagery records for this AOI. This is a result for the queried STAC catalog and extent, not proof that no imagery exists from other providers or archives. Do not digitize production road edges from an unverified screenshot or from a catalog record without inspecting its footprint, capture date, ground sampling distance (GSD), georeferencing/positional accuracy, and derivative-use license.

Publicly documented discovery leads (coverage for Shahrud is unconfirmed):

- Iran's National Cartographic Center (NCC) Rasa product index is described as exposing digital footprints/indexes of available geospatial products through web services. Search the exact Shahrud AOI and inspect product metadata before assuming any aerial frame exists.
- IRANSAR advertises an aerial-imagery archive search from the 1960s to present, with per-result footprint, overlap, nominal resolution, quality and preview. Its own service description warns that coverage and resolution vary by location and date; it is a discovery lead, not proof of Shahrud coverage.
- LAND INFO advertises high-resolution satellite products for Iran, including 30–50 cm-class options, and requests an AOI for archive search. This is a commercial lead; actual Shahrud scene availability, acquisition date, license and price require written confirmation.
- The expanded OpenAerialMap STAC scan searches all collections returned for the project AOI and records image assets, GSD and dates. A positive catalog match is still only a candidate until the asset is accessible, georeferenced, sufficiently detailed, licensed for derivative digitization, and visually inspected.

Useful discovery URLs:
- https://rasa.ncc.gov.ir/
- https://iransar.space/services/aerial-imagery/
- https://landinfo.com/country/iran-topographic-map-data-satellite-imagery/
- https://api.imagery.hotosm.org/stac/search

Minimum acceptance target for street-edge digitization: preferably GSD at or below 0.5 m/pixel, with known acquisition date, suitable positional accuracy, full AOI coverage, and explicit permission for derived vector data. A 0.5–1.5 m image may help with broad road alignment but should not automatically be accepted for curbs, narrow sidewalks or lane markings. These are project screening thresholds, not a claim that any provider currently supplies such imagery for Shahrud.

## Accuracy policy

- Explicit measured width/geometry takes precedence.
- Lane-count-derived width and highway-class widths are cartographic fallbacks only, never surveyed measurements.
- Missing sidewalks, medians, curbs, islands, or trees are not invented.
- If aerial imagery or cadastral geometry is unavailable, mark the area as missing data instead of drawing false precision.
- Store POIs remain excluded from OSM and third-party feeds; stores are manually entered and geolocated by administrators in a separate layer.

## Current data limitation

The latest full-city OSM extraction includes 5,744 road features but only 1 explicit road-width tag, 116 lane-count tags, 15 sidewalk tags, and 2 individually mapped tree points. OSM is consequently a useful network skeleton, not a complete survey of the road edges or parcels. A citywide cadastral/parcel layer is not yet available in the repository.


## Verified street and parcel digitization workflow

This workflow is the required path from a visual reference to map geometry. It does not authorize tracing from an unlicensed or ungeoreferenced image.

### 1. Source acceptance

Before tracing an area, record:
- source provider/owner and exact source identifier or URL;
- image capture date (or explicitly `unknown`);
- license/permission and permitted derivative-use status;
- coordinate reference system and georeferencing method;
- expected positional accuracy, if published;
- operator and processing date.

Reject an image for production tracing if its provenance or permission is unknown. A screenshot without stable ground control is a visual reference only, not a coordinate source.

### 2. Georeferencing and control

- Preserve the original image unchanged and store a separate georeferenced derivative.
- Use at least 4 well-distributed, stable control points for an affine fit; prefer more independent check points that are not used in the fit.
- Avoid temporary features such as parked cars, shadows, construction equipment, and movable street furniture.
- Record the CRS, transformation, residual error/RMSE, control-point coordinates, and independent check-point error.
- Do not publish a traced layer as verified when residuals exceed the project tolerance. The tolerance must be set for the source scale and intended use before digitizing; it must not be retrofitted to make a poor image pass.
- Keep source pixel coordinates and transformed WGS84 geometry traceable to one another.

### 3. Separate feature classes

Digitize separate geometries; do not collapse these into one generic road polygon:
- carriageway/asphalt edge;
- sidewalk edge, with side and continuity recorded;
- curb edge, only when visibly distinguishable;
- median/island boundary, only when its perimeter is visible;
- bridge deck and tunnel portal, only when supported by the source;
- parcel boundary, only when cadastral evidence or a clearly visible boundary supports it.

A road centerline is a navigation/network feature and is not a substitute for either carriageway edge. A fence, wall, roof edge, shadow, or vegetation line must not automatically be treated as a parcel boundary.

### 4. Geometry record and provenance

Every digitized feature must retain:
- stable project feature ID;
- feature class and geometry;
- source ID, source date, and source license/permission reference;
- digitized date and editor;
- georeferencing method and accuracy/error fields;
- status: `draft`, `imagery_digitized_unverified`, `field_checked`, `authoritative`, or `rejected`;
- review note and, where applicable, the independent verification reference.

For parcel polygons, also retain a separate `parcel_id`. Do not store a legal parcel number unless its publication is permitted. Never promote an imagery-interpreted edge to an authoritative cadastral boundary without authoritative evidence.

### 5. Review and publication gates

1. Digitize a small contiguous pilot area; do not start citywide tracing.
2. Run geometry validation: valid polygons, closed rings, no zero-area features, no accidental self-intersections, and no unexplained overlaps/gaps.
3. Compare independent check points and adjacent feature alignment.
4. Review the source image and vector overlay at the same scale.
5. Keep unverified features visibly distinguishable in the editor and out of any layer presented as surveyed/legal.
6. Publish only after a reviewer approves provenance, positional quality, and geometry.

### 6. No-source behavior

If no appropriately licensed, recent, georeferenced imagery or authoritative cadastral data is available for an area, leave that area without detailed edges/parcels and mark it as needing source data. Do not fill gaps by extrapolating neighboring plots, snapping to building footprints, or drawing rectangles between roads.


## NCC historical aerial archive discovery — 2026-12-19

A recent public report quoting the head of the National Cartographic Center (NCC) states that its national archive contains more than six million aerial images spanning from the 1330s SH (1950s) onward. This is a national archive-size statement only; it does not establish that Shahrud is covered in any particular year, that the frames are scanned/georeferenced, or that derivative commercial vectorization is permitted.

Discovery implications:
- Search Rasa/NCC indexes for both current digital aerial products and scanned historical analog frames.
- For every Shahrud match, capture frame/photo number, flight-line identifier, project/flight name or number, acquisition year/date, footprint, scale/GSD, scan availability, georeferencing status, and ordering/product identifier.
- Ask NCC whether an orthorectified/georeferenced product exists, or whether the raw scan and camera/flight metadata can be supplied for independent photogrammetric processing.
- Obtain written terms covering commercial display, digitization of road edges, derived vector publication, redistribution, and attribution before production use.
- Do not infer Shahrud coverage from the national archive total or from third-party summaries of the archive.

A reported archive total is a stronger reason to pursue a targeted NCC archive query, not evidence that a suitable image has already been found. The production map remains unchanged until an exact Shahrud frame/product is identified, its quality and positional accuracy are assessed, and its license is confirmed.


## National aerial archive statement and follow-up — 2026-12-19

A report dated 12 Aban 1405 (3 November 2026) quoting the head of the National Cartographic Center states that NCC's national archive contains more than six million aerial images dating from the 1330s SH onward, and that the organization has more than 70 years of mapping experience. This is a national archive statistic, not evidence of Shahrud-specific coverage, image condition, scan availability, resolution, positional accuracy, or reuse rights.

Follow-up actions:
- In the NCC/Rasa catalog, query the Shahrud AOI across all aerial-photo index layers and record exact frame IDs and flight-line/project metadata.
- Include both recent digital imagery and historical analog frames; ask NCC whether historical negatives/prints have been scanned and whether camera calibration and flight metadata are available.
- IRANSAR publicly describes an archive-discovery workflow with AOI drawing or compatible polygon upload and per-result timeline, footprint, overlap, nominal resolution and preview. Treat this as a discovery/service lead only: no Shahrud match has been confirmed and no coverage, source provenance, price, or derivative-use license is established by the public description.
- Request a sample result and written quote/terms before any paid order. No purchase or paid request is authorized by this documentation.
- Keep production geometry unchanged until a specific Shahrud image/frame has been obtained, visually inspected, georeferenced, checked for positional error, and cleared for derivative vector use.

Sources reviewed:
- Public report quoting NCC head on the national archive: https://s4.soumashop.ir/news/6998889/
- IRANSAR service description: https://iransar.space/
- Rasa usage guide describing spatial index lookup and aerial-photo metadata: https://xkmap.com/NCC_PRODUCT_HELP/


## Archive resolution screening update — 2026-12-19

The currently published IRANSAR archive page describes historical imagery records from the 1960s onward and says that some older high-quality archive material may have nominal resolution around 2 m. It explicitly cautions that resolution and coverage vary by date and location, and that nominal spatial resolution is not positional/cadastral accuracy. No Shahrud-specific footprint, acquisition date, source identity, or license was returned in the public page search.

Project decision:
- Treat any ~2 m historical image as contextual/broad-alignment evidence only until a specific frame is inspected. It is not accepted by default for curb edges, narrow sidewalks, lane markings, or precise asphalt boundaries.
- Continue requesting the actual footprint, date, native scan/GSD, georeferencing status, independent positional accuracy (RMSE/CE90), and derivative-use terms for each candidate.
- A national archive count or a service-wide advertised archive range must never be reported as confirmed coverage of Shahrud.
- The NCC product-index guide indicates aerial-photo index metadata should include photo number, flight line, and flight/project name or number. Those identifiers remain the target for an exact catalog hit.

References reviewed:
- IRANSAR archive page: https://iransar.tech/
- NCC/Rasa index guide (third-party guide): https://xkmap.com/ncc_product_help/
- NCC archive statement reported by Tasnim: https://www.tasnimnews.ir/fa/news/1405/03/27/3619661/


## Historical NCC photo-series search hints — 2026-12-19

A secondary technical FAQ about NCC archive products reports useful archive-series distinctions (these details are not yet independently confirmed against an official NCC catalog):
- Nationwide/coverage analog aerial series reportedly include 1:20,000 photography from the 1340s SH and 1:40,000 photography from the 1370s–1380s SH.
- Older non-coverage/local commissioned photography is reported from 1335 SH, including examples at 1:6,000 and 1:12,500; availability is location-specific and must be checked for Shahrud.
- Digital UltraCam aerial imagery is reported from the early 1390s SH onward for selected urban and non-urban areas.
- The FAQ distinguishes scanned image resolution from a georeferenced/metric image with camera-center header metadata; visual interpretation alone does not provide positional accuracy.

These are search hypotheses, not confirmed Shahrud inventory. When asking NCC, explicitly request a year-by-year index search for Shahrud across (a) 1335–1350 local/commissioned frames, (b) 1340s 1:20,000 coverage, (c) 1370s–1380s 1:40,000 coverage, and (d) 1390s onward digital UltraCam flights. Request scan micron/GSD, frame footprints, flight-line and project IDs, camera calibration/EXIF/header availability, orthorectification status, positional accuracy and derivative-use terms. Do not treat nominal map/photo scale or scan micron as ground sample distance without the flight height and camera/scan metadata.

The official Rasa guide (as reproduced in a secondary technical guide) documents spatial index lookup by map navigation, geographic name, bounding box, or a single-feature polygon upload; it also specifies photo number, flight line, and flight/project name or number as key metadata. The public Rasa web client remains inaccessible to the current text-only inspection, so no Shahrud frame ID has been verified.

Secondary reference reviewed:
- https://xkmap.com/ncc_product_faqs/
- Rasa guide: https://xkmap.com/NCC_PRODUCT_HELP/


## NCC indexed-data SMS point inquiry lead — 2026-12-19

A secondary guide reproducing an NCC SMS inquiry instruction states that sending a decimal longitude#latitude pair to short code 10006318 can query whether indexed NCC map/aerial-photo data exist near that point. It gives the format as longitude first, latitude second (example: 56.771#35.215), and explicitly warns that this checks only indexed records; a formal e-shop request is needed for detailed staff review. The guide links an NCC-hosted PDF as its source, but the live status of the shortcode and service has not been independently confirmed in this session.

For a first Shahrud point-only probe, the project can use the known central AOI reference coordinate 54.963611E, 36.422500N and the message text:

    54.963611#36.422500

Send to 10006318 only after confirming the shortcode is still active and that the user is willing to send the inquiry from their own phone. This is a point query, not a citywide coverage test. A negative reply does not prove that no aerial frames cover other parts of Shahrud. For meaningful citywide coverage, use a polygon/KMZ or a set of well-distributed points and request the flight-line/photo index from NCC.

No SMS was sent by the project, no paid order was placed, and no production map data was changed.

Reference: https://xkmap.com/buy_surveing_map_and_photo/ (section 6 cites NCC-hosted PDF https://www.ncc.gov.ir/images/docs/files/000003/nf00003750-1.pdf).


## Official NCC publication: nationwide aerial-imaging program and GSD lead — 2026-12-19

The National Cartographic Center's own technical journal (issue 121, autumn 1403; hosted on ncc.gov.ir) reports a project defined in winter 1402 for aerial imaging with 20 cm GSD and orthophoto production for 1:25,000 map blocks in cadastral zones 1 and 2, initiated by the National Organization for Registration of Deeds and Properties. This is a credible official lead for asking whether Shahrud intersects any relevant block or later flight plan. It does NOT establish that Shahrud is inside the project footprint, that the imagery is publicly accessible, or that its derivative-use license permits this app.

The same NCC journal (issue 122, winter 1403) states that countrywide aerial photography operations were underway under NCC technical supervision, subject to project specifications and available capacity. This strengthens the case for a targeted inquiry to NCC about Shahrud's actual flight blocks and acquisition dates, rather than assuming there is no recent imagery. It still does not confirm Shahrud coverage.

Inquiry should explicitly ask whether Shahrud (AOI approximately 54.9–55.1E, 36.35–36.5N) is covered by: (1) the 20 cm GSD cadastral/1:25,000 project; (2) any countrywide aerial-imaging blocks; and (3) archived historic flights. Request block boundaries, acquisition dates, orthophoto availability, positional accuracy, access price, and written permission for derivative vector digitization/commercial app use.

Sources: NCC technical journal issue 121, https://ncc.gov.ir/uploads/1/2025/Jul/07/ (PDF indexed as issue 121, autumn 1403; search result excerpt); NCC technical journal issue 122, https://ncc.gov.ir/uploads/1/2025/Jul/07/ (PDF indexed as issue 122, winter 1403).


## Rasa search procedure clarified — 2026-12-19

The accessible Rasa user guide describes three ways to query the NCC product index: navigate/zoom on the map, enter a geographic bounding rectangle, or upload a single-feature polygon (2D polygon without Z). It says the index is exposed as web map services and that product details for aerial photographs include photo number, flight line, and project/flight name or number. This confirms a practical index-search workflow, but the guide is secondary documentation and does not provide verified current service endpoints or prove any Shahrud coverage. Source: https://xkmap.com/NCC_PRODUCT_HELP/ (crawled 2026-12-19).

Use the existing project AOI bounding rectangle as the first Rasa query: west=54.9, south=36.35, east=55.1, north=36.5 (WGS84). If Rasa supports polygon upload, use a single closed 2D polygon with corners in this order: (54.9,36.35), (55.1,36.35), (55.1,36.5), (54.9,36.5), (54.9,36.35). This is only the rectangular search envelope, not a city boundary. Record each returned product's footprint, product type, year/date, photo number, flight line, project ID, scale/GSD, and order/license terms. Do not treat index footprints as image pixels or assume that a listed product is downloadable without ordering.

Correction to the preceding GSD lead: search snippets surfaced a 20 cm GSD project reference associated with NCC journal material, but the fetched issue-122 PDF did not contain the searched phrase and the exact issue/page supporting that statement was not verified. Therefore the 20 cm GSD project is retained only as an unverified inquiry lead, not as a confirmed official fact or evidence of Shahrud coverage. Before citing it as established, locate the exact NCC issue and page or obtain direct confirmation from NCC.

No production map data changed. No imagery has been downloaded or licensed.


## Reusable Rasa search geometry — 2026-12-19

Added `data/queries/shahrud-rasa-search-envelope.geojson`, a WGS84 GeoJSON FeatureCollection containing the project's approximate rectangular search envelope (54.9–55.1E, 36.35–36.5N). Its properties explicitly mark it as a search envelope, not an official municipal boundary, and imagery coverage as unverified. It is a reusable GIS input for preparing an AOI query; the current Rasa guide confirms polygon-based search in general but does not confirm that the live portal accepts GeoJSON specifically. If the portal rejects GeoJSON, convert this geometry to its accepted upload format (for example, a single-feature KML or zipped shapefile) without changing the coordinates.

The Rasa guide states that its product indexes are exposed as web services and can be queried by coordinates/geographic name; aerial-photo metadata includes photo number, flight line, and project/flight name or number. This remains a secondary guide, not proof of Shahrud coverage. Source: https://xkmap.com/NCC_PRODUCT_HELP/.


## Rasa vector-upload format verified against guide — 2026-12-19

The detailed Rasa guide specifies that its vector-file upload expects a shapefile containing exactly one polygon feature, with no Z dimension, and asks the user to select the appropriate coordinate reference system before choosing the file. Therefore the newly committed GeoJSON is a canonical source geometry for the AOI, but it is NOT itself confirmed as an accepted upload file. Prepare a shapefile bundle (.shp, .shx, .dbf, .prj; optionally .cpg) from the same single polygon and choose the matching geographic CRS (WGS 84 / EPSG:4326) in Rasa. Confirm the portal's accepted packaging convention before upload; the guide describes a shapefile but does not clearly specify ZIP packaging. Source: https://xkmap.com/NCC_PRODUCT_HELP/ (vector-file workflow, figures 13–14).

The guide also warns that activating a layer without immediately seeing an index does not establish that no product exists; the map may need more time to render. For a Shahrud search, inspect the available index layers one or a few at a time, wait for rendering, and record product metadata/footprints rather than concluding absence from a blank initial view. Source: same guide, browser workflow.

No portal upload was performed. No Shahrud product footprint or photo ID has yet been confirmed.


Rasa upload preparation helper:

    python scripts/export-rasa-shapefile.py

The script reads the canonical GeoJSON and writes `data/queries/shahrud-rasa-search-envelope-shapefile.zip` containing a single polygon shapefile and WGS84 .prj. It uses only Python's standard library. The output is a preparation artifact only; it has not been uploaded to Rasa, and the portal's exact ZIP acceptance convention must still be confirmed in the live UI. The generated archive is intentionally not committed as a binary artifact; regenerate it locally when needed.


## NCC urban mapping program — official journal follow-up — 2026-12-19

The NCC's own winter 1403 issue 122 describes a national urban-mapping initiative tied to the 1405 population/housing register census. It says the first phase concerned urban maps required for the 1405 census, that NCC and the Statistical Center of Iran signed an MoU in Mehr 1401, and that some cities were already being mapped using UAV imagery by qualified private-sector consultants under NCC technical supervision. The article says the process was intended to continue through 1405 for remaining cities. This is an official NCC publication, but the cited passage does not name Shahrud or establish that Shahrud is among the covered cities. Source: https://ncc.gov.ir/uploads/1/2025/Jul/07/نشریه%20شماره%20122.pdf (winter 1403, issue 122, printed page 6 / PDF page 7).

New targeted inquiry: ask NCC whether Shahrud is included in the 1405 urban-mapping program or its contractor deliverables; if yes, request the AOI boundary, imagery acquisition date, orthophoto availability, GSD, horizontal accuracy, coordinate reference system, and written permission for derivative road-feature digitization and commercial publication. Also ask the Statistical Center of Iran or Semnan provincial planning/management organization whether Shahrud urban-map procurement has a published scope or deliverable. This is a new official lead, not evidence that Shahrud imagery already exists.

The issue's separate passage about cadastral-zone orthophoto work does not state 20 cm GSD; do not infer a 20 cm resolution from it. No imagery has been obtained or licensed, and no production road geometry has been changed.


## National census urban-map program: 176-city and 350-city milestones — 2026-12-19

A dated report published 24 Mehr 1404, quoting NCC public relations, states that the NCC had completed parcel and census-block maps for 176 cities across 17 provinces in two phases (46 + 130 cities), using updated imagery and producing 1:2,000 three-dimensional urban maps. The report does not enumerate the 17 provinces or the 176 city names, so it does not establish whether Shahrud was included. Source: https://www.tasnimnews.ir/fa/news/1404/07/24/3424432/ (24 Mehr 1404).

A later report dated 12 Aban 1405 quotes the NCC president as saying that 350 new city maps had been prepared and delivered to the Statistical Center of Iran for the 1405 register-based census. It also mentions the NCC's national aerial-image archive and renewed operation of its aerial photography aircraft. This is a nationwide milestone, not a city-level inventory; it does not identify Shahrud or confirm public availability, imagery resolution, or derivative/commercial licensing. Source: https://www.tasnimnews.ir/fa/news/1405/08/12/3739450/ (12 Aban 1405).

Actionable inquiry is now more specific: request from NCC and the Statistical Center the city-name list and delivery index for both the 176-city phases and the later 350-city set; explicitly ask for Shahrud and Shahroud urban boundary coverage, product/delivery identifier, imagery acquisition date, orthophoto or 1:2,000 vector map availability, GSD, horizontal accuracy, CRS, update status, price, and written derivative-use/commercial publication terms. If Shahrud is present, ask whether the road/transportation layer can be supplied separately from parcel/building layers. Do not assume that census parcel maps or 3D city maps are licensed for this independent commercial map project.

No Shahrud coverage record has yet been confirmed, no data has been acquired, and production road geometry remains unchanged.


## Distinguish census urban maps from a road-network dataset — 2026-12-19

Recent NCC statements say 350 new city maps were prepared and delivered to the Statistical Center of Iran for the 1405 register-based census. The NCC statement also reports an archive of more than six million aerial images and 25,000 spatial layers shared by 600 agencies. These are institutional/national totals; the announcement does not publish the 350-city list, identify Shahrud, expose the map contents, or grant access/licensing to this independent project. Sources: Tasnim report quoting NCC, 12 Aban 1405, https://www.tasnimnews.ir/fa/news/1405/08/12/3739450/ ; IRIB/CCTV syndicated report, https://wona.ir/news/29mv69oxs0/ .

The earlier 176-city project was described as updated 1:2,000 three-dimensional urban maps for parcel and census-block mapping, produced in two phases (46 and 130 cities) across 17 provinces with private surveying consultants under NCC supervision. This is not proof of a road-centerline or road-surface deliverable. Source: Tasnim report quoting NCC public relations, 24 Mehr 1404, https://www.tasnimnews.ir/fa/news/1404/07/24/3424432/ .

For the Shahrud inquiry, explicitly distinguish the deliverables and request them separately:
1. city list / city code and whether Shahrud is included in either the 176-city phases or the later 350-city delivery;
2. orthophoto or original aerial imagery, acquisition date, GSD, horizontal accuracy, CRS and coverage boundary;
3. vector road/transportation layer, including road edges or centerlines, road class, width, carriageway separation, medians, bridges, tunnels and grade separation if captured;
4. source scale, survey specification, topology/positional QA report and last update date;
5. separate licensing terms for internal inspection, derivative digitization, public display, and commercial app distribution;
6. whether a road-only extract can be licensed without parcel, building, address, or census household data.

Do not assume the 1:2,000 parcel/census mapping contains a fit-for-purpose road layer. If the vector road layer is unavailable or not licensed, request the orthophoto as a separate product. No Shahrud city inclusion or road-layer availability has been verified, no data has been acquired, and production geometry remains unchanged.


## NSDI geoportal road-layer discovery route — 2026-12-19

The current NCC NSDI home page exposes a public "جستجوی داده" route at https://iransdi.ncc.gov.ir/portal. Its accessible page shell provides filters for category, time range, geographic extent, and metadata text, but the web text view does not expose the live result records or interactive map. The portal FAQ describes discovery of spatial layers/services and data download; access and permissions depend on the data custodian. Source: NCC NSDI portal https://iransdi.ncc.gov.ir/ and search page https://iransdi.ncc.gov.ir/portal .

A documented precedent exists: Rasht Municipality's IT/communications office reported that its "شبکه معابر شهر رشت" layer was uploaded to the NCC NSDI geoportal in 1400. This supports checking municipality-originated road-network layers in the NSDI, but it is not evidence that Shahrud has published an equivalent layer. Source: https://nabzkhabar.ir/تبادل-اطلاعات-شهری/ (16 Mehr 1400).

Targeted Shahrud searches across indexed web results did not surface a public Shahrud road-network layer or a city-specific record from the 350-city census map set. This is a search limitation, not proof of absence: the NSDI result list is dynamically rendered and must be searched in its interactive interface or confirmed with the data custodian.

Next data-discovery sequence:
1. In NSDI data search, use geographic extent around Shahrud (the project's search envelope), and search metadata terms "شبکه معابر", "معابر", "راه", "خیابان", "حمل و نقل", plus "شاهرود" and "استان سمنان".
2. Repeat by custodian: شهرداری شاهرود, اداره کل راه و شهرسازی استان سمنان, اداره کل نقشه‌برداری استان/سازمان نقشه‌برداری, and مرکز آمار ایران.
3. For each result, record layer title, custodian, metadata date, footprint, service type (WMS/WMTS/WFS/Feature API/download), CRS, scale/GSD, update date, access restrictions, and reuse license.
4. Only use vector features or orthophotos after confirming geometry suitability and written derivative/public-commercial use permission. A display-only WMS is not equivalent to a downloadable/licensable vector dataset.

No live Shahrud layer record was confirmed, no data was downloaded, and production geometry remains unchanged.


## Correction: distinguish the 357-city master plan from later delivery milestones — 2026-12-19

The NCC technical journal issue 122 (Winter 1403), in its article on the comprehensive production/revision plan for large-scale urban maps, describes an initial plan targeting **357 cities** that lacked maps or had outdated maps. It says the plan was developed in 1399–1400, a first official resolution was adopted at the 121st Supreme Council of Surveying meeting on 29 Khordad 1400, and a memorandum with the Statistical Center was signed in Mehr 1401 for urban maps needed for the 1405 register-based census. The same article says some city maps were being produced from UAV imagery by qualified private consultants under NCC technical supervision, with the remaining cities' process expected to continue through 1405. Source: NCC journal issue 122, pp. 6 onward, https://ncc.gov.ir/uploads/1/2025/Jul/07/نشریه%20شماره%20122.pdf .

This 357-city master-plan target is not interchangeable with later public reports of 176 completed/delivered cities or 350 newly prepared maps. The figures may refer to different scopes, phases, reporting dates, or deliverables. Do not infer Shahrud inclusion from any aggregate count. Request the official city lists and delivery registers for each separately:
- 357-city master plan: original target list, province, project phase, consultant, completion status.
- 176-city report: phase 1 (46) and phase 2 (130), full city list and product type.
- 350-city report: full list, delivery date and product type sent to Statistical Center.

The NCC journal also notes that the program used UAV aerial photography for some urban mapping and private-sector survey consultants under NCC technical supervision. It does not disclose that Shahrud was one of those cities, nor does it establish that a road-only vector layer or reusable orthophoto is publicly accessible.

The journal provides a distinct public link for the National Country Divisions Database at https://iransdi.ncc.gov.ir/layersf/irdv; this is administrative boundaries/place division data, not a road-network dataset. Do not mistake it for the required road layer.

No Shahrud inclusion in the 357/176/350 lists has been verified, no map product has been obtained, and production geometry remains unchanged.
