#!/usr/bin/env python3
"""Render Shahrud's actual street network as one filled, self-contained SVG map."""
import json, math, sys
from pathlib import Path
from collections import Counter
from shapely.geometry import shape, Polygon, MultiPolygon, LineString, MultiLineString, GeometryCollection, box
from shapely.ops import transform, unary_union
from pyproj import Transformer

SRC = Path(sys.argv[1] if len(sys.argv)>1 else "input")
OUT = Path(sys.argv[2] if len(sys.argv)>2 else "output/shahrud-city-base.svg")
W, PAD = 6000, 100
TO_METERS = Transformer.from_crs("EPSG:4326", "EPSG:32640", always_xy=True).transform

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
    wide_road_polys=[]; marking_lines=[]; furnishing_lines=[]; roundabout_parts=[]
    for f in roads_fc["features"]:
        p=f.get("properties") or {}; hw=p.get("highway")
        if not hw or hw in {"traffic_signals","crossing","bus_stop","speed_camera","motorway_junction","turning_circle"}: continue
        geom=f.get("geometry")
        if not geom: continue
        g=transform(TO_METERS,shape(geom))
        if not g.intersects(boundary): continue
        is_roundabout = p.get("junction") == "roundabout" or p.get("highway") == "mini_roundabout"
        if is_roundabout:
            roundabout_parts.extend(lineal(g.intersection(boundary)))
        # Slight cartographic emphasis keeps local streets visibly paved at normal
        # overview zoom while retaining the relative hierarchy between road classes.
        width=width_m(p)*1.5
        for ln in lineal(g.intersection(boundary)):
            if ln.length<2: continue
            ln=ln.simplify(1.0,preserve_topology=False)
            surf=ln.buffer(width/2, cap_style=1, join_style=1).intersection(boundary)
            if not surf.is_empty:
                road_polys.append(surf); road_classes[hw]+=1
                # Only long, genuinely broad arterial streets receive markings,
                # sidewalks, trees and lamps. Residential/service alleys stay plain.
                broad = (not is_roundabout and hw in {"trunk","primary","secondary","tertiary"}
                         and width >= 13.0 and ln.length >= 120)
                if broad:
                    wide_road_polys.append(surf)
                    furnishing_lines.append((ln,width))
                    if hw in {"trunk","primary","secondary"}:
                        marking_lines.append((ln,width))
                if p.get("bridge") not in (None,"no","false","0"): bridge_polys.append(surf)
                if p.get("tunnel") not in (None,"no","false","0"): tunnel_polys.append(surf)
    if not road_polys: raise RuntimeError("No roads intersect the validated Shahrud boundary")
    asphalt=unary_union(road_polys).buffer(0)
    # Keep ordinary alleys free of added sidewalk/curb furniture; build these
    # treatments only around qualifying wide arterial surfaces.
    wide_asphalt=unary_union(wide_road_polys).buffer(0) if wide_road_polys else GeometryCollection()
    sidewalk=wide_asphalt.buffer(4.2,join_style=1).difference(wide_asphalt).intersection(boundary)
    curb=wide_asphalt.buffer(1.15,join_style=1).difference(wide_asphalt).intersection(boundary)
    roundabout_exclusion=(unary_union(roundabout_parts).buffer(18) if roundabout_parts else GeometryCollection())
    blocks=[]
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
    chunks=[]
    def add(g,fill,stroke="none",sw=0,opacity=1,extra=""):
        d=path_d(g,project)
        if d: chunks.append(f'<path d="{d}" fill="{fill}" fill-rule="evenodd" stroke="{stroke}" stroke-width="{sw}" opacity="{opacity}" {extra}/>')
    chunks.append(f'<path d="{path_d(boundary,project)}" fill="#e7e4d7" fill-rule="evenodd"/>')
    for b in blocks: add(b,"#f0ede2","#ddd8ca",0.9)
    add(green,"#a8c59a"); add(water,"#8dbbc5")
    add(sidewalk,"#c4c0b3"); add(curb,"#eee9d9"); add(asphalt,"#596365")
    if bridge_polys: add(unary_union(bridge_polys),"#4c5659","#d4cbb8",1.3)
    if tunnel_polys: add(unary_union(tunnel_polys),"#41494b")

    # Sparse center dashes on long arterial roads only; never on local streets,
    # alleys or the roundabout geometry itself.
    for ln,width in marking_lines:
        clean=ln.difference(roundabout_exclusion).intersection(boundary) if not roundabout_exclusion.is_empty else ln
        for seg in lineal(clean):
            if seg.length < 90: continue
            pts=[project(x,y) for x,y in seg.coords]
            d="M"+" L".join(f"{x:.1f},{y:.1f}" for x,y in pts)
            chunks.append(f'<path d="{d}" fill="none" stroke="#f5f0d9" stroke-width="2.4" stroke-dasharray="22 18" opacity="0.92"/>')

    # 2.5D roadside objects: offset planting beds, layered tree crowns and
    # slim streetlight poles with cast shadows. They sit only on wide arterials.
    def screen_xy(x,y):
        sx,sy=project(x,y); return sx,sy
    tree_count=0; lamp_count=0
    roundabout_guard=roundabout_exclusion.buffer(2) if not roundabout_exclusion.is_empty else roundabout_exclusion
    from shapely.geometry import Point
    for ln,width in furnishing_lines:
        for side in (-1,1):
            step=30.0
            dist=18.0
            while dist < ln.length-12:
                p0=ln.interpolate(max(0,dist-1.5)); p1=ln.interpolate(min(ln.length,dist+1.5)); q=ln.interpolate(dist)
                dx,dy=p1.x-p0.x,p1.y-p0.y; norm=math.hypot(dx,dy)
                if norm:
                    nx,ny=-dy/norm,dx/norm
                    tx=q.x+nx*side*(width/2+6.0); ty=q.y+ny*side*(width/2+6.0)
                    pt=Point(tx,ty)
                    if boundary.contains(pt) and not roundabout_guard.intersects(pt):
                        sx,sy=screen_xy(tx,ty); r=9.0
                        chunks.append(f'<g class="tree-2-5d" transform="translate({sx:.1f} {sy:.1f})"><ellipse cx="2" cy="5" rx="{r+3}" ry="{r*.62:.1f}" fill="#34463a" opacity=".22"/><ellipse cx="0" cy="1" rx="{r+1}" ry="{r*.72:.1f}" fill="#6e986c" stroke="#426b4d" stroke-width="1.5"/><ellipse cx="-2" cy="-2" rx="{r*.68:.1f}" ry="{r*.58:.1f}" fill="#91b985"/><circle cx="2" cy="-3" r="{r*.34:.1f}" fill="#b1c99a"/><circle cx="0" cy="0" r="2.1" fill="#725d43"/></g>')
                        tree_count+=1
                dist+=step
            # Lamps are spaced farther apart and kept on the sidewalk edge.
            dist=34.0
            while dist < ln.length-16:
                p0=ln.interpolate(max(0,dist-1.5)); p1=ln.interpolate(min(ln.length,dist+1.5)); q=ln.interpolate(dist)
                dx,dy=p1.x-p0.x,p1.y-p0.y; norm=math.hypot(dx,dy)
                if norm:
                    nx,ny=-dy/norm,dx/norm
                    tx=q.x+nx*side*(width/2+3.1); ty=q.y+ny*side*(width/2+3.1)
                    pt=__import__('shapely.geometry',fromlist=['Point']).Point(tx,ty)
                    if boundary.contains(pt) and not roundabout_exclusion.buffer(2).intersects(pt):
                        sx,sy=screen_xy(tx,ty)
                        chunks.append(f'<g class="streetlight-2-5d" transform="translate({sx:.1f} {sy:.1f})"><ellipse cx="2" cy="3" rx="4.5" ry="2.2" fill="#30383a" opacity=".25"/><path d="M0 2 L0 -13 M0 -13 L5 -17" stroke="#30383a" stroke-width="2.3" fill="none"/><circle cx="5" cy="-17" r="2.3" fill="#f2d98b" stroke="#665f4c" stroke-width=".8"/><path d="M-1 2 L1 2" stroke="#d7d0bc" stroke-width="1.5"/></g>')
                        lamp_count+=1
                dist+=58.0
    OUT.parent.mkdir(parents=True,exist_ok=True)
    svg=f'''<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" role="img" aria-labelledby="t d">
<title id="t">نقشهٔ هندسی شهر شاهرود</title>
<desc id="d">نقشهٔ وکتوری یکپارچه بر پایهٔ محدودهٔ شهری و هندسهٔ واقعی خیابان‌ها، فضاهای سبز و آبراهه‌های ثبت‌شده. ساختمان‌ها و فروشگاه‌ها عمداً نمایش داده نشده‌اند. عرض معابر فاقد برچسب، برآورد نقشه‌نگاری است. خط‌کشی و مبلمان خیابانی فقط برای شریان‌های عریض و طولانی اعمال شده و کوچه‌ها بدون خط‌کشی هستند.</desc>
<rect width="100%" height="100%" fill="#e7e4d7"/>
<g id="shahrud-city-map" stroke-linejoin="round" stroke-linecap="round">{''.join(chunks)}</g>
<metadata>© OpenStreetMap contributors. City boundary is an OSM candidate relation, not an authoritative cadastral boundary. Unspecified road widths are estimated.</metadata>
</svg>'''
    OUT.write_text(svg,encoding="utf-8")
    print(json.dumps({"svg":str(OUT),"roads_inside_boundary":sum(road_classes.values()),"road_classes":dict(road_classes),"wide_arterial_segments":len(furnishing_lines),"marking_segments":len(marking_lines),"trees":tree_count,"streetlights":lamp_count,"city_blocks":len(blocks),"svg_bytes":OUT.stat().st_size,"viewBox":[W,H]},ensure_ascii=False))
if __name__=="__main__": main()
