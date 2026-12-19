import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { PMTiles } from "pmtiles";
import { VectorTile } from "@mapbox/vector-tile";
import Pbf from "pbf";

const $ = (s) => document.querySelector(s);
const status = $("#world-status"), detail = $("#loading-detail"), loading = $("#loading-panel"), errorPanel = $("#error-panel");
const CENTER = { lon: 54.97045, lat: 36.41105 };
const AOI = { west: 54.900623, south: 36.3619429, east: 55.040287, north: 36.460161 };
const TILE_ZOOM = 13;
const world = new THREE.Scene();
world.background = new THREE.Color("#cbd8cc");
world.fog = new THREE.Fog("#cbd8cc", 15000, 30000);
const camera = new THREE.OrthographicCamera(-10500,10500,7000,-7000,0.1,50000);
camera.up.set(0,0,-1);
camera.position.set(0,18000,0);
camera.zoom=1.5;
camera.lookAt(0,0,0);
camera.updateProjectionMatrix();
const renderer = new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:"high-performance"});
renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));
renderer.setSize($("#world-canvas").clientWidth,$("#world-canvas").clientHeight);
renderer.shadowMap.enabled=false;
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.08;
$("#world-canvas").append(renderer.domElement);
const controls = new OrbitControls(camera,renderer.domElement);
controls.enableDamping=true; controls.dampingFactor=.065; controls.enablePan=true;
controls.enableRotate=false;
// Allow close-up inspection: 60x orthographic zoom, with a slightly faster wheel/pinch response.
controls.minZoom=.7; controls.maxZoom=120; controls.zoomSpeed=1.6;
controls.target.set(0,0,0); controls.update();
const hemi = new THREE.HemisphereLight(0xe9f3eb,0x59665b,2.1); world.add(hemi);
const sun = new THREE.DirectionalLight(0xffe6bd,2.4); sun.position.set(-5000,9000,6000); world.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(24000,20000),new THREE.MeshStandardMaterial({color:"#a9b99f",roughness:1}));
ground.rotation.x=-Math.PI/2; ground.position.y=-.12; world.add(ground);
const cityGroup = new THREE.Group(); world.add(cityGroup);
const trafficGroup = new THREE.Group(); // Traffic intentionally disabled until user approval.
const pmtiles = new PMTiles("/data/shahrud-city-map.pmtiles");
const edges=[], graph=new Map(), cars=[], signals=new Map();
const treePositions=[], mappedSignalPoints=[], curbSegments=[], sidewalkSegments=[];
let currentStage = "راه‌اندازی موتور سه‌بعدی";
let elapsed=0, paused=false, desiredCars=0, allRoads=[];
const vehiclePalette=["#ece9df","#d7d9d5","#aeb6b7","#9c292b","#254b70","#c5b18a","#f2f0e8","#343a3b"];
const vehicleTypes=[
  {id:"pride",name:"پراید",kind:"hatch",length:3.72,width:1.60,height:1.34,wheelbase:2.34,weight:18},
  {id:"samand",name:"سمند",kind:"sedan",length:4.51,width:1.72,height:1.46,wheelbase:2.67,weight:12},
  {id:"peugeot206",name:"پژو ۲۰۶",kind:"hatch",length:3.83,width:1.65,height:1.43,wheelbase:2.44,weight:14},
  {id:"peugeot405",name:"پژو ۴۰۵",kind:"sedan",length:4.40,width:1.70,height:1.43,wheelbase:2.67,weight:11},
  {id:"quick",name:"کوییک",kind:"hatch",length:4.00,width:1.68,height:1.50,wheelbase:2.41,weight:11},
  {id:"saina",name:"ساینا",kind:"sedan",length:4.21,width:1.66,height:1.48,wheelbase:2.41,weight:10},
  {id:"nissan",name:"نیسان بار",kind:"pickup",length:4.70,width:1.72,height:2.05,wheelbase:2.80,weight:8},
  {id:"minibus",name:"مینی‌بوس",kind:"minibus",length:6.35,width:2.05,height:2.75,wheelbase:3.65,weight:6},
  {id:"bus",name:"اتوبوس",kind:"bus",length:10.50,width:2.48,height:3.25,wheelbase:5.60,weight:5},
  {id:"khavar",name:"خاور",kind:"truck",length:7.25,width:2.28,height:3.05,wheelbase:4.25,weight:5}
];
const vehiclePool=vehicleTypes.flatMap((type)=>Array(type.weight).fill(type));
const fmt = n => new Intl.NumberFormat("fa-IR").format(n);
function worldPoint(lon,lat){return {x:(lon-CENTER.lon)*111320*Math.cos(CENTER.lat*Math.PI/180),z:-(lat-CENTER.lat)*110540};}
function tileX(lon,z){return Math.floor((lon+180)/360*Math.pow(2,z));}
function tileY(lat,z){const r=lat*Math.PI/180;return Math.floor((1-Math.asinh(Math.tan(r))/Math.PI)/2*Math.pow(2,z));}
function nodeKey(p){return Math.round(p.x/10)+":"+Math.round(p.z/10);}
function addToGraph(edge){for(const [key,atStart] of [[edge.startNode,true],[edge.endNode,false]]){if(!graph.has(key))graph.set(key,[]);graph.get(key).push({edge,atStart});}}
function projectRing(ring){return ring.map(([lon,lat])=>{const p=worldPoint(lon,lat);return [p.x,-p.z];});}
function addPolygonGeometry(geometryList,coordinates){
  if(!coordinates?.length)return;
  const outer=projectRing(coordinates[0]); if(outer.length<4)return;
  const shape=new THREE.Shape(); shape.moveTo(outer[0][0],outer[0][1]); for(let i=1;i<outer.length;i++)shape.lineTo(outer[i][0],outer[i][1]);
  for(let h=1;h<coordinates.length;h++){const ring=projectRing(coordinates[h]);if(ring.length<4)continue;const hole=new THREE.Path();hole.moveTo(ring[0][0],ring[0][1]);for(let i=1;i<ring.length;i++)hole.lineTo(ring[i][0],ring[i][1]);shape.holes.push(hole);}
  const g=new THREE.ShapeGeometry(shape,1);g.rotateX(-Math.PI/2);g.translate(0,.08,0);geometryList.push(g);
}
function roadWidthMeters(properties){
  const explicit=Number.parseFloat(properties?.["width:carriageway"]||properties?.width);
  if(Number.isFinite(explicit)&&explicit>=2.5&&explicit<=40)return explicit;
  const lanes=Number.parseFloat(properties?.lanes);
  if(Number.isFinite(lanes)&&lanes>0&&lanes<=10)return lanes*3.3+1.4;
  return ({motorway:18,trunk:15,primary:12,secondary:10,tertiary:8.5,unclassified:7.5,residential:6.5,living_street:5.5,service:4.5,track:3.5})[properties?.highway]||5;
}
function collectCurbRing(ring,seen){
  if(!Array.isArray(ring)||ring.length<4)return;
  const pts=ring.map(([lon,lat])=>worldPoint(lon,lat));
  let area=0;for(let i=0;i<pts.length-1;i++)area+=pts[i].x*pts[i+1].z-pts[i+1].x*pts[i].z;
  const orientation=area>=0?1:-1;
  for(let i=1;i<pts.length;i++){
    const a=pts[i-1],b=pts[i],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
    if(len<1.5)continue;
    const nx=orientation*(dz/len),nz=orientation*(-dx/len),angle=Math.atan2(-dz,dx);
    for(let d=0;d<len;d+=3.8){
      const t=Math.min(1,(d+1.9)/len),x=a.x+dx*t,z=a.z+dz*t;
      const key=Math.round(x/2)+":"+Math.round(z/2);
      if(seen.has(key))continue;seen.add(key);
      curbSegments.push({x:x+nx*.08,z:z+nz*.08,angle});
    }
  }
}
function collectMappedSidewalks(feature,points){
  const tag=String(feature.properties?.sidewalk||"").toLowerCase();
  if(!["both","left","right"].includes(tag)||points.length<2)return;
  const width=roadWidthMeters(feature.properties);
  const sides=tag==="both"?[-1,1]:[tag==="left"?1:-1];
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
    if(len<1)continue;
    const ux=dx/len,uz=dz/len,angle=Math.atan2(-uz,ux);
    for(const side of sides){
      const nx=-uz*side,nz=ux*side,offset=width/2+1.15;
      for(let d=0;d<len;d+=3.8){
        const t=Math.min(1,(d+1.9)/len);
        sidewalkSegments.push({x:a.x+dx*t+nx*offset,z:a.z+dz*t+nz*offset,angle});
      }
    }
  }
}
function buildRoadDetails(){
  if(curbSegments.length){
    const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(3.8,.22,.30),new THREE.MeshStandardMaterial({color:"#a6a69a",roughness:.92}),curbSegments.length);
    const dummy=new THREE.Object3D();
    curbSegments.forEach((p,i)=>{dummy.position.set(p.x,.15,p.z);dummy.rotation.set(0,p.angle,0);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});
    mesh.instanceMatrix.needsUpdate=true;cityGroup.add(mesh);
  }
  if(sidewalkSegments.length){
    const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(3.8,.12,2.3),new THREE.MeshStandardMaterial({color:"#b9b8ad",roughness:1}),sidewalkSegments.length);
    const dummy=new THREE.Object3D();
    sidewalkSegments.forEach((p,i)=>{dummy.position.set(p.x,.07,p.z);dummy.rotation.set(0,p.angle,0);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});
    mesh.instanceMatrix.needsUpdate=true;cityGroup.add(mesh);
  }
}
function addLaneMarkings(feature,points){
  const lanes=Number.parseFloat(feature.properties?.lanes);
  if(!Number.isFinite(lanes)||lanes<2||points.length<2)return;
  const makeLine=(offset,color,dash,gap)=>{
    const coords=points.map((p,i)=>{
      const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)];
      const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)||1;
      return new THREE.Vector3(p.x-dz/len*offset,.145,p.z+dx/len*offset);
    });
    const geometry=new THREE.BufferGeometry().setFromPoints(coords);
    const material=new THREE.LineDashedMaterial({color,dashSize:dash,gapSize:gap,transparent:true,opacity:.88});
    const line=new THREE.Line(geometry,material);line.computeLineDistances();cityGroup.add(line);
  };
  if(lanes===2)makeLine(0,"#e5d4a0",5,3);
  else{
    makeLine(-1.65,"#eee9d9",4,4);makeLine(1.65,"#eee9d9",4,4);
    makeLine(0,"#e5d4a0",5,3);
  }
}
function addRoadLine(feature,signature){
  const coords=feature.geometry?.coordinates;if(!Array.isArray(coords)||coords.length<2)return;
  const highway=feature.properties?.highway;if(!["motorway","trunk","primary","secondary","tertiary","unclassified","residential","living_street","service"].includes(highway))return;
  const points=coords.map(([lon,lat])=>worldPoint(lon,lat));
  collectMappedSidewalks(feature,points);
  addLaneMarkings(feature,points);
  let length=0;for(let i=1;i<points.length;i++)length+=Math.hypot(points[i].x-points[i-1].x,points[i].z-points[i-1].z);
  if(length<45)return;
  const startNode=nodeKey(points[0]),endNode=nodeKey(points.at(-1));
  if(startNode===endNode)return;
  const cumulative=[0];for(let i=1;i<points.length;i++)cumulative.push(cumulative[i-1]+Math.hypot(points[i].x-points[i-1].x,points[i].z-points[i-1].z));
  const edge={id:signature,points,length,cumulative,startNode,endNode,highway,weight:({motorway:1,trunk:1.1,primary:1.2,secondary:1.3,tertiary:1.5,unclassified:1.8,residential:2, living_street:2.2,service:2.4})[highway]||1.7};
  edges.push(edge);addToGraph(edge);
}
function tileFeatures(tile,x,y,z,layerName){
  const layer=tile.layers?.[layerName];if(!layer)return [];
  const out=[];for(let i=0;i<layer.length;i++){try{out.push(layer.feature(i).toGeoJSON(x,y,z));}catch{}}
  return out;
}
async function loadCity(){
  currentStage = "دریافت کاشی‌های نقشه";
  await loadTreesFromBaseSvg();
  const minX=tileX(AOI.west,TILE_ZOOM),maxX=tileX(AOI.east,TILE_ZOOM);
  const minY=tileY(AOI.north,TILE_ZOOM),maxY=tileY(AOI.south,TILE_ZOOM);
  const coords=[];for(let x=minX;x<=maxX;x++)for(let y=minY;y<=maxY;y++)coords.push([x,y]);
  let completed=0, failed=0;
  detail.textContent=fmt(coords.length)+" کاشی نقشه؛ دریافت مرحله‌ای داده‌ها…";
  const tiles=new Array(coords.length);let cursor=0;
  async function tileWorker(){
    while(cursor<coords.length){
      const index=cursor++,[x,y]=coords[index];
      try{tiles[index]={x,y,result:await Promise.race([pmtiles.getZxy(TILE_ZOOM,x,y),new Promise((_,reject)=>setTimeout(()=>reject(new Error("مهلت دریافت کاشی تمام شد")),18000))])};}
      catch(err){tiles[index]={x,y,result:null,error:err?.message||String(err)};failed++;}
      completed++;
      if(completed%3===0||completed===coords.length)detail.textContent="دریافت کاشی‌های نقشه: "+fmt(completed)+" از "+fmt(coords.length)+" · خطا: "+fmt(failed);
    }
  }
  await Promise.all(Array.from({length:Math.min(6,coords.length)},()=>tileWorker()));
  const roadGeometries=[],seen=new Set(),treeSeen=new Set(),curbSeen=new Set();let roadCount=0,surfaceCount=0,tilesWithData=0,treeRowCount=0;
  currentStage = "پردازش هندسه خیابان‌ها";
  for(const item of tiles){
    if(!item.result?.data)continue;
    tilesWithData++;
    const bytes=item.result.data instanceof Uint8Array?item.result.data:new Uint8Array(item.result.data);
    const vectorTile=new VectorTile(new Pbf(bytes));
    for(const f of tileFeatures(vectorTile,item.x,item.y,TILE_ZOOM,"road_surfaces")){
      if(f.geometry?.type==="Polygon"){addPolygonGeometry(roadGeometries,f.geometry.coordinates);collectCurbRing(f.geometry.coordinates[0],curbSeen);surfaceCount++;}
      else if(f.geometry?.type==="MultiPolygon"){for(const polygon of f.geometry.coordinates){addPolygonGeometry(roadGeometries,polygon);collectCurbRing(polygon[0],curbSeen);}surfaceCount++;}
    }
    for(const f of tileFeatures(vectorTile,item.x,item.y,TILE_ZOOM,"roads")){
      if(f.properties?.highway==="traffic_signals"&&f.geometry?.type==="Point"){
        const [lon,lat]=f.geometry.coordinates,p=worldPoint(lon,lat),key=Math.round(p.x/8)+":"+Math.round(p.z/8);
        if(!treeSeen.has("signal:"+key)){treeSeen.add("signal:"+key);mappedSignalPoints.push(p);}
        continue;
      }
      if(f.geometry?.type!=="LineString")continue;
      const coords=f.geometry.coordinates;const sig=[f.id||"",coords.length,coords[0]?.join(","),coords.at(-1)?.join(",")].join("|");
      if(seen.has(sig))continue;seen.add(sig);addRoadLine(f,sig);roadCount++;
    }
    for(const f of tileFeatures(vectorTile,item.x,item.y,TILE_ZOOM,"green_open")){
      if(f.properties?.natural!=="tree_row")continue;
      if(f.geometry?.type==="LineString"){collectTreeRow(f.geometry.coordinates,treeSeen);treeRowCount++;}
      else if(f.geometry?.type==="MultiLineString"){for(const line of f.geometry.coordinates)collectTreeRow(line,treeSeen);treeRowCount++;}
    }
    for(const f of tileFeatures(vectorTile,item.x,item.y,TILE_ZOOM,"green_open")){
      if(f.properties?.natural!=="tree"||f.geometry?.type!=="Point")continue;
      const [lon,lat]=f.geometry.coordinates,p=worldPoint(lon,lat),key=Math.round(p.x/5)+":"+Math.round(p.z/5);
      if(!treeSeen.has(key)){treeSeen.add(key);treePositions.push(p);}
    }
  }
  if(roadGeometries.length){const merged=mergeGeometries(roadGeometries,false);if(merged){const asphalt=new THREE.Mesh(merged,new THREE.MeshStandardMaterial({color:"#515956",roughness:.96,metalness:0}));cityGroup.add(asphalt);}roadGeometries.forEach(g=>g.dispose());}
  currentStage = "ساخت آسفالت، جدول و پیاده‌رو";
  buildRoadDetails();
  allRoads=edges.filter(e=>e.length>100);
  if(!tilesWithData)throw new Error("هیچ کاشی نقشه از مسیر /data/shahrud-city-map.pmtiles دریافت نشد. تعداد خطاها: "+failed+"؛ مسیر فایل یا پاسخ سرور را بررسی می‌کنیم.");
  if(!allRoads.length)throw new Error("داده دریافت شد ("+tilesWithData+" کاشی)، اما لایه roads یا هندسه LineString در آن پیدا نشد. تعداد سطح‌های آسفالت: "+surfaceCount);
  currentStage = "ساخت مدل درخت‌ها";
  buildTreeModels();
  status.textContent="شبکه خیابان‌ها بارگذاری شد";
  detail.textContent=fmt(roadCount)+" مسیر خیابان · "+fmt(surfaceCount)+" سطح آسفالت · "+fmt(curbSegments.length)+" قطعه جدول · "+fmt(sidewalkSegments.length)+" قطعه پیاده‌رو · "+fmt(treePositions.length)+" درخت";
  return {roadCount,surfaceCount,treeCount:treePositions.length,treeRows:treeRowCount,curbCount:curbSegments.length,sidewalkCount:sidewalkSegments.length,tiles:tilesWithData,failedTiles:failed};
}

async function loadTreesFromBaseSvg(){
  currentStage = "خواندن موقعیت درخت‌ها از نقشهٔ وکتوری";
  const response = await fetch("/data/shahrud-city-base.svg");
  if(!response.ok) throw new Error("نقشهٔ پایهٔ SVG دریافت نشد: HTTP "+response.status);
  const svg = await response.text();
  const bounds = {west:54.91426356888572,east:55.02625404045267,south:36.373672742773905,north:36.44884374325922};
  const seen = new Set();
  const pattern = /<g\\s+class="tree-2-5d"\\s+transform="translate\\(([\\d.]+)\\s+([\\d.]+)\\) scale\\([\\d.]+\\)">/g;
  let match;
  while((match=pattern.exec(svg))!==null){
    const x=Number(match[1]), y=Number(match[2]);
    if(!Number.isFinite(x)||!Number.isFinite(y)) continue;
    const lon=bounds.west+(x/6000)*(bounds.east-bounds.west);
    const lat=bounds.north-(y/5004)*(bounds.north-bounds.south);
    const p=worldPoint(lon,lat);
    const key=Math.round(p.x/2)+":"+Math.round(p.z/2);
    if(!seen.has(key)){seen.add(key);treePositions.push(p);}
  }
  if(!treePositions.length) throw new Error("هیچ درختی از گروه tree-2-5d نقشهٔ پایه استخراج نشد.");
}
\nfunction collectTreeRow(coords, seen){
  if(!Array.isArray(coords)||coords.length<2)return;
  const pts=coords.map(([lon,lat])=>worldPoint(lon,lat));
  const cumulative=[0];
  for(let i=1;i<pts.length;i++)cumulative.push(cumulative[i-1]+Math.hypot(pts[i].x-pts[i-1].x,pts[i].z-pts[i-1].z));
  const total=cumulative.at(-1);if(total<4)return;
  for(let d=0;d<=total;d+=12){
    let i=1;while(i<cumulative.length-1&&cumulative[i]<d)i++;
    const span=cumulative[i]-cumulative[i-1],t=span?(d-cumulative[i-1])/span:0;
    const x=pts[i-1].x+(pts[i].x-pts[i-1].x)*t,z=pts[i-1].z+(pts[i].z-pts[i-1].z)*t;
    const key=Math.round(x/5)+":"+Math.round(z/5);
    if(!seen.has(key)){seen.add(key);treePositions.push({x,z});}
  }
}
function buildTreeModels(){
  if(!treePositions.length)return;
  const trunkGeometry=new THREE.CylinderGeometry(.2,.3,2.5,7);
  const canopyGeometry=new THREE.SphereGeometry(1,9,7);
  const crownGeometry=new THREE.SphereGeometry(1,8,6);
  const trunkMaterial=new THREE.MeshStandardMaterial({color:"#72533a",roughness:1});
  const canopyMaterial=new THREE.MeshStandardMaterial({color:"#47734c",roughness:1});
  const crownMaterial=new THREE.MeshStandardMaterial({color:"#638b58",roughness:1});
  const trunks=new THREE.InstancedMesh(trunkGeometry,trunkMaterial,treePositions.length);
  const canopies=new THREE.InstancedMesh(canopyGeometry,canopyMaterial,treePositions.length);
  const crowns=new THREE.InstancedMesh(crownGeometry,crownMaterial,treePositions.length);
  const dummy=new THREE.Object3D();
  treePositions.forEach((p,i)=>{
    const scale=.82+((i*37)%11)/30;
    dummy.position.set(p.x,1.25*scale,p.z);dummy.scale.set(scale,scale,scale);dummy.rotation.set(0,(i*2.399)%Math.PI,0);dummy.updateMatrix();trunks.setMatrixAt(i,dummy.matrix);
    dummy.position.set(p.x,3.05*scale,p.z);dummy.scale.set(1.35*scale,.9*scale,1.3*scale);dummy.updateMatrix();canopies.setMatrixAt(i,dummy.matrix);
    dummy.position.set(p.x-.18*scale,3.85*scale,p.z+.12*scale);dummy.scale.set(.92*scale,.76*scale,.9*scale);dummy.updateMatrix();crowns.setMatrixAt(i,dummy.matrix);
    const shade=new THREE.Color().setHSL(.29+((i*13)%9)/180,.28,.31+((i*7)%7)/100);
    canopies.setColorAt(i,shade);crowns.setColorAt(i,shade.clone().offsetHSL(.015,.02,.08));
  });
  trunks.instanceMatrix.needsUpdate=true;canopies.instanceMatrix.needsUpdate=true;crowns.instanceMatrix.needsUpdate=true;
  cityGroup.add(trunks,canopies,crowns);
}
function buildSignals(){
  let count=0;
  const poleGeometry=new THREE.CylinderGeometry(.13,.16,3.8,7);
  const poleMaterial=new THREE.MeshStandardMaterial({color:"#4c5651",roughness:.8});
  const boxGeometry=new THREE.BoxGeometry(.8,1.8,.65);
  const boxMaterial=new THREE.MeshStandardMaterial({color:"#252e2b",roughness:.7});
  for(const point of mappedSignalPoints){
    let nearest=null,best=Infinity;
    for(const [key,links] of graph){
      if(links.length<3)continue;
      const [sx,sz]=key.split(":").map(Number),dx=sx*10-point.x,dz=sz*10-point.z;
      const distance=dx*dx+dz*dz;
      if(distance<best){best=distance;nearest=key;}
    }
    if(!nearest||best>45*45||signals.has(nearest))continue;
    const [sx,sz]=nearest.split(":").map(Number),x=sx*10,z=sz*10;
    const pole=new THREE.Mesh(poleGeometry,poleMaterial);pole.position.set(x,1.9,z);trafficGroup.add(pole);
    const box=new THREE.Mesh(boxGeometry,boxMaterial);box.position.set(x+.45,3.2,z);trafficGroup.add(box);
    const lamps=[];for(let i=0;i<3;i++){const lamp=new THREE.Mesh(new THREE.SphereGeometry(.22,8,6),new THREE.MeshBasicMaterial({color:i===0?"#d34c3d":"#33443b"}));lamp.position.set(x+.45,3.75-i*.55,z+.34);trafficGroup.add(lamp);lamps.push(lamp);}
    signals.set(nearest,{lamps,phase:(count*1.73)%8,source:"mapped-osm-traffic-signal"});count++;
  }
}
function isGreen(key){const signal=signals.get(key);if(!signal)return true;return ((elapsed+signal.phase)%8)>4;}
function makeProfileGeometry(points,depth,bevel=0){
  const shape=new THREE.Shape();shape.moveTo(points[0][0],points[0][1]);
  for(let i=1;i<points.length;i++)shape.lineTo(points[i][0],points[i][1]);
  shape.closePath();
  const geometry=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:bevel>0,bevelSegments:1,steps:1,bevelSize:bevel,bevelThickness:bevel,curveSegments:2});
  geometry.translate(0,0,-depth/2);
  return geometry;
}
function makeCar(index){
  const edge=allRoads[(index*7+Math.floor(index/3))%allRoads.length];
  const direction=index%2?1:-1;
  const type=vehiclePool[(index*17+Math.floor(index/7)*11)%vehiclePool.length];
  const {length:L,width:W,height:H,wheelbase:WB,kind}=type;
  const car=new THREE.Group();
  const color=vehiclePalette[(index*5+Math.floor(index/3))%vehiclePalette.length];
  const paint=new THREE.MeshStandardMaterial({color,roughness:.48,metalness:.12});
  const dark=new THREE.MeshStandardMaterial({color:"#202625",roughness:.9});
  const rubber=new THREE.MeshStandardMaterial({color:"#171a19",roughness:1});
  const glass=new THREE.MeshStandardMaterial({color:"#526c72",roughness:.2,metalness:.18});
  const trim=new THREE.MeshStandardMaterial({color:"#9da5a2",roughness:.45,metalness:.55});
  const lampFront=new THREE.MeshStandardMaterial({color:"#fff0c4",emissive:"#66522c",emissiveIntensity:.3});
  const lampRear=new THREE.MeshStandardMaterial({color:"#b52e28",emissive:"#5c100d",emissiveIntensity:.25});
  const addBox=(w,h,d,mat,x,y,z,bevel=0)=>{
    const g=bevel?new THREE.BoxGeometry(w,h,d):new THREE.BoxGeometry(w,h,d);
    const m=new THREE.Mesh(g,mat);m.position.set(x,y,z);car.add(m);return m;
  };
  const addSidePanel=(points,side,mat=glass,depth=.025)=>{
    const mesh=new THREE.Mesh(makeProfileGeometry(points,depth,0),mat);
    mesh.position.z=side*(W/2+.018);car.add(mesh);
  };
  let bodyProfile,cabinProfile,windowProfile;
  const floor=.42;
  if(kind==="hatch"){
    bodyProfile=[[-L/2,floor],[-L/2,.94],[-L*.34,1.05],[-L*.19,1.62],[L*.12,1.66],[L*.34,1.08],[L/2,.96],[L/2,floor]];
    cabinProfile=[[-L*.34,1.02],[-L*.20,1.57],[L*.11,1.60],[L*.34,1.04]];
    windowProfile=[[-L*.29,1.13],[-L*.18,1.49],[-L*.02,1.49],[-L*.02,1.13]];
  }else if(kind==="sedan"){
    bodyProfile=[[-L/2,floor],[-L/2,.94],[-L*.28,1.03],[-L*.16,1.58],[L*.12,1.58],[L*.31,1.02],[L/2,.94],[L/2,floor]];
    cabinProfile=[[-L*.28,1.01],[-L*.16,1.53],[L*.10,1.53],[L*.31,1.01]];
    windowProfile=[[-L*.22,1.12],[-L*.12,1.45],[-L*.015,1.45],[-L*.015,1.12]];
  }else if(kind==="pickup"){
    bodyProfile=[[-L/2,floor],[-L/2,.9],[-L*.12,.9],[-L*.12,1.05],[L*.13,1.05],[L*.13,.92],[L/2,.92],[L/2,floor]];
    cabinProfile=[[L*.02,.98],[L*.08,1.83],[L*.34,1.83],[L*.43,1.02]];
    windowProfile=[[L*.12,1.14],[L*.16,1.68],[L*.29,1.68],[L*.36,1.14]];
  }else if(kind==="minibus"){
    bodyProfile=[[-L/2,floor],[-L/2,H*.86],[-L*.38,H],[L*.36,H],[L/2,H*.88],[L/2,floor]];
    cabinProfile=[[-L*.38,H*.86],[-L*.34,H*.94],[L*.35,H*.94],[L*.43,H*.84]];
    windowProfile=[[-L*.30,H*.68],[-L*.30,H*.84],[-L*.14,H*.84],[-L*.14,H*.68]];
  }else if(kind==="bus"){
    bodyProfile=[[-L/2,floor],[-L/2,H*.94],[-L*.46,H],[L*.45,H],[L/2,H*.93],[L/2,floor]];
    cabinProfile=[[-L*.46,H*.88],[-L*.42,H*.96],[L*.43,H*.96],[L*.47,H*.88]];
    windowProfile=[[-L*.40,H*.58],[-L*.40,H*.84],[-L*.28,H*.84],[-L*.28,H*.58]];
  }else{
    bodyProfile=[[-L/2,floor],[-L/2,.94],[-L*.12,.94],[-L*.12,1.05],[L*.12,1.05],[L*.12,.92],[L/2,.92],[L/2,floor]];
    cabinProfile=[[L*.04,.98],[L*.10,2.05],[L*.34,2.05],[L*.44,1.02]];
    windowProfile=[[L*.15,1.18],[L*.18,1.87],[L*.30,1.87],[L*.37,1.18]];
  }
  const body=new THREE.Mesh(makeProfileGeometry(bodyProfile,W,.045),paint);car.add(body);
  if(kind==="pickup"||kind==="truck"){
    const cab=new THREE.Mesh(makeProfileGeometry(cabinProfile,W*.94,.035),paint);car.add(cab);
    if(kind==="pickup"){
      addBox(L*.34,.12,W*.90,dark,-L*.30,.99,0);
      addBox(.09,.42,W*.90,paint,-L*.13,1.18,0);
      addBox(L*.28,.12,.10,paint,-L*.30,1.18,W*.46);
      addBox(L*.28,.12,.10,paint,-L*.30,1.18,-W*.46);
    }else{
      addBox(L*.42,H*.48,W*.94,new THREE.MeshStandardMaterial({color:index%3===0?"#d8d5ca":"#b9c0bd",roughness:.78}),-L*.27,1.72,0);
      addBox(L*.42,.10,W*.96,trim,-L*.27,2.55,0);
    }
  }else if(kind==="minibus"||kind==="bus"){
    const cabin=new THREE.Mesh(makeProfileGeometry(cabinProfile,W*.96,.025),paint);car.add(cabin);
    addBox(.045,H*.34,W*.72,glass,L/2-.055,H*.68,0);
    const count=kind==="bus"?7:4;
    for(let i=0;i<count;i++){
      const x=-L*.31+i*(L*.62/Math.max(1,count-1));
      for(const side of [-1,1]){
        const win=addBox(kind==="bus"?1.05:1.0,H*.25,.035,glass,x,H*.68,side*(W/2+.025));
        win.rotation.y=0;
      }
    }
    addBox(L*.84,.08,W*.88,dark,0,.52,0);
  }else{
    const cabin=new THREE.Mesh(makeProfileGeometry(cabinProfile,W*.91,.025),glass);car.add(cabin);
    for(const side of [-1,1]){
      addSidePanel(windowProfile,side);
      const rearWindow=windowProfile.map(([x,y])=>[x+L*.19,y-.015]);
      addSidePanel(rearWindow,side);
    }
    const windshield=addBox(.035,.48,W*.70,glass,L*.25,1.35,0);
    windshield.rotation.z=-.12;
    addBox(.035,.40,W*.68,glass,-L*.30,1.32,0);
  }
  if(kind==="pickup"||kind==="truck"){
    for(const side of [-1,1])addSidePanel(windowProfile,side);
    addBox(.035,.5,W*.72,glass,L*.29,1.48,0);
  }
  const axlePositions=kind==="bus"?[-WB*.47,-WB*.40,WB*.42]:kind==="truck"?[-WB*.40,WB*.38]:[-WB*.39,WB*.39];
  for(const x of axlePositions)for(const z of [-1,1]){
    const radius=kind==="bus"?.48:kind==="truck"?.43:kind==="minibus"?.39:.34;
    const wheel=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,.24,12),rubber);
    wheel.rotation.x=Math.PI/2;wheel.position.set(x,radius,z*(W/2+.015));car.add(wheel);
    const hub=new THREE.Mesh(new THREE.CylinderGeometry(radius*.43,radius*.43,.255,10),trim);
    hub.rotation.x=Math.PI/2;hub.position.set(x,radius,z*(W/2+.02));car.add(hub);
  }
  for(const side of [-1,1]){
    addBox(.10,.19,.28,lampFront,L/2-.06,.82,side*(W*.34));
    addBox(.10,.22,.24,lampRear,-L/2+.06,.78,side*(W*.34));
    addBox(.22,.07,.07,trim,L*.20,1.10,side*(W/2+.06));
  }
  if(kind==="bus"||kind==="minibus"){
    for(let i=0;i<4;i++)addBox(.04,.18,.04,lampRear,-L*.36+i*L*.23,.76,-W/2-.04);
    addBox(.06,.42,W*.18,dark,L/2-.02,1.3,0);
  }else{
    addBox(.08,.18,.10,dark,L*.28,1.15,W/2+.04);
    addBox(.08,.18,.10,dark,L*.28,1.15,-W/2-.04);
  }
  trafficGroup.add(car);
  const distance=edge.length*((index*.61803398875)%1);
  car.name=type.name;car.userData.vehicleType=type.id;
  return {mesh:car,edge,direction,distance,speed:(kind==="bus"||kind==="truck"||kind==="minibus"?4.2:5.5)+(index%5)*.8,waiting:0,index,type};
}
function setDensity(value){
  desiredCars=Math.round(Number(value)/100*72);
  while(cars.length<desiredCars)cars.push(makeCar(cars.length));
  while(cars.length>desiredCars){const car=cars.pop();trafficGroup.remove(car.mesh);car.mesh.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material)o.material.dispose();});}
  $("#vehicle-count").textContent=fmt(cars.length)+" خودروی ایرانی";
  $("#density-value").textContent=fmt(Number(value))+"٪";
}
function sampleEdge(edge,distance,direction){
  const d=Math.max(0,Math.min(edge.length,distance));let i=1;while(i<edge.cumulative.length-1&&edge.cumulative[i]<d)i++;
  const a=edge.points[i-1],b=edge.points[i],span=edge.cumulative[i]-edge.cumulative[i-1],t=span?(d-edge.cumulative[i-1])/span:0;
  let x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t;
  let dx=b.x-a.x,dz=b.z-a.z;const len=Math.hypot(dx,dz)||1;dx/=len;dz/=len;
  const lane=direction===1?1.55:-1.55;x+=(-dz)*lane;z+=dx*lane;
  return {x,z,dx:dx*direction,dz:dz*direction};
}
function nextEdge(car,node){
  const options=(graph.get(node)||[]).filter(link=>link.edge!==car.edge&&link.edge.length>75);
  if(!options.length){car.direction*=-1;return;}
  options.sort((a,b)=>a.edge.weight-b.edge.weight);
  const pick=options[(car.index+Math.floor(elapsed/5))%Math.min(options.length,3)];
  car.edge=pick.edge;car.direction=pick.atStart?1:-1;car.distance=pick.atStart?0:car.edge.length;
}
function updateTraffic(dt){
  for(const car of cars){
    if(car.waiting>0){car.waiting-=dt;continue;}
    const endpoint=car.direction===1?car.edge.endNode:car.edge.startNode;
    const remaining=car.direction===1?car.edge.length-car.distance:car.distance;
    if(remaining<8&&signals.has(endpoint)&&!isGreen(endpoint))continue;
    car.distance+=car.speed*dt*car.direction;
    if((car.direction===1&&car.distance>=car.edge.length)||(car.direction===-1&&car.distance<=0)){
      const node=endpoint;car.distance=car.direction===1?car.edge.length:0;
      if(signals.has(node)&&!isGreen(node)){continue;}
      nextEdge(car,node);car.waiting=signals.has(node)?.35:.12;
    }
    const p=sampleEdge(car.edge,car.distance,car.direction);
    car.mesh.position.set(p.x,.16,p.z);
    car.mesh.rotation.y=Math.atan2(p.dx,-p.dz);
  }
  for(const [key,signal] of signals){const green=isGreen(key);signal.lamps.forEach((lamp,i)=>{const active=green?i===2:i===0;lamp.material.color.set(active?(green?"#3dbb72":"#e34e40"):"#35423c");});}
}
function animate(){
  requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.05);if(!paused){elapsed+=dt;updateTraffic(dt);}controls.update();renderer.render(world,camera);
}
const clock=new THREE.Clock();
function resize(){const w=$("#world-canvas").clientWidth,h=$("#world-canvas").clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);const aspect=w/h;const half=7000;camera.left=-half*aspect;camera.right=half*aspect;camera.top=half;camera.bottom=-half;camera.updateProjectionMatrix();}
window.addEventListener("resize",resize);
function setCameraZoom(value){camera.zoom=Math.max(controls.minZoom,Math.min(controls.maxZoom,value));camera.updateProjectionMatrix();}
$("#zoom-in").addEventListener("click",()=>setCameraZoom(camera.zoom*1.6));
$("#zoom-out").addEventListener("click",()=>setCameraZoom(camera.zoom/1.6));
$("#reset-camera").addEventListener("click",()=>{camera.position.set(0,18000,0);camera.up.set(0,0,-1);camera.zoom=1.5;camera.updateProjectionMatrix();controls.target.set(0,0,0);controls.update();});
// Vehicle simulation and traffic controls are deliberately disabled by product decision.
async function start(){
 try{
  status.textContent="در حال دریافت داده‌های شهر";
  currentStage = "بارگذاری نقشه و مدل‌ها";
  const result=await loadCity();
  loading.hidden=true;
  status.textContent="محیط سه‌بعدی آماده است";
  detail.textContent=fmt(result.tiles)+" کاشی · "+fmt(result.roadCount)+" مسیر · "+fmt(result.curbCount)+" قطعه جدول · "+fmt(result.sidewalkCount)+" قطعه پیاده‌رو · "+fmt(result.treeCount)+" درخت · خطا: "+fmt(result.failedTiles);
  // Static scene only. No cars, traffic lights, or traffic animation until explicitly approved.
  currentStage = "رندر نخستین فریم سه‌بعدی";
  controls.update();
  renderer.render(world,camera);
 }catch(err){
  console.error("3D city preview failed",err);
  loading.hidden=true;errorPanel.hidden=false;
  errorPanel.textContent="خطا در مرحله «"+currentStage+"»: "+(err?.message||"خطای ناشناخته")+"\n"+(err?.stack||"");
  status.textContent="خطا در ساخت محیط سه‌بعدی";
 }
}
start();