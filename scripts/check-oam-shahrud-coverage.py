#!/usr/bin/env python3
"""Query OpenAerialMap STAC coverage for the Shahrud working extent."""
import json
import time
from datetime import datetime, timezone
from pathlib import Path

import requests

API = "https://api.imagery.hotosm.org/stac/search"
BBOX = [54.90, 36.35, 55.10, 36.50]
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

payload = {"bbox": BBOX, "limit": LIMIT}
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
    visual = assets.get("visual") or assets.get("image") or next(iter(assets.values()), {})
    records.append({
        "id": item.get("id"),
        "datetime": props.get("datetime") or props.get("start_datetime"),
        "gsd": props.get("gsd") or props.get("eo:gsd"),
        "platform": props.get("platform"),
        "provider": props.get("provider") or props.get("created_by"),
        "license": props.get("license"),
        "asset_keys": sorted(assets.keys()),
        "visual_asset": visual.get("href"),
        "geometry": item.get("geometry"),
    })
records.sort(key=lambda x: x.get("datetime") or "", reverse=True)
report = {
    "generated_at": datetime.now(timezone.utc).isoformat(),
    "catalog": API,
    "bbox_wgs84": BBOX,
    "pages_read": pages,
    "item_count": len(records),
    "items": records,
    "status": "results_found" if records else "no_items_returned",
}
Path("output").mkdir(exist_ok=True)
Path("output/shahrud-oam-coverage.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
print(json.dumps({k: report[k] for k in ("generated_at", "bbox_wgs84", "pages_read", "item_count", "status")}, ensure_ascii=False))
for item in records[:20]:
    print(f"{item['id']} | {item['datetime']} | GSD={item['gsd']} | assets={','.join(item['asset_keys'])}")
if pages >= MAX_PAGES:
    raise SystemExit("Pagination limit reached; report may be incomplete.")
