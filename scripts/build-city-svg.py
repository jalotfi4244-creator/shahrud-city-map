#!/usr/bin/env python3
"""Render Shahrud's actual street network as one filled, self-contained SVG map."""
import json, math, sys
from pathlib import Path
from collections import Counter
from shapely.geometry import shape, Polygon, MultiPolygon, LineString, MultiLineString, GeometryCollection, box
from shapely.ops import transform, unary_union, polygonize
from pyproj import Transformer

SRC = Path(sys.argv[1] if len(sys.argv)>1 else "input")
OUT = Path(sys.argv[2] if len(sys.argv)>2 else "output/shahrud-city-base.svg")
W, PAD = 6000, 100
TO_METERS = Transformer.from_crs("EPSG:4326", "EPSG:32640", always_xy=True).transform
TO_GEO = Transformer.from_crs("EPSG:32640", "EPSG:4326", always_xy=True).transform

def load(name):
    with open(SRC/name, encoding="utf-8") as f: return json.load(f)
def polygonal(g):
    if g.is_empty: return []
    if g.geom_type == "Polygon": return [g]
    if g.geom_type in ("MultiPolygon","GeometryCollection"):
        return [p for x in g.geoms for p in polygonal(x)]
    return []
def lineal(g):
    if g.is_empty: return []
    if g.geom_type in ("LineString","LinearRing"): return [LineString(g)]
    if g.geom_type in ("MultiLineString","GeometryCollection"):
        return [l for x in g.geoms for l in lineal(x)]
    return []
def esc(s): return str(s).replace("&","&amp;").replace("<","&lt;").replace('"',"&quot;")
def width_m(p):
    for k in ("width:carriageway","width"):
        try:
            v=float(str(p.get(k,"")).replace("m","").strip())
            if 2 <= v <= 45: return v
        except: pass
    try:
        n=float(p.get("lanes",0))
        if 0 < n <= 12: return max(3.5,n*3.25)
    except: pass
    return {"motorway":22,"trunk":18,"primary":15,"secondary":12,
      "tertiary":9,"unclassified":7.5,"residential":6.5,
      "living_street":5.5,"service":4.5,"track":3.5,
      "pedestrian":4,"footway":2.2,"path":1.8,"cycleway":2.4,
      "steps":1.8,"construction":6}.get(p.get("highway"),5)

def path_d(poly, project, simplify=0.8):
    g=poly.simplify(simplify,preserve_topology=True)
    rings=[]
    for p in polygonal(g):
        for ring in [p.exterior,*p.interiors]:
            pts=[project(x,y) for x,y in ring.coords]
            if len(pts)<4: continue
            rings.append("M"+" ".join((f"{x:.1f},{y:.1f}" if i==0 else f"L{x:.1f},{y:.1f}") for i,(x,y) in enumerate(pts))+"Z")
    return " ".join(rings)

def main():
    boundary_fc=load("shahrud-city-boundary-candidate.geojson")
    boundary=unary_union([transform(TO_METERS,shape(f["geometry"])) for f in boundary_fc["features"]])
    roads_fc=load("shahrud-roads.geojson")
    road_polys=[]; road_classes=Counter(); bridge_polys=[]; tunnel_polys=[]
    for f in roads_fc["features"]:
        p=f.get("properties") or {}; hw=p.get("highway")
        if not hw or hw in {"traffic_signals","crossing","bus_stop","speed_camera","motorway_junction","turning_circle"}: continue
        geom=f.get("geometry")
        if not geom: continue
        g=transform(TO_METERS,shape(geom))
        if not g.intersects(boundary): continue
        width=width_m(p)
        for ln in lineal(g):
            clipped=ln.intersection(boundary)
            if clipped.is_empty or clipped.length<2: continue
            surf=clipped.buffer(width/2, cap_style=1, join_style=1).intersection(boundary)
            if not surf.is_empty:
                road_polys.append(surf); road_classes[hw]+=1
                if p.get("bridge") not in (None,"no","false","0"): bridge_polys.append(surf)
                if p.get("tunnel") not in (None,"no","false","0"): tunnel_polys.append(surf)
    if not road_polys: raise RuntimeError("No roads intersect the validated Shahrud boundary")
    asphalt=unary_union(road_polys).buffer(0)
    # The sidewalk belt is a continuous, subtle edge around the mapped carriageways.
    sidewalk=asphalt.buffer(2.4,join_style=1).difference(asphalt).intersection(boundary)
    curb=asphalt.buffer(0.75,join_style=1).difference(asphalt).intersection(boundary)
    # Derive urban blocks from the actual street surfaces and city boundary.
    faces=list(polygonize(unary_union([boundary.boundary, asphalt.boundary])))
    blocks=[p for p in faces if p.area>45 and boundary.covers(p.representative_point()) and not asphalt.buffer(0.05).intersects(p.representative_point())]
    # Real mapped parks/open areas and waterways, clipped to city boundary.
    greens=[]
    for f in load("shahrud-green-and-open-space.geojson")["features"]:
        if not f.get("geometry"): continue
        g=transform(TO_METERS,shape(f["geometry"])).intersection(boundary)
        greens += polygonal(g)
    green=unary_union(greens).intersection(boundary) if greens else GeometryCollection()
    waters=[]
    for f in load("shahrud-waterways.geojson")["features"]:
        if not f.get("geometry"): continue
        g=transform(TO_METERS,shape(f["geometry"])).intersection(boundary)
        waters += lineal(g)
    water=unary_union([x.buffer(1.3,cap_style=1) for x in waters]).intersection(boundary) if waters else GeometryCollection()
    minx,miny,maxx,maxy=boundary.bounds
    aspect=(maxx-minx)/(maxy-miny); H=round((W-2*PAD)/aspect+2*PAD)
    scale=min((W-2*PAD)/(maxx-minx),(H-2*PAD)/(maxy-miny))
    def project(x,y): return PAD+(x-minx)*scale, H-PAD-(y-miny)*scale
    # Draw order is intentional: land blocks, parks/water, raised sidewalk rims, curbs, asphalt.
    chunks=[]
    def add(g,fill,stroke="none",sw=0,opacity=1,extra=""):
        d=path_d(g,project)
        if d: chunks.append(f'<path d="{d}" fill="{fill}" fill-rule="evenodd" stroke="{stroke}" stroke-width="{sw}" opacity="{opacity}" {extra}/>')
    chunks.append(f'<path d="{path_d(boundary,project)}" fill="#e7e4d7" fill-rule="evenodd"/>')
    for b in blocks:
        add(b,"#f0ede2","#ddd8ca",0.9)
    add(green,"#a8c59a")
    add(water,"#8dbbc5")
    add(sidewalk,"#c4c0b3")
    add(curb,"#eee9d9")
    add(asphalt,"#596365")
    # Distinguish mapped grade-separated road geometry without inventing structures.
    if bridge_polys: add(unary_union(bridge_polys),"#4c5659","#d4cbb8",1.3)
    if tunnel_polys: add(unary_union(tunnel_polys),"#41494b")
    # Major-road centre markings are generated only for mapped major roads, clipped to city.
    center_lines=[]
    for f in roads_fc["features"]:
        p=f.get("properties") or {}
        if p.get("highway") not in {"trunk","primary","secondary"} or not f.get("geometry"): continue
        g=transform(TO_METERS,shape(f["geometry"]))
        for ln in lineal(g.intersection(boundary)):
            if ln.length>35: center_lines.append(ln)
    for ln in center_lines:
        coords=[project(x,y) for x,y in ln.simplify(1.0).coords]
        d="M"+" L".join(f"{x:.1f},{y:.1f}" for x,y in coords)
        chunks.append(f'<path d="{d}" fill="none" stroke="#e8e1cf" stroke-width="2.1" stroke-dasharray="11 15" stroke-linecap="round" opacity=".8"/>')
    OUT.parent.mkdir(parents=True,exist_ok=True)
    svg=f'''<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" role="img" aria-labelledby="t d">
<title id="t">نقشهٔ هندسی شهر شاهرود</title>
<desc id="d">نقشهٔ وکتوری یکپارچه بر پایهٔ محدودهٔ شهری و هندسهٔ واقعی خیابان‌ها، بلوک‌های شهری، فضاهای سبز و آبراهه‌های ثبت‌شده. ساختمان‌ها و فروشگاه‌ها عمداً نمایش داده نشده‌اند. عرض معابر فاقد برچسب، برآورد نقشه‌نگاری است.</desc>
<rect width="100%" height="100%" fill="#e7e4d7"/>
<g id="shahrud-city-map" stroke-linejoin="round" stroke-linecap="round">{''.join(chunks)}</g>
<metadata>© OpenStreetMap contributors. City boundary is an OSM candidate relation, not an authoritative cadastral boundary. Unspecified road widths are estimated.</metadata>
</svg>'''
    OUT.write_text(svg,encoding="utf-8")
    print(json.dumps({"svg":str(OUT),"roads_inside_boundary":sum(road_classes.values()),"road_classes":dict(road_classes),"city_blocks":len(blocks),"svg_bytes":OUT.stat().st_size,"viewBox":[W,H]},ensure_ascii=False))
if __name__=="__main__": main()
