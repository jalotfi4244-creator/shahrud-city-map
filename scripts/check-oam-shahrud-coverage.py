#!/usr/bin/env python3
"""Query visual aerial/satellite imagery coverage for the Shahrud working extent."""
import json
import time
from datetime import datetime, timezone
from pathlib import Path

import requests

API = "https://api.imagery.hotosm.org/stac/search"
BBOX = [54.90, 36.35, 55.10, 36.50]
COLLECTIONS = ["openaerialmap", "maxar-opendata", "vantor-opendata"]
LIMIT = 100
MAX_PAGES = 100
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


payload = {"bbox": BBOX, "collections": COLLECTIONS, "limit": LIMIT}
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
for item in items:
    props = item.get("properties") or {}
    assets = item.get("assets") or {}
    visual = assets.get("visual")
    # DEMs and metadata-only records are not usable road-tracing imagery.
    if not visual or not visual.get("href"):
        continue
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
        "visual_asset": visual.get("href"),
        "thumbnail": (assets.get("thumbnail") or {}).get("href"),
        "geometry": item.get("geometry"),
    })
records.sort(key=lambda x: (x.get("gsd") is None, x.get("gsd") or 9999, x.get("datetime") or ""), reverse=False)
report = {
    "generated_at": datetime.now(timezone.utc).isoformat(),
    "catalog": API,
    "collections_searched": COLLECTIONS,
    "bbox_wgs84": BBOX,
    "pages_read": pages,
    "catalog_item_count": len(items),
    "excluded_non_visual_records": len(items) - len(records),
    "item_count": len(records),
    "items": records,
    "status": "imagery_found" if records else "no_visual_imagery_found",
}
Path("output").mkdir(exist_ok=True)
Path("output/shahrud-oam-coverage.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
print(json.dumps({k: report[k] for k in ("generated_at", "collections_searched", "bbox_wgs84", "pages_read", "catalog_item_count", "excluded_non_visual_records", "item_count", "status")}, ensure_ascii=False))
for item in records[:30]:
    print(f"{item['id']} | {item['collection']} | {item['datetime']} | GSD={item['gsd']} | {item['detail_class']}")
if pages >= MAX_PAGES:
    raise SystemExit("Pagination limit reached; report may be incomplete.")
