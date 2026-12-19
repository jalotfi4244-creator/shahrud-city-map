#!/usr/bin/env python3
"""Probe public Iranian SDI/Rasa and GeoServer catalogue endpoints for aerial imagery indexes."""
import json, re
from pathlib import Path
from urllib.parse import urlparse
import requests

ROOTS = [
    "https://iransdi.ncc.gov.ir",
    "https://iransdi.ir",
    "https://rasa.ncc.gov.ir",
    "https://rasa.ncc.org.ir",
]
PROBES = []
for root in ROOTS:
    PROBES += [
        ("portal", root + "/layersf"),
        ("rasa", root + "/layersf/rasa"),
        ("wms", root + "/geoserver/ows?service=WMS&version=1.3.0&request=GetCapabilities"),
        ("wms_alt", root + "/geoserver/wms?service=WMS&version=1.3.0&request=GetCapabilities"),
        ("wmts", root + "/geoserver/gwc/service/wmts?SERVICE=WMTS&REQUEST=GetCapabilities"),
        ("wfs", root + "/geoserver/ows?service=WFS&version=2.0.0&request=GetCapabilities"),
        ("layers_json", root + "/geoserver/rest/layers.json"),
        ("geonode_layers", root + "/api/layers/?limit=100"),
    ]

KEYWORDS = ("aerial", "ortho", "photo", "imagery", "orthophoto", "هوایی", "عکس", "تصویر", "ارتو")
session = requests.Session()
session.headers.update({"User-Agent": "Mozilla/5.0 (compatible; ShahrudMapResearch/2.0)", "Accept": "*/*"})
results, errors, candidates = [], [], []
for kind, url in PROBES:
    try:
        r = session.get(url, timeout=(5, 12), allow_redirects=True)
        body = r.text[:4_000_000]
        hits = [k for k in KEYWORDS if k.lower() in body.lower()]
        entry = {"kind": kind, "url": url, "final_url": r.url, "status_code": r.status_code,
                 "content_type": r.headers.get("content-type", ""), "bytes": len(r.content),
                 "keyword_hits": hits}
        results.append(entry)
        if hits:
            names = re.findall(r"<(?:Name|Title)>([^<]{1,240})</(?:Name|Title)>", body, re.I)
            candidates.append({"kind": kind, "url": r.url, "hits": hits, "layer_names": names[:300],
                               "snippets": [body[max(0, m.start()-160):m.end()+240].replace("\\n", " ")[:500]
                                            for m in list(re.finditer("|".join(map(re.escape, KEYWORDS)), body, re.I))[:30]]})
    except Exception as e:
        errors.append({"kind": kind, "url": url, "error": str(e)[:260]})

report = {"purpose": "Find public aerial-photo/orthophoto indexes or map services for Shahrud",
          "probes": len(PROBES), "successful_http_responses": len(results),
          "responses": results, "imagery_candidates": candidates, "errors": errors,
          "status": "imagery_candidates_found" if candidates else
                    ("endpoints_responded_no_imagery_terms" if results else "all_endpoints_unreachable")}
Path("output").mkdir(exist_ok=True)
Path("output/iran-sdi-imagery-discovery.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
print(json.dumps({"probes": len(PROBES), "responses": len(results), "candidates": len(candidates),
                  "errors": len(errors), "status": report["status"]}, ensure_ascii=False))
for x in results:
    print(x["status_code"], x["kind"], x["final_url"], "hits=" + ",".join(x["keyword_hits"]))
