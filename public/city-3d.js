// Runtime v27: fixed 2.5D isometric map, visible mapped trees, and tree-source diagnostics.
import * as THREE from "three";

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
world.fog = new THREE.Fog("#cbd8cc", 32000, 65000);
const camera = new THREE.OrthographicCamera(-10500,10500,9000,-9000,0.1,80000);
// Fixed 2.5D isometric view: 45° azimuth and 35.264° elevation.
const ISO_HOME = new THREE.Vector3(12728,12728,12728);
camera.up.set(0,1,0);
camera.position.copy(ISO_HOME);
camera.zoom=1.15;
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
// Native iOS touch controls (Touch Events) plus mouse pan/wheel. Avoid OrbitControls.
const controls={minZoom:.2,maxZoom:240,target:new THREE.Vector3(0,0,0)};
const canvas=renderer.domElement;
let mousePointer=null,mousePrev=null;
let touchPrev=null,pinchStartDistance=0,pinchStartZoom=camera.zoom;
canvas.style.touchAction="none";
function setCameraZoom(value){
  camera.zoom=Math.max(controls.minZoom,Math.min(controls.maxZoom,value));
  camera.updateProjectionMatrix();
}
function distanceBetweenTouches(touches){
  if(!touches||touches.length<2)return 0;
  return Math.hypot(touches[0].clientX-touches[1].clientX,touches[0].clientY-touches[1].clientY);
}
function panCamera(dx,dy,rect){
  const unit=(camera.top-camera.bottom)/(camera.zoom*Math.max(1,rect.height));
  // Pan along the isometric screen axes, projected onto the city ground plane.
  camera.updateMatrixWorld();
  const screenRight=new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld,0);
  const screenUp=new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld,1);
  screenRight.y=0;screenUp.y=0;
  if(screenRight.lengthSq()<1e-8||screenUp.lengthSq()<1e-8)return;
  screenRight.normalize();screenUp.normalize();
  const shift=screenRight.multiplyScalar(-dx*unit).add(screenUp.multiplyScalar(dy*unit));
  camera.position.add(shift);
  controls.target.add(shift);
}
// iPhone/iPad: native touch events are more reliable than synthetic multi-pointer dolly.
canvas.addEventListener("touchstart",event=>{
  event.preventDefault();
  if(event.touches.length>=2){
    touchPrev=null;
    pinchStartDistance=Math.max(1,distanceBetweenTouches(event.touches));
    pinchStartZoom=camera.zoom;
  }else if(event.touches.length===1){
    touchPrev={x:event.touches[0].clientX,y:event.touches[0].clientY};
    pinchStartDistance=0;
  }
},{passive:false});
canvas.addEventListener("touchmove",event=>{
  event.preventDefault();
  if(event.touches.length>=2){
    const distance=distanceBetweenTouches(event.touches);
    if(pinchStartDistance>0&&distance>0)setCameraZoom(pinchStartZoom*distance/pinchStartDistance);
    return;
  }
  if(event.touches.length===1&&touchPrev){
    const touch=event.touches[0],rect=canvas.getBoundingClientRect();
    panCamera(touch.clientX-touchPrev.x,touch.clientY-touchPrev.y,rect);
    touchPrev={x:touch.clientX,y:touch.clientY};
  }
},{passive:false});
function finishTouch(event){
  if(!event.touches||event.touches.length===0){touchPrev=null;pinchStartDistance=0;pinchStartZoom=camera.zoom;}
  else if(event.touches.length===1){const t=event.touches[0];touchPrev={x:t.clientX,y:t.clientY};pinchStartDistance=0;}
}
canvas.addEventListener("touchend",finishTouch,{passive:true});
canvas.addEventListener("touchcancel",finishTouch,{passive:true});
// Desktop mouse pan.
canvas.addEventListener("pointerdown",event=>{
  if(event.pointerType!=="mouse")return;
  mousePointer=event.pointerId;mousePrev={x:event.clientX,y:event.clientY};
  try{canvas.setPointerCapture(event.pointerId);}catch{}
});
canvas.addEventListener("pointermove",event=>{
  if(event.pointerType!=="mouse"||mousePointer!==event.pointerId||!mousePrev)return;
  const rect=canvas.getBoundingClientRect();
  panCamera(event.clientX-mousePrev.x,event.clientY-mousePrev.y,rect);
  mousePrev={x:event.clientX,y:event.clientY};
});
function releaseMouse(event){if(mousePointer===event.pointerId){mousePointer=null;mousePrev=null;}}
canvas.addEventListener("pointerup",releaseMouse);
canvas.addEventListener("pointercancel",releaseMouse);
canvas.addEventListener("lostpointercapture",releaseMouse);
canvas.addEventListener("wheel",event=>{
  event.preventDefault();
  setCameraZoom(camera.zoom*Math.exp(-event.deltaY*.002));
},{passive:false});
const hemi = new THREE.HemisphereLight(0xe9f3eb,0x59665b,2.1); world.add(hemi);
const sun = new THREE.DirectionalLight(0xffe6bd,2.4); sun.position.set(-5000,9000,6000); world.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(24000,20000),new THREE.MeshStandardMaterial({color:"#a9b99f",roughness:1}));
ground.rotation.x=-Math.PI/2; ground.position.y=-.12; world.add(ground);
const cityGroup = new THREE.Group(); world.add(cityGroup);
// Traffic simulation intentionally omitted until explicit user approval.
const pmtiles = new PMTiles("/data/shahrud-city-map.pmtiles");
const edges=[], graph=new Map(), signals=new Map();
const treePositions=[], mappedSignalPoints=[], curbSegments=[], sidewalkSegments=[];
let svgTreeMarkerCount=0;
const treeFoliageInstances=[];
let treeTrunkInstances=null;
let lastTreeLodScale=0;
let currentStage = "راه‌اندازی موتور سه‌بعدی";
let allRoads=[];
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
function projectRing(ring){return (Array.isArray(ring)?ring:[]).filter(c=>Array.isArray(c)&&Number.isFinite(Number(c[0]))&&Number.isFinite(Number(c[1]))).map(([lon,lat])=>{const p=worldPoint(Number(lon),Number(lat));return [p.x,-p.z];});}
function addPolygonGeometry(geometryList,coordinates){
  if(!coordinates?.length)return;
  const outer=projectRing(coordinates[0]); if(outer.length<4)return;
  const shape=new THREE.Shape(); shape.moveTo(outer[0][0],outer[0][1]); for(let i=1;i<outer.length;i++)shape.lineTo(outer[i][0],outer[i][1]);
  for(let h=1;h<coordinates.length;h++){const ring=projectRing(coordinates[h]);if(ring.length<4)continue;const hole=new THREE.Path();hole.moveTo(ring[0][0],ring[0][1]);for(let i=1;i<ring.length;i++)hole.lineTo(ring[i][0],ring[i][1]);shape.holes.push(hole);}
  const g=new THREE.ExtrudeGeometry(shape,{depth:.24,bevelEnabled:false,steps:1,curveSegments:1});
  g.rotateX(-Math.PI/2);
  // Raised asphalt slab: visible vertical edge in the isometric view.
  g.translate(0,-.12,0);
  geometryList.push(g);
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
function buildRoadFallback(){
  const vertices=[],indices=[];
  for(const edge of edges){
    const width=Number.isFinite(edge.width)&&edge.width>=2.5&&edge.width<=40?edge.width:roadWidthMeters({highway:edge.highway});
    for(let i=1;i<edge.points.length;i++){
      const a=edge.points[i-1],b=edge.points[i],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
      if(!Number.isFinite(len)||len<.2)continue;
      const nx=-dz/len*width/2,nz=dx/len*width/2,base=vertices.length/3;
      vertices.push(a.x+nx,.025,a.z+nz,a.x-nx,.025,a.z-nz,b.x+nx,.025,b.z+nz,b.x-nx,.025,b.z-nz);
      indices.push(base,base+1,base+2,base+2,base+1,base+3);
    }
  }
  if(!indices.length)return false;
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:"#515956",roughness:.98,side:THREE.DoubleSide}));
  mesh.position.y=.015;cityGroup.add(mesh);
  console.warn("Road surface polygons unavailable; rendered asphalt ribbons from road centerlines.");
  return true;
}
function addRoadLine(feature,signature){
  const rawCoords=feature.geometry?.coordinates;if(!Array.isArray(rawCoords))return;const coords=rawCoords.filter(c=>Array.isArray(c)&&Number.isFinite(Number(c[0]))&&Number.isFinite(Number(c[1])));if(coords.length<2)return;
  const highway=feature.properties?.highway;if(!["motorway","trunk","primary","secondary","tertiary","unclassified","residential","living_street","service"].includes(highway))return;
  const points=coords.map(([lon,lat])=>worldPoint(lon,lat));
  collectMappedSidewalks(feature,points);
  // Road markings are intentionally omitted to preserve the clean street style requested.
  let length=0;for(let i=1;i<points.length;i++)length+=Math.hypot(points[i].x-points[i-1].x,points[i].z-points[i-1].z);
  if(length<45)return;
  const startNode=nodeKey(points[0]),endNode=nodeKey(points.at(-1));
  if(startNode===endNode)return;
  const cumulative=[0];for(let i=1;i<points.length;i++)cumulative.push(cumulative[i-1]+Math.hypot(points[i].x-points[i-1].x,points[i].z-points[i-1].z));
  const edge={id:signature,points,length,cumulative,startNode,endNode,highway,width:roadWidthMeters(feature.properties),weight:({motorway:1,trunk:1.1,primary:1.2,secondary:1.3,tertiary:1.5,unclassified:1.8,residential:2, living_street:2.2,service:2.4})[highway]||1.7};
  edges.push(edge);addToGraph(edge);
}
function tileFeatures(tile,x,y,z,layerName){
  const layer=tile.layers?.[layerName];if(!layer)return [];
  const out=[];for(let i=0;i<layer.length;i++){try{out.push(layer.feature(i).toGeoJSON(x,y,z));}catch{}}
  return out;
}
async function loadCity(){
  currentStage = "دریافت کاشی‌های نقشه";
  try{
    await loadTreesFromBaseSvg();
  }catch(treeError){
    treePositions.length=0;
    console.warn("Optional SVG tree overlay unavailable; continuing with vector road tiles.",treeError);
  }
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
    try{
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
    }catch(tileError){
      failed++;
      console.warn("Skipping malformed vector tile",item.x,item.y,tileError);
    }
  }
  let asphaltReady=false;
  if(roadGeometries.length){
    const valid=roadGeometries.filter(g=>g?.attributes?.position?.count>=3);
    const merged=valid.length?mergeGeometries(valid,false):null;
    if(merged){
      const asphalt=new THREE.Mesh(merged,new THREE.MeshStandardMaterial({color:"#515956",roughness:.96,metalness:0,side:THREE.DoubleSide}));
      cityGroup.add(asphalt);asphaltReady=true;
    }
    roadGeometries.forEach(g=>g?.dispose?.());
  }
  currentStage = "ساخت آسفالت، جدول و پیاده‌رو";
  if(!asphaltReady)asphaltReady=buildRoadFallback();
  buildRoadDetails();
  allRoads=edges.filter(e=>e.length>100);
  if(!tilesWithData)throw new Error("هیچ کاشی نقشه از مسیر /data/shahrud-city-map.pmtiles دریافت نشد. تعداد خطاها: "+failed+"؛ مسیر فایل یا پاسخ سرور را بررسی می‌کنیم.");
  if(!allRoads.length)throw new Error("داده دریافت شد ("+tilesWithData+" کاشی)، اما لایه roads یا هندسه LineString در آن پیدا نشد. تعداد سطح‌های آسفالت: "+surfaceCount);
  currentStage = "ساخت مدل درخت‌ها";
  if(treePositions.length)buildTreeModels();
  buildAdminPlants();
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
  const groupPattern = /<g\b[^>]*>/g;
  let match;
  while((match=groupPattern.exec(svg))!==null){
    const tag=match[0];
    if(!/\bclass="[^"]*\btree-2-5d\b[^"]*"/.test(tag)) continue;
    const transform=tag.match(/\btransform="translate\(\s*([0-9.]+)[,\s]+([0-9.]+)\s*\)\s*scale\(\s*([0-9.]+)\s*\)"/);
    if(!transform) continue;
    const x=Number(transform[1]), y=Number(transform[2]);
    if(!Number.isFinite(x)||!Number.isFinite(y)) continue;
    const lon=bounds.west+(x/6000)*(bounds.east-bounds.west);
    const lat=bounds.north-(y/5004)*(bounds.north-bounds.south);
    const p=worldPoint(lon,lat);
    const key=Math.round(p.x/2)+":"+Math.round(p.z/2);
    if(!seen.has(key)){seen.add(key);treePositions.push(p);svgTreeMarkerCount++;}
  }
  // Tree decorations are optional. A mismatch in SVG group markup must never
  // prevent the essential road network from rendering.
  if(!treePositions.length) console.warn("No tree markers found in the base SVG; continuing with roads.");
}

function collectTreeRow(coords, seen){
  if(!Array.isArray(coords)||coords.length<2)return;
  const pts=coords.filter(c=>Array.isArray(c)&&Number.isFinite(Number(c[0]))&&Number.isFinite(Number(c[1]))).map(([lon,lat])=>worldPoint(Number(lon),Number(lat)));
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
  // Twelve distinct low-poly tree silhouettes, distributed deterministically
  // across mapped tree locations. Instancing keeps the city scene lightweight.
  const trunkGeometry=new THREE.CylinderGeometry(.16,.28,2.9,7);
  const trunkMaterial=new THREE.MeshStandardMaterial({color:"#725039",roughness:1});
  const trunks=new THREE.InstancedMesh(trunkGeometry,trunkMaterial,treePositions.length);
  const dummy=new THREE.Object3D();
  const variants=[
    {color:"#477c49",parts:[["sphere",0,4.35,0,2.15,1.8,2],["sphere",-1.05,4.8,.15,1.35,1.3,1.35],["sphere",1,4.7,-.12,1.3,1.25,1.35]]},
    {color:"#285f45",parts:[["cone",0,3.8,0,1.75,2.35,1.75],["cone",0,5,0,1.35,2,1.35],["cone",0,6,0,.9,1.55,.9]]},
    {color:"#648b4e",parts:[["sphere",0,4.55,0,2.6,.72,2.35],["sphere",0,5,0,1.85,.85,1.75]]},
    {color:"#34714f",parts:[["cone",0,4.5,0,1.15,3.8,1.15],["cone",0,5.45,0,.83,2.8,.83]]},
    {color:"#bb783c",parts:[["sphere",0,4.3,0,1.95,1.8,1.9],["sphere",-.9,4.8,.2,1.15,1.1,1.2],["sphere",.9,4.75,-.1,1.15,1.05,1.2]]},
    {color:"#668c4c",parts:[["sphere",0,4.65,0,1.9,1.35,1.9],["sphere",-1,3.9,0,.55,1.8,.65],["sphere",1,3.85,.1,.55,1.85,.65],["sphere",0,3.8,1,.6,1.75,.55]]},
    {color:"#d58b9c",parts:[["sphere",0,4.5,0,1.9,1.7,1.9],["sphere",-1,4.9,.2,1,1,1],["sphere",1,4.85,-.15,1,1,1]]},
    {color:"#244f3c",parts:[["cone",0,4,0,1.65,2.5,1.65],["cone",0,5.1,0,1.2,2,1.2]]},
    {color:"#b2a34d",parts:[["sphere",0,4.4,0,1.95,1.7,1.9],["sphere",-.9,4.8,.1,1.1,1.1,1.1],["sphere",.9,4.8,-.1,1.1,1.1,1.1]]},
    {color:"#39734b",parts:[["cone",0,4.2,0,1.35,3.1,1.35],["cone",0,5.35,0,.95,2.5,.95],["cone",0,6.2,0,.58,1.7,.58]]},
    {color:"#e5b3b0",parts:[["sphere",0,4.65,0,1.7,1.55,1.7],["sphere",-.85,4.95,.15,.95,.9,.95],["sphere",.85,4.95,-.15,.95,.9,.95]]},
    {color:"#66865b",parts:[["sphere",0,4.8,0,.92,2.65,.92],["sphere",0,5.8,0,.72,1.8,.72]]}
  ];
  treePositions.forEach((p,i)=>{
    const scale=.82+((i*37)%11)/30;
    dummy.position.set(p.x,1.45*scale,p.z);
    dummy.scale.set(scale,scale,scale);
    dummy.rotation.set(0,(i*2.399)%Math.PI,0);
    dummy.updateMatrix();
    trunks.setMatrixAt(i,dummy.matrix);
  });
  trunks.instanceMatrix.needsUpdate=true;
  treeTrunkInstances=trunks;
  cityGroup.add(trunks);
  variants.forEach((variant,typeIndex)=>{
    const indices=[];
    for(let i=typeIndex;i<treePositions.length;i+=variants.length)indices.push(i);
    if(!indices.length)return;
    const material=new THREE.MeshStandardMaterial({color:variant.color,roughness:.96});
    variant.parts.forEach((part)=>{
      const [shape,ox,oy,oz,sx,sy,sz]=part;
      const geometry=shape==="cone"?new THREE.ConeGeometry(1,2,8):new THREE.SphereGeometry(1,10,8);
      const mesh=new THREE.InstancedMesh(geometry,material,indices.length);
      indices.forEach((treeIndex,j)=>{
        const p=treePositions[treeIndex],scale=.82+((treeIndex*37)%11)/30;
        dummy.position.set(p.x+ox*scale,oy*scale,p.z+oz*scale);
        dummy.scale.set(sx*scale,sy*scale,sz*scale);
        dummy.rotation.set(0,(treeIndex*2.399)%Math.PI,0);
        dummy.updateMatrix();
        mesh.setMatrixAt(j,dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate=true;
      cityGroup.add(mesh);
      treeFoliageInstances.push({mesh,indices,part});
    });
  });
  updateTreeLod(true);
}

function updateTreeLod(force=false){
  if(!treeFoliageInstances.length)return;
  const height=renderer.domElement.clientHeight||700;
  const worldPerPixel=(camera.top-camera.bottom)/(Math.max(.2,camera.zoom)*height);
  // Keep mapped trees legible in the city overview, then return to natural
  // dimensions as the camera zooms in. Trunks and planting coordinates stay fixed.
  const lodScale=Math.max(1,Math.min(8,(worldPerPixel*2.5)/2));
  if(!force&&Math.abs(lodScale-lastTreeLodScale)<.08)return;
  lastTreeLodScale=lodScale;
  const dummy=new THREE.Object3D();
  // At the city overview, real-world tree dimensions fall below one screen pixel.
  // Scale the complete tree (including trunk and vertical canopy dimensions) as
  // a coherent 2.5D map symbol; return smoothly to natural size when zooming in.
  if(treeTrunkInstances){
    treePositions.forEach((p,i)=>{
      const scale=(.82+((i*37)%11)/30)*lodScale;
      dummy.position.set(p.x,1.45*scale,p.z);
      dummy.scale.setScalar(scale);
      dummy.rotation.set(0,(i*2.399)%Math.PI,0);
      dummy.updateMatrix();
      treeTrunkInstances.setMatrixAt(i,dummy.matrix);
    });
    treeTrunkInstances.instanceMatrix.needsUpdate=true;
  }
  for(const entry of treeFoliageInstances){
    const [shape,ox,oy,oz,sx,sy,sz]=entry.part;
    entry.indices.forEach((treeIndex,j)=>{
      const p=treePositions[treeIndex],scale=(.82+((treeIndex*37)%11)/30)*lodScale;
      dummy.position.set(p.x+ox*scale,oy*scale,p.z+oz*scale);
      dummy.scale.set(sx*scale,sy*scale,sz*scale);
      dummy.rotation.set(0,(treeIndex*2.399)%Math.PI,0);
      dummy.updateMatrix();
      entry.mesh.setMatrixAt(j,dummy.matrix);
    });
    entry.mesh.instanceMatrix.needsUpdate=true;
  }
}

function buildAdminPlants(){
  let placements=[];
  try{placements=JSON.parse(localStorage.getItem("shahrud-streetscape-draft-v1")||"[]");}catch{placements=[];}
  const placementItems=Array.isArray(placements)?placements:(Array.isArray(placements?.items)?placements.items:[]);
  const plants=placementItems.filter(item=>item&&item.kind==="plant"&&Number.isFinite(Number(item.x))&&Number.isFinite(Number(item.y)));
  const palette=["#c84d67","#d65b78","#f2eee2","#8872b6","#e9a72f","#d85c91","#8c79c5","#d64c45","#f1c84a","#d77b37","#39734b","#75965a","#47764b","#315f43","#4e8c53","#668b52","#9b9b75","#72945d","#8ba16b","#56854b"];
  const sphere=new THREE.SphereGeometry(1,8,6);
  plants.forEach(item=>{
    const lon=54.91426356888572+(item.x/6000)*(55.02625404045267-54.91426356888572);
    const lat=36.44884374325922-(item.y/5004)*(36.44884374325922-36.373672742773905);
    const p=worldPoint(lon,lat),modelId=String(item.model||"plant-1"),n=Math.max(1,Math.min(20,Number(modelId.split("-")[1])||1));
    const scale=Math.max(.5,Math.min(2.2,Number(item.scale)||1));
    const group=new THREE.Group();group.position.set(p.x,.12,p.z);group.rotation.y=(Number(item.rotation)||0)*Math.PI/180;
    const green=new THREE.MeshStandardMaterial({color:n===12?"#e1dfbd":n===17?"#9b9b75":"#527e49",roughness:1});
    const bloom=new THREE.MeshStandardMaterial({color:palette[n-1],roughness:.9});
    const stem=new THREE.Mesh(new THREE.CylinderGeometry(.035,.055,.65,5),green);stem.position.y=.33;group.add(stem);
    if(n>=11&&n<=17){
      const count=n===13?5:3;
      for(let i=0;i<count;i++){
        const bush=new THREE.Mesh(sphere,green);bush.scale.set((n===14?.42:.5)*scale,(n===14?.8:.55)*scale,(n===14?.42:.5)*scale);
        bush.position.set((i-(count-1)/2)*.48*scale,.55*scale+(i%2)*.12,.0);group.add(bush);
      }
      if(n===12){const pale=new THREE.Mesh(sphere,new THREE.MeshStandardMaterial({color:"#e8e1c4"}));pale.scale.set(.55,.38,.55);pale.position.y=.85;group.add(pale);}
      if(n===18){for(let i=0;i<9;i++){const blade=new THREE.Mesh(new THREE.ConeGeometry(.08,.9,5),green);blade.position.set(Math.sin(i*2.4)*.3,.55,Math.cos(i*2.4)*.3);blade.rotation.z=(i%2?.28:-.28);group.add(blade);}}
    }else{
      const count=n===4?9:7;
      for(let i=0;i<count;i++){
        const a=i*Math.PI*2/count;
        const petal=new THREE.Mesh(sphere,bloom);petal.scale.set(.19*scale,.12*scale,.32*scale);
        petal.position.set(Math.cos(a)*.25*scale,.82*scale,Math.sin(a)*.25*scale);
        petal.rotation.y=-a;group.add(petal);
      }
      const center=new THREE.Mesh(sphere,new THREE.MeshStandardMaterial({color:"#e9c85d"}));center.scale.set(.15,.12,.15);center.position.y=.84*scale;group.add(center);
      const leaf=new THREE.Mesh(sphere,green);leaf.scale.set(.24,.09,.12);leaf.position.set(.22,.38,.05);group.add(leaf);
    }
    group.scale.setScalar(scale);cityGroup.add(group);
  });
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
    const pole=new THREE.Mesh(poleGeometry,poleMaterial);pole.position.set(x,1.9,z);cityGroup.add(pole);
    const box=new THREE.Mesh(boxGeometry,boxMaterial);box.position.set(x+.45,3.2,z);cityGroup.add(box);
    const lamps=[];for(let i=0;i<3;i++){const lamp=new THREE.Mesh(new THREE.SphereGeometry(.22,8,6),new THREE.MeshBasicMaterial({color:i===0?"#d34c3d":"#33443b"}));lamp.position.set(x+.45,3.75-i*.55,z+.34);cityGroup.add(lamp);lamps.push(lamp);}
    signals.set(nearest,{lamps,phase:(count*1.73)%8,source:"mapped-osm-traffic-signal"});count++;
  }
}
function makeProfileGeometry(points,depth,bevel=0){
  const shape=new THREE.Shape();shape.moveTo(points[0][0],points[0][1]);
  for(let i=1;i<points.length;i++)shape.lineTo(points[i][0],points[i][1]);
  shape.closePath();
  const geometry=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:bevel>0,bevelSegments:1,steps:1,bevelSize:bevel,bevelThickness:bevel,curveSegments:2});
  geometry.translate(0,0,-depth/2);
  return geometry;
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
function animate(){
  requestAnimationFrame(animate);
  updateTreeLod();
  renderer.render(world,camera);
}
const clock=new THREE.Clock();
function resize(){const w=$("#world-canvas").clientWidth,h=$("#world-canvas").clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);const aspect=w/h;const half=aspect<.8?11500:9000;camera.left=-half*aspect;camera.right=half*aspect;camera.top=half;camera.bottom=-half;camera.updateProjectionMatrix();}
window.addEventListener("resize",resize);
window.visualViewport?.addEventListener("resize",resize);
if(typeof ResizeObserver!=="undefined"){const worldResizeObserver=new ResizeObserver(resize);worldResizeObserver.observe($("#world-canvas"));}
resize();

$("#zoom-in").addEventListener("click",()=>setCameraZoom(camera.zoom*1.6));
$("#zoom-out").addEventListener("click",()=>setCameraZoom(camera.zoom/1.6));
$("#reset-camera").addEventListener("click",()=>{controls.target.set(0,0,0);camera.position.copy(ISO_HOME);camera.up.set(0,1,0);camera.lookAt(controls.target);camera.zoom=1.15;camera.updateProjectionMatrix();});
// Vehicle simulation and traffic controls are deliberately disabled by product decision.
async function start(){
 try{
  status.textContent="در حال دریافت داده‌های شهر";
  currentStage = "بارگذاری نقشه و مدل‌ها";
  const result=await loadCity();
  loading.hidden=true;
  status.textContent="محیط سه‌بعدی آماده است";
  detail.textContent=fmt(result.tiles)+" کاشی · "+fmt(result.roadCount)+" مسیر · "+fmt(result.curbCount)+" قطعه جدول · "+fmt(result.sidewalkCount)+" قطعه پیاده‌رو · "+fmt(result.treeCount)+" درخت ("+fmt(svgTreeMarkerCount)+" نشانگر وکتوری) · خطا: "+fmt(result.failedTiles);
  // Continuous render loop is required for camera gestures and zoom controls.
  currentStage = "شروع رندر مداوم سه‌بعدی";
  animate();
 }catch(err){
  console.error("3D city preview failed",err);
  loading.hidden=true;errorPanel.hidden=false;
  errorPanel.textContent="خطا در مرحله «"+currentStage+"»: "+(err?.message||"خطای ناشناخته")+"\n"+(err?.stack||"");
  status.textContent="خطا در ساخت محیط سه‌بعدی";
 }
}
start();