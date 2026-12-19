#!/usr/bin/env python3
"""Render Shahrud's actual street network as one filled, self-contained SVG map."""
import json, math, sys
from pathlib import Path
from collections import Counter
from shapely.geometry import shape, Polygon, MultiPolygon, LineString, MultiLineString, GeometryCollection, box
from shapely.ops import transform, unary_union
from shapely.affinity import translate as shift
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
    # OSM often maps the two directions of a divided boulevard as separate
    # one-way ways. Their fallback width must be per carriageway, not the
    # full two-way road width, otherwise the planted median disappears.
    if p.get("oneway") in ("yes","1","true"):
        return {"motorway":10.5,"trunk":9.5,"primary":8.5,"secondary":7.5,
          "tertiary":6.5,"unclassified":6.0,"residential":5.5,
          "living_street":4.8,"service":4.2}.get(p.get("highway"),5.5)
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
    road_polys=[]; road_classes=Counter(); bridge_polys=[]; bridge_lines=[]; tunnel_polys=[]
    wide_road_polys=[]; marking_lines=[]; furnishing_lines=[]; arterial_candidates=[]; median_lines=[]; roundabout_parts=[]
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
                broad_threshold = 11.5 if p.get("oneway") in ("yes","1","true") else 16.0
                broad = (not is_roundabout and hw in {"trunk","primary","secondary"}
                         and width >= broad_threshold and ln.length >= 180)
                if broad:
                    wide_road_polys.append(surf)
                    furnishing_lines.append((ln,width))
                    if hw in {"trunk","primary","secondary"}:
                        arterial_candidates.append((ln,width,hw,p.get('name'),p.get('oneway') in ('yes','1','true')))
                    if hw in {"trunk","primary","secondary"}:
                        marking_lines.append((ln,width))
                # Explicitly retain the two named streets that flank the
                # Azadi–Kargar boulevard, even if OSM classifies one segment
                # below the general arterial threshold.
                street_name = str(p.get("name") or "")
                if ("آزادی" in street_name or "کارگر" in street_name) and ln.length >= 80:
                    if not any(existing[0].equals(ln) for existing in arterial_candidates):
                        arterial_candidates.append((ln,width,hw,street_name,p.get("oneway") in ("yes","1","true")))
                if p.get("bridge") not in (None,"no","false","0"):
                    bridge_polys.append(surf)
                    bridge_lines.append((ln,width,hw,p.get("name")))
                if p.get("tunnel") not in (None,"no","false","0"): tunnel_polys.append(surf)
    if not road_polys: raise RuntimeError("No roads intersect the validated Shahrud boundary")

    # A planted boulevard median is inferred only from a pair of distinct,
    # nearly parallel carriageways with a persistent physical gap between them.
    # A single broad road centerline is never treated as a median.
    paired_midlines=[]
    used_pairs=set()
    for i,(a,wa,ha,name_a,oneway_a) in enumerate(arterial_candidates):
        if i in used_pairs or not oneway_a or not name_a or a.length < 80: continue
        for j in range(i+1,len(arterial_candidates)):
            b,wb,hb,name_b,oneway_b=arterial_candidates[j]
            azadi_kargar_pair = (
                ("آزادی" in str(name_a) and "کارگر" in str(name_b)) or
                ("کارگر" in str(name_a) and "آزادی" in str(name_b))
            )
            same_named_pair = (name_b == name_a)
            if j in used_pairs or (not same_named_pair and not azadi_kargar_pair) or b.length < 80: continue
            if azadi_kargar_pair and (not oneway_a or not oneway_b): continue
            ratio=min(a.length,b.length)/max(a.length,b.length)
            if ratio < 0.45: continue
            # Align line direction before sampling corresponding positions.
            if a.interpolate(0).distance(b.interpolate(0)) > a.interpolate(0).distance(b.interpolate(b.length)):
                b=LineString(list(b.coords)[::-1])
            samples=17
            distances=[a.interpolate(a.length*k/(samples-1)).distance(
                       b.interpolate(b.length*k/(samples-1))) for k in range(samples)]
            gap=sum(distances)/len(distances)
            if gap < 8.0 or gap > 30.0: continue
            if sum(1 for d in distances if 6.0 <= d <= 34.0) < 13: continue
            # Reject crossing/merging pairs and roads that only happen to be nearby.
            from shapely.ops import nearest_points
            midcoords=[]
            for k in range(samples):
                pa=a.interpolate(a.length*k/(samples-1))
                pb=b.interpolate(b.length*k/(samples-1))
                midcoords.append(((pa.x+pb.x)/2,(pa.y+pb.y)/2))
            mid=LineString(midcoords).intersection(boundary)
            if mid.is_empty or mid.length < 70: continue
            half_gap=max(1.0,(gap-(wa+wb)/2)/2)
            if half_gap < 1.2: continue
            paired_midlines.append((mid,half_gap))
            used_pairs.update((i,j))
            break
    # User-directed Azadi/Kargar boulevard treatment. OSM does not always
    # encode both carriageways as a matching one-way pair, so ensure a named
    # corridor gets its simple narrow concrete median even when other medians
    # have already been detected elsewhere in the city.
    named_corridors = [
        (ln,width,hw,name)
        for ln,width,hw,name,oneway in arterial_candidates
        if ('آزادی' in str(name) or 'کارگر' in str(name)) and ln.length >= 100
    ]
    for named_ln, named_width, named_hw, named_name in sorted(named_corridors, key=lambda item:item[0].length, reverse=True):
        if not any(named_ln.distance(existing_midline) < 14.0 for existing_midline, _ in paired_midlines):
            paired_midlines.append((named_ln,1.8))
            break
    
    asphalt=unary_union(road_polys).buffer(0)
    # Keep ordinary alleys free of added sidewalk/curb furniture; build these
    # treatments only around qualifying wide arterial surfaces.
    wide_asphalt=unary_union(wide_road_polys).buffer(0) if wide_road_polys else GeometryCollection()
    sidewalk=wide_asphalt.buffer(6.0,join_style=1).difference(wide_asphalt).intersection(boundary)
    curb=wide_asphalt.buffer(1.7,join_style=1).difference(wide_asphalt).intersection(boundary)
    roundabout_exclusion=(unary_union(roundabout_parts).buffer(18) if roundabout_parts else GeometryCollection())
    blocks=[]
    greens=[]
    for f in load("shahrud-green-and-open-space.geojson")["features"]:
        if not f.get("geometry"): continue
        g=transform(TO_METERS,shape(f["geometry"])).intersection(boundary)
        greens += polygonal(g)
    green=unary_union(greens).intersection(boundary) if greens else GeometryCollection()
    # Above-ground seasonal streams are drawn as natural wadis: broad
    # pale gravel/sand banks, a narrower darker riverbed, and a winding
    # blue water thread. Underground qanats are deliberately not surfaced.
    stream_lines=[]
    for f in load("shahrud-waterways.geojson")["features"]:
        if not f.get("geometry"): continue
        props=f.get("properties") or {}
        # Only the mapped stream corridor running alongside Shahrud's
        # Saheli streets: these two connected OSM ways form that local reach.
        # Leave every other stream, qanat and water feature untouched.
        if props.get("@id") not in {162010115,486653309}: continue
        if props.get("waterway") not in {"river","stream"}: continue
        if props.get("location") == "underground" or props.get("tunnel") not in (None,"no","false","0"): continue
        g=transform(TO_METERS,shape(f["geometry"])).intersection(boundary)
        stream_lines += [x.simplify(1.8,preserve_topology=True) for x in lineal(g) if x.length >= 35]
    # Widths are cartographic estimates because these OSM stream ways have no
    # mapped width tags. The channel is intentionally narrow within its bed.
    river_bank=unary_union([x.buffer(22.0,resolution=8,cap_style=1,join_style=1) for x in stream_lines]).intersection(boundary) if stream_lines else GeometryCollection()
    river_bed=unary_union([x.buffer(13.0,resolution=8,cap_style=1,join_style=1) for x in stream_lines]).intersection(boundary) if stream_lines else GeometryCollection()
    water=unary_union([x.buffer(4.8,resolution=8,cap_style=1,join_style=1) for x in stream_lines]).intersection(boundary) if stream_lines else GeometryCollection()
    # Only bridges that actually cross the mapped stream corridor receive
    # the detailed bridge-deck treatment.
    river_crossing_bridges=[]
    for ln,bw,hw,bname in bridge_lines:
        if not river_bank.is_empty and ln.intersects(river_bank):
            river_crossing_bridges.append((ln,bw,hw,bname))
    # Leaflet's imageOverlay is positioned in Web Mercator (EPSG:3857).
    # Build the SVG in that same projection so its roads align exactly with
    # geographic bounds in the interactive app instead of stretching a UTM
    # drawing into a Web-Mercator rectangle.
    TO_WEBMERCATOR = Transformer.from_crs("EPSG:32640", "EPSG:3857", always_xy=True).transform
    TO_WGS84_FROM_WEB = Transformer.from_crs("EPSG:3857", "EPSG:4326", always_xy=True).transform
    minx_utm,miny_utm,maxx_utm,maxy_utm=boundary.bounds
    corners=[TO_WEBMERCATOR(x,y) for x,y in [
        (minx_utm,miny_utm),(minx_utm,maxy_utm),(maxx_utm,miny_utm),(maxx_utm,maxy_utm)
    ]]
    minx=min(p[0] for p in corners); maxx=max(p[0] for p in corners)
    miny=min(p[1] for p in corners); maxy=max(p[1] for p in corners)
    aspect=(maxx-minx)/(maxy-miny); H=round((W-2*PAD)/aspect+2*PAD)
    scale=min((W-2*PAD)/(maxx-minx),(H-2*PAD)/(maxy-miny))
    def project(x,y):
        mx,my=TO_WEBMERCATOR(x,y)
        return PAD+(mx-minx)*scale, H-PAD-(my-miny)*scale
    chunks=[]
    def add(g,fill,stroke="none",sw=0,opacity=1,extra=""):
        d=path_d(g,project)
        if d: chunks.append(f'<path d="{d}" fill="{fill}" fill-rule="evenodd" stroke="{stroke}" stroke-width="{sw}" opacity="{opacity}" {extra}/>')
    chunks.append(f'<path d="{path_d(boundary,project)}" fill="#e7e4d7" fill-rule="evenodd"/>')
    for b in blocks: add(b,"#f0ede2","#ddd8ca",0.9)
    add(green,"#a8c59a")
    if not river_bank.is_empty:
        add(river_bank,"#c9b995","#b5a47f",1.4)
        add(river_bed,"#b5a27e","#a18d6b",1.0)
        # A broken, sandy edge makes the seasonal channel read as a natural corridor.
        bank_edge=river_bed.difference(water.buffer(2.2))
        add(bank_edge,"#c8b58d","none",0,0.72)
    add(water,"#78b8c8","#5f9eae",1.3)
    # Subtle moving-water highlights follow the actual meanders.
    for wl in stream_lines:
        for seg in lineal(wl):
            if seg.length < 45: continue
            pts=[project(x,y) for x,y in seg.simplify(2.5,preserve_topology=True).coords]
            d="M"+" L".join(f"{x:.1f},{y:.1f}" for x,y in pts)
            chunks.append(f'<path d="{d}" fill="none" stroke="#d1edf0" stroke-width="2.0" stroke-dasharray="18 15" opacity="0.62"/>')
    # Keep local streets flat. Only broad arterial roads get a shallow
    # exposed side face; this avoids the city-wide cast-shadow appearance.
    arterial_drop=shift(wide_asphalt,xoff=3.0,yoff=-3.0).difference(wide_asphalt).intersection(boundary) if not wide_asphalt.is_empty else GeometryCollection()
    add(arterial_drop,"#394649","none",0,0.90)
    add(asphalt,"#596365")
    # Broad arterials receive a restrained upper-surface highlight so they read
    # wider and more substantial than residential streets at overview scale.
    if not wide_asphalt.is_empty:
        add(wide_asphalt,"#718083","none",0,0.22)
        inset_edge=wide_asphalt.buffer(-1.1,join_style=1).boundary.intersection(boundary)
        for seg in lineal(inset_edge):
            pts=[project(x,y) for x,y in seg.coords]
            d="M"+" L".join(f"{x:.1f},{y:.1f}" for x,y in pts)
            chunks.append(f'<path d="{d}" fill="none" stroke="#9aa3a0" stroke-width="2.2" opacity="0.34"/>')
    # Sidewalk extrusion is also shallow: a defined stone edge without
    # the oversized dark offset that previously looked like a cast shadow.
    sidewalk_drop=shift(sidewalk,xoff=1.5,yoff=-1.5).difference(sidewalk).intersection(boundary)
    add(sidewalk_drop,"#a49b89","none",0,0.82)
    add(sidewalk,"#d4cdbb","#9d9687",2.0)
    add(curb,"#e7dfca","#6f6a60",3.2)
    # Crisp curb edge on both sides of the broad-road sidewalk band.
    curb_outer=wide_asphalt.buffer(6.0,join_style=1).boundary.intersection(boundary)
    curb_inner=wide_asphalt.boundary.intersection(boundary)
    for edge in (curb_outer,curb_inner):
        for seg in lineal(edge):
            pts=[project(x,y) for x,y in seg.coords]
            d='M'+' L'.join(f'{x:.1f},{y:.1f}' for x,y in pts)
            chunks.append(f'<path d="{d}" fill="none" stroke="#f2ead5" stroke-width="3.0" opacity="0.95"/>')
    # Simple narrow raised concrete median: no park-like green strip, just curbs and sparse trees.
    median_lines=paired_midlines
    median_shapes=[]
    for ml,half_gap in median_lines:
        clean=ml.difference(roundabout_exclusion).intersection(boundary) if not roundabout_exclusion.is_empty else ml
        median_shapes.extend([x.buffer(max(1.35,min(half_gap,2.2)),cap_style=1,join_style=1) for x in lineal(clean) if x.length>=60])
    median_geom=unary_union(median_shapes).intersection(boundary) if median_shapes else GeometryCollection()
    if not median_geom.is_empty:
        add(median_geom.buffer(1.0).difference(median_geom),"#343b3c","none",0,0.30)
        add(median_geom,"#b9b5a9","#77766f",2.8)
        # Light concrete curb cap; the median remains narrow and paved, not a green island.
        add(median_geom.boundary.buffer(0.48).intersection(median_geom),"#e1dac8","none",0,0.98)
    if bridge_polys:
        bridge_geom=unary_union(bridge_polys)
        river_bridge_geom=unary_union([ln.buffer(bw/2+4.0,cap_style=1,join_style=1) for ln,bw,hw,bname in river_crossing_bridges]) if river_crossing_bridges else GeometryCollection()
        other_bridge_geom=bridge_geom.difference(river_bridge_geom) if not river_bridge_geom.is_empty else bridge_geom
        if not other_bridge_geom.is_empty:
            add(other_bridge_geom,"#59666a","#d4cbb8",1.3)
        if not river_bridge_geom.is_empty:
            add(river_bridge_geom.buffer(3.0).difference(river_bridge_geom),"#26383e","none",0,0.42)
            add(river_bridge_geom,"#667477","#3f4b4d",2.0)
        # Detailed parapet rails and deck joints on bridges crossing the river.
        for bl,bw,bhw,bname in river_crossing_bridges:
            for side in (-1,1):
                try: rail=bl.parallel_offset(bw/2+3.0,"left" if side<0 else "right",join_style=1)
                except: continue
                for rs in lineal(rail):
                    pts=[project(x,y) for x,y in rs.coords]
                    d="M"+" L".join(f"{x:.1f},{y:.1f}" for x,y in pts)
                    chunks.append(f'<path d="{d}" fill="none" stroke="#344247" stroke-width="4.0" opacity="0.98"/>')
            # Short transverse expansion joints give the deck a built structure.
            dist=8.0
            while dist < bl.length-5:
                q=bl.interpolate(dist)
                p0=bl.interpolate(max(0,dist-0.8)); p1=bl.interpolate(min(bl.length,dist+0.8))
                dx,dy=p1.x-p0.x,p1.y-p0.y; norm=math.hypot(dx,dy)
                if norm:
                    nx,ny=-dy/norm,dx/norm
                    a=project(q.x-nx*bw*0.52,q.y-ny*bw*0.52)
                    b=project(q.x+nx*bw*0.52,q.y+ny*bw*0.52)
                    chunks.append(f'<path d="M{a[0]:.1f},{a[1]:.1f} L{b[0]:.1f},{b[1]:.1f}" stroke="#405054" stroke-width="2.4" opacity=".72"/>')
                dist+=12.0
    if tunnel_polys: add(unary_union(tunnel_polys),"#41494b")

    # Sparse center dashes on long arterial roads only; never on local streets,
    # alleys or the roundabout geometry itself.
    for ln,width in marking_lines:
        clean=ln.difference(roundabout_exclusion).intersection(boundary) if not roundabout_exclusion.is_empty else ln
        for seg in lineal(clean):
            if seg.length < 90: continue
            pts=[project(x,y) for x,y in seg.coords]
            d="M"+" L".join(f"{x:.1f},{y:.1f}" for x,y in pts)
            chunks.append(f'<path d="{d}" fill="none" stroke="#fff5d5" stroke-width="4.2" stroke-dasharray="30 22" opacity="0.98"/>')

    # 2.5D roadside objects: offset planting beds, layered tree crowns and
    # slim streetlight poles with cast shadows. They sit only on wide arterials.
    def screen_xy(x,y):
        sx,sy=project(x,y); return sx,sy
    tree_count=0; lamp_count=0
    roundabout_guard=roundabout_exclusion.buffer(2) if not roundabout_exclusion.is_empty else roundabout_exclusion
    from shapely.geometry import Point
    for ln,width in furnishing_lines:
        for side in (-1,1):
            step=190.0
            dist=54.0 + ((int(abs(ln.length*7+side*13))%31))
            while dist < ln.length-12:
                p0=ln.interpolate(max(0,dist-1.5)); p1=ln.interpolate(min(ln.length,dist+1.5)); q=ln.interpolate(dist)
                dx,dy=p1.x-p0.x,p1.y-p0.y; norm=math.hypot(dx,dy)
                if norm:
                    nx,ny=-dy/norm,dx/norm
                    tx=q.x+nx*side*(width/2+6.0); ty=q.y+ny*side*(width/2+6.0)
                    pt=Point(tx,ty)
                    if boundary.contains(pt) and not roundabout_guard.intersects(pt):
                        sx,sy=screen_xy(tx,ty); tree_seed=int(abs(tx*3+ty*7+side*11))%5; r=[7.2,9.8,8.1,11.0,8.8][tree_seed]
                        chunks.append(f'<g class="tree-2-5d" transform="translate({sx:.1f} {sy:.1f}) scale(5.5)"><ellipse cx="2.8" cy="5.8" rx="{r+2.8:.1f}" ry="{r*.66:.1f}" fill="#35453a" opacity=".28"/><path d="M-1.6 2.2 L-1.1 -3.2 L2.1 -3.2 L2.7 2.2 Z" fill="#806044" stroke="#5d4937" stroke-width=".8"/><ellipse cx="1.2" cy="-2.5" rx="{r+0.8:.1f}" ry="{r*.73:.1f}" fill="#527b55" stroke="#3d6548" stroke-width="1.2"/><ellipse cx="-2.4" cy="-5.0" rx="{r*.72:.1f}" ry="{r*.58:.1f}" fill="#79a96c" stroke="#5d8a5a" stroke-width=".7"/><ellipse cx="3.1" cy="-5.1" rx="{r*.69:.1f}" ry="{r*.56:.1f}" fill="#8fba78" stroke="#65945f" stroke-width=".7"/><ellipse cx=".2" cy="-7.5" rx="{r*.52:.1f}" ry="{r*.43:.1f}" fill="#b1ce8b"/><circle cx="-4.2" cy="-2.3" r="{r*.20:.1f}" fill="#c1d69b"/><circle cx="5.0" cy="-2.4" r="{r*.18:.1f}" fill="#c1d69b"/></g>')
                        tree_count+=1
                dist+=step + ((tree_seed%3)-1)*24.0
            # Lamps are spaced farther apart and kept on the sidewalk edge.
            dist=96.0
            while dist < ln.length-16:
                p0=ln.interpolate(max(0,dist-1.5)); p1=ln.interpolate(min(ln.length,dist+1.5)); q=ln.interpolate(dist)
                dx,dy=p1.x-p0.x,p1.y-p0.y; norm=math.hypot(dx,dy)
                if norm:
                    nx,ny=-dy/norm,dx/norm
                    tx=q.x+nx*side*(width/2+3.1); ty=q.y+ny*side*(width/2+3.1)
                    pt=__import__('shapely.geometry',fromlist=['Point']).Point(tx,ty)
                    if boundary.contains(pt) and not roundabout_exclusion.buffer(2).intersects(pt):
                        sx,sy=screen_xy(tx,ty)
                        chunks.append(f'<g class="streetlight-2-5d" transform="translate({sx:.1f} {sy:.1f}) scale(2.8)"><ellipse cx="2.5" cy="4" rx="4.8" ry="2.6" fill="#293437" opacity=".30"/><path d="M0 2 L0 -14" stroke="#343d3e" stroke-width="3.2"/><path d="M-0.8 1 L-0.8 -13" stroke="#89908a" stroke-width=".8"/><path d="M0 -14 L5.8 -18" stroke="#343d3e" stroke-width="2.8"/><path d="M3.8 -18.4 Q6.2 -20.4 8.3 -18.1 L7.2 -15.8 L4.2 -16.3 Z" fill="#d8d0b9" stroke="#5d625a" stroke-width=".8"/><ellipse cx="6.1" cy="-17.4" rx="2.0" ry="1.0" fill="#ffe5a0"/><circle cx="0" cy="2" r="2.1" fill="#68736d" stroke="#30383a" stroke-width=".8"/></g>')
                        lamp_count+=1
                dist+=210.0
    # Trees in the centre of wide boulevard medians, only where a median exists.
    for ml,half_gap in median_lines:
        clean=ml.difference(roundabout_exclusion).intersection(boundary) if not roundabout_exclusion.is_empty else ml
        for seg in lineal(clean):
            dist=42.0
            tree_i=0
            while dist < seg.length-18:
                q=seg.interpolate(dist)
                if median_geom.buffer(-0.5).contains(q):
                    sx,sy=screen_xy(q.x,q.y); r=[5.0,6.4,5.6,7.0,5.3][tree_i%5]
                    chunks.append(f'<g class="median-tree-2-5d" transform="translate({sx:.1f} {sy:.1f}) scale(4.8)"><ellipse cx="2.5" cy="5.5" rx="{r+2.5:.1f}" ry="{r*.68:.1f}" fill="#35453a" opacity=".26"/><path d="M-1.3 2 L-1 -3 L1.8 -3 L2 2 Z" fill="#806044" stroke="#5d4937" stroke-width=".7"/><ellipse cx=".8" cy="-2.5" rx="{r+1:.1f}" ry="{r*.72:.1f}" fill="#527b55" stroke="#3d6548" stroke-width="1"/><ellipse cx="-2" cy="-4.8" rx="{r*.72:.1f}" ry="{r*.55:.1f}" fill="#79a96c"/><ellipse cx="3" cy="-5" rx="{r*.67:.1f}" ry="{r*.54:.1f}" fill="#8fba78"/><ellipse cx=".4" cy="-7" rx="{r*.5:.1f}" ry="{r*.4:.1f}" fill="#b1ce8b"/></g>')
                    tree_count+=1
                    tree_i+=1
                dist += [118.0,132.0,124.0,140.0,116.0][tree_i%5]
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
    # The image overlay bounds are the exact Web-Mercator rectangle used
    # to draw the SVG, converted back to WGS84 for Leaflet's LatLngBounds.
    pad_m = PAD / scale
    west, south = TO_WGS84_FROM_WEB(minx-pad_m, miny-pad_m)
    east, north = TO_WGS84_FROM_WEB(maxx+pad_m, maxy+pad_m)
    bounds_path = OUT.with_suffix(".json")
    bounds_path.write_text(json.dumps({
        "southWest": [south, west],
        "northEast": [north, east],
        "crs": "EPSG:4326",
        "source": "OSM candidate city boundary"
    }, ensure_ascii=False, indent=2) + "\\n", encoding="utf-8")
    print(json.dumps({"svg":str(OUT),"roads_inside_boundary":sum(road_classes.values()),"road_classes":dict(road_classes),"wide_arterial_segments":len(furnishing_lines),"median_segments":len(median_lines),"marking_segments":len(marking_lines),"trees":tree_count,
      "mapped_stream_segments":len(stream_lines),"river_crossing_bridges":len(river_crossing_bridges),"median_segments":len(median_lines),"streetlights":lamp_count,"city_blocks":len(blocks),"svg_bytes":OUT.stat().st_size,"viewBox":[W,H]},ensure_ascii=False))
if __name__=="__main__": main()
