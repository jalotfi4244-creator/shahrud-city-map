#!/usr/bin/env python3
"""Diagnose public NCC SDI/Rasa catalogue and map-service endpoints."""
import concurrent.futures
import json
import re
import warnings
from pathlib import Path
import requests
from requests.packages.urllib3.exceptions import InsecureRequestWarning

warnings.simplefilter("ignore", InsecureRequestWarning)
ROOTS = ["https://iransdi.ncc.gov.ir", "https://iransdi.ir", "https://rasa.ncc.gov.ir"]
PATHS = [
    ("rasa", "/layersf/rasa"),
    ("portal", "/layersf"),
    ("geoserver_root", "/geoserver"),
    ("wms", "/geoserver/ows?service=WMS&version=1.3.0&request=GetCapabilities"),
    ("wmts", "/geoserver/gwc/service/wmts?SERVICE=WMTS&REQUEST=GetCapabilities"),
    ("wfs", "/geoserver/ows?service=WFS&version=2.0.0&request=GetCapabilities"),
    ("arcgis_rest", "/arcgis/rest/services?f=pjson"),
]
URLS = [(kind, root + path) for root in ROOTS for kind, path in PATHS]
# The legacy iransdi.ir certificate was reported expired. Probe HTTP only as a
# diagnostic and never use this insecure route as a production map source.
URLS += [("legacy_http_rasa", "http://iransdi.ir/layersf/rasa"),
         ("legacy_http_geoserver", "http://iransdi.ir/geoserver")]
# A third-party GIS audit identified this exact February 2026 Wayback capture
# of the NCC Geoportal viewer. Probe it as historical evidence only; never use
# archived content as a live tile source.
URLS += [("archived_geoportal_viewer",
          "https://web.archive.org/web/20260211065345/https%3A/iransdi.ncc.gov.ir/layersf/irdv")]
KEYWORDS = ("aerial", "ortho", "photo", "imagery", "orthophoto", "هوایی", "عکس", "تصویر", "ارتو")

def probe(job):
    kind, url = job
    result = {"kind": kind, "url": url}
    for verify in (True, False):
        try:
            r = requests.get(url, timeout=(8, 18), allow_redirects=True,
                             headers={"User-Agent": "Mozilla/5.0 ShahrudMapResearch/3.0",
                                      "Accept": "text/html,application/json,application/xml,*/*"},
                             verify=verify)
            body = r.text[:2_000_000]
            hits = [k for k in KEYWORDS if k.lower() in body.lower()]
            names = re.findall(r"<(?:Name|Title)>([^<]{1,240})</(?:Name|Title)>", body, re.I)
            result.update({"status_code": r.status_code, "final_url": r.url,
                           "content_type": r.headers.get("content-type", ""),
                           "bytes": len(r.content), "tls_verified": verify,
                           "keyword_hits": hits, "layer_names": names[:250]})
            if hits or names:
                result["snippets"] = [body[max(0,m.start()-120):m.end()+220].replace("\\n"," ")[:450]
                                      for m in list(re.finditer("|".join(map(re.escape, KEYWORDS)), body, re.I))[:20]]
            return result
        except requests.exceptions.SSLError as e:
            result["tls_error"] = str(e)[:260]
            if not verify:
                result["error"] = str(e)[:260]
                return result
        except requests.RequestException as e:
            result["error"] = str(e)[:260]
            return result
    return result

with concurrent.futures.ThreadPoolExecutor(max_workers=10) as pool:
    results = list(pool.map(probe, URLS))
responses = [x for x in results if "status_code" in x]
# A gateway/error page must never be treated as a layer catalogue just because
# its HTML contains a generic <Title> such as "502 - Bad Gateway".
def is_real_catalog_response(item):
    if not (200 <= item.get("status_code", 0) < 300):
        return False
    content_type = item.get("content_type", "").lower()
    if "text/html" in content_type:
        return False
    names = [n for n in item.get("layer_names", [])
             if n.strip().lower() not in {"502 - bad gateway", "404 not found",
                                          "403 forbidden", "service unavailable"}]
    return ("xml" in content_type or "json" in content_type) and bool(
        item.get("keyword_hits") or names)
candidates = [x for x in responses if is_real_catalog_response(x)]
report = {"purpose": "Find public aerial imagery indexes/services for Shahrud",
          "probes": len(URLS), "successful_http_responses": len(responses),
          "imagery_candidates": candidates, "responses": responses,
          "errors": [x for x in results if "status_code" not in x],
          "status": "imagery_candidates_found" if candidates else
                    ("endpoints_responded_no_verified_imagery_catalogue" if responses else "all_endpoints_unreachable")}
Path("output").mkdir(exist_ok=True)
Path("output/iran-sdi-imagery-discovery.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
print(json.dumps({"probes":len(URLS),"responses":len(responses),"candidates":len(candidates),
                  "errors":len(report["errors"]),"status":report["status"]}, ensure_ascii=False))
for x in responses:
    print(x["status_code"], x["kind"], x["final_url"], "tls_verified="+str(x["tls_verified"]),
          "hits="+",".join(x["keyword_hits"]), "names="+str(len(x.get("layer_names",[]))))
