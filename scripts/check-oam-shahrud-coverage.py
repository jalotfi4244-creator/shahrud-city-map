#!/usr/bin/env python3
"""Query visual aerial/satellite imagery coverage for the Shahrud working extent."""
import json
import time
from datetime import datetime, timezone
from pathlib import Path

import requests

API = "https://api.imagery.hotosm.org/stac/search"
BBOX = [54.90, 36.35, 55.10, 36.50]
# Search every collection intersecting Shahrud, not only previously known providers.
COLLECTIONS = []
LIMIT = 100
MAX_PAGES = 30
session = requests.Session()
session.headers.update({"Accept": "application/geo+json, application/json", "Content-Type": "application/json"})


def request_page(url, method="POST", body=None):
    for attempt in range(4):
        try:
            if method.upper() == "GET":
                response = session.get(url, timeout=45)
            else:
                response = session.post(url, json=body or {}, timeout=45)
            response.raise_for_status()
            return response.json()
        except (requests.RequestException, ValueError):
            if attempt == 3:
                raise
            time.sleep(2 ** attempt)


payload = {"bbox": BBOX, "limit": LIMIT}
if COLLECTIONS:
    payload["collections"] = COLLECTIONS
url, method, body = API, "POST", payload
items, pages = [], 0
while url and pages < MAX_PAGES:
    data = request_page(url, method, body)
    pages += 1
    items.extend(data.get("features", []))
    next_link = next((link for link in data.get("links", []) if link.get("rel") == "next"), None)
    if not next_link:
        break
    url = next_link.get("href")
    method = next_link.get("method", "GET").upper()
    body = next_link.get("body") if method == "POST" else None

records = []
excluded_elevation_records = 0
for item in items:
    props = item.get("properties") or {}
    assets = item.get("assets") or {}
    collection_id = str(item.get("collection") or "").lower()
    item_id = str(item.get("id") or "").lower()
    title = str(props.get("title") or "").lower()
    # GeoTIFF is also used for DEM/DSM/DTM products. Exclude elevation
    # collections and records before considering image MIME types.
    if any(token in " ".join((collection_id, item_id, title)) for token in
           ("dem", "dsm", "dtm", "elevation", "cop-dem")):
        excluded_elevation_records += 1
        continue
    # Providers use different asset keys. Accept actual image media types or
    # image extensions, but never DEMs, metadata, or thumbnail-only assets.
    visual_candidates = []
    for key, asset in assets.items():
        href = asset.get("href", "")
        media_type = str(asset.get("type") or "").lower()
        roles = [str(role).lower() for role in asset.get("roles", [])]
        if key.lower() in ("thumbnail", "overview", "preview"):
            continue
        is_image = media_type.startswith("image/") or any(
            href.lower().split("?")[0].endswith(ext)
            for ext in (".tif", ".tiff", ".jp2", ".jpeg", ".jpg", ".png")
        )
        if is_image and href:
            visual_candidates.append({
                "key": key, "href": href, "media_type": media_type, "roles": roles,
            })
    if not visual_candidates:
        continue
    visual_candidates.sort(key=lambda a: (
        "visual" not in a["roles"] and a["key"].lower() != "visual",
        "thumbnail" in a["key"].lower(),
    ))
    visual = visual_candidates[0]
    gsd = props.get("gsd") or props.get("eo:gsd")
    try:
        gsd_value = float(gsd) if gsd is not None else None
    except (TypeError, ValueError):
        gsd_value = None
    detail_class = (
        "high_detail" if gsd_value is not None and gsd_value <= 0.5 else
        "street_usable" if gsd_value is not None and gsd_value <= 1.5 else
        "coarse_or_unknown"
    )
    records.append({
        "id": item.get("id"),
        "collection": item.get("collection"),
        "title": props.get("title"),
        "datetime": props.get("datetime") or props.get("start_datetime"),
        "gsd": gsd_value,
        "detail_class": detail_class,
        "platform": props.get("platform") or props.get("oam:platform_type"),
        "provider": props.get("provider") or props.get("created_by") or props.get("oam:producer_name"),
        "license": props.get("license"),
        "asset_keys": sorted(assets.keys()),
        "selected_image_asset_key": visual["key"],
        "selected_image_media_type": visual["media_type"],
        "selected_image_roles": visual["roles"],
        "visual_asset": visual["href"],
        "thumbnail": (assets.get("thumbnail") or {}).get("href"),
        "geometry": item.get("geometry"),
    })
records.sort(key=lambda x: (x.get("gsd") is None, x.get("gsd") or 9999, x.get("datetime") or ""), reverse=False)
report = {
    "generated_at": datetime.now(timezone.utc).isoformat(),
    "catalog": API,
    "collections_searched": COLLECTIONS or "all collections returned by STAC",
    "bbox_wgs84": BBOX,
    "pages_read": pages,
    "catalog_item_count": len(items),
    "excluded_non_visual_records": len(items) - len(records) - excluded_elevation_records,
    "excluded_elevation_records": excluded_elevation_records,
    "item_count": len(records),
    "items": records,
    "status": "imagery_found" if records else "no_visual_imagery_found",
    "search_mode": "all_collections",
    "asset_detection": "image media types and geospatial image extensions; thumbnails, non-image assets and DEM/DSM/DTM/elevation records excluded",
}
Path("output").mkdir(exist_ok=True)
Path("output/shahrud-oam-coverage.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
print(json.dumps({k: report[k] for k in ("generated_at", "collections_searched", "bbox_wgs84", "pages_read", "catalog_item_count", "excluded_elevation_records", "excluded_non_visual_records", "item_count", "status")}, ensure_ascii=False))
for item in records[:30]:
    print(f"{item['id']} | {item['collection']} | {item['datetime']} | GSD={item['gsd']} | {item['detail_class']}")
if pages >= MAX_PAGES and next_link:
    raise SystemExit("Pagination limit reached; report may be incomplete.")
