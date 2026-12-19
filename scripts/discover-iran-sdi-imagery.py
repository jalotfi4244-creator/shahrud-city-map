#!/usr/bin/env python3
"""Inspect Iran's national SDI portal for public aerial-photo/orthophoto catalogue services."""
import json, re
from pathlib import Path
from urllib.parse import urljoin, urlparse
import requests

BASES = [
    "https://iransdi.ncc.gov.ir/layersf",
    "https://iransdi.ncc.gov.ir",
    "https://rasa.ncc.gov.ir",
]
KEYWORDS = ("aerial", "ortho", "photo", "imagery", "wms", "wmts", "mapserver",
            "image server", "عکس", "هوایی", "ارتو", "تصویر", "نقشه")
S = requests.Session()
S.headers.update({"User-Agent":"Mozilla/5.0 (compatible; ShahrudMapResearch/1.0)", "Accept":"text/html,application/json,*/*"})
pages, candidates, errors = [], [], []
seen = set()

def relevant(text):
    low = text.lower()
    return [k for k in KEYWORDS if k.lower() in low]

def fetch(url):
    if url in seen or len(seen) >= 80: return
    seen.add(url)
    try:
        r = S.get(url, timeout=30, allow_redirects=True)
        r.raise_for_status()
        body = r.text[:3_000_000]
        hits = relevant(body)
        pages.append({"requested":url,"final_url":r.url,"status":r.status_code,
                      "content_type":r.headers.get("content-type",""),"bytes":len(r.content),
                      "keyword_hits":hits})
        if hits:
            for line in re.findall(r'[^\n]{0,180}(?:' + "|".join(map(re.escape, KEYWORDS)) + r')[^\n]{0,220}', body, re.I):
                candidates.append({"source":r.url,"snippet":re.sub(r"\\s+"," ",line)[:420]})
        if "html" in r.headers.get("content-type","").lower() or "<html" in body[:1000].lower():
            for src in re.findall(r'''(?:src|href)=["']([^"'#]+)["']''', body, re.I):
                u=urljoin(r.url,src)
                p=urlparse(u)
                if p.scheme in ("http","https") and p.netloc.endswith("ncc.gov.ir") and p.path.lower().endswith((".js",".json")):
                    fetch(u)
    except Exception as e:
        errors.append({"url":url,"error":str(e)[:300]})

for u in BASES: fetch(u)
report={"portal":"Iran National SDI / National Cartographic Center","search_targets":BASES,
        "pages_checked":len(pages),"pages":pages,"candidate_snippets":candidates[:250],
        "errors":errors,"status":"potential_service_references_found" if candidates else "no_service_references_found"}
Path("output").mkdir(exist_ok=True)
Path("output/iran-sdi-imagery-discovery.json").write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf-8")
print(json.dumps({"pages_checked":len(pages),"candidate_snippets":len(candidates),"errors":len(errors),"status":report["status"]},ensure_ascii=False))
for p in pages: print(p["status"],p["final_url"],"hits="+",".join(p["keyword_hits"]))
