const fileInput=document.querySelector("#geojson-file");
const statusEl=document.querySelector("#file-status");
const summary=document.querySelector("#qa-summary");
const exportButton=document.querySelector("#export-button");
const fitButton=document.querySelector("#fit-button");
const countEls={total:document.querySelector("#total-count"),roads:document.querySelector("#road-count"),buildings:document.querySelector("#building-count"),other:document.querySelector("#other-count")};
const map=L.map("review-map").setView([36.4195,54.965],14);
L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap contributors"}).addTo(map);
const geoLayer=L.geoJSON(null,{style:feature=>({color:feature?.properties?.highway?"#b18b4a":"#29443d",weight:feature?.properties?.highway?3:1.5,fillColor:feature?.properties?.building?"#c9bda7":"#9eb99d",fillOpacity:.42}),pointToLayer:(feature,latlng)=>L.circleMarker(latlng,{radius:5,color:"#29443d",weight:1,fillColor:"#b18b4a",fillOpacity:.9}),onEachFeature:(feature,layer)=>{const p=feature.properties||{};const name=p.name||p["name:fa"]||p.highway||p.building||p.amenity||"عارضه بدون نام";layer.bindPopup(String(name).slice(0,180));}}).addTo(map);
let accepted=null;
function fa(n){return new Intl.NumberFormat("fa-IR").format(n);}
function setSummary(title,message){summary.querySelector("strong").textContent=title;summary.querySelector("p").textContent=message;}
function walkCoords(coords,fn){if(!Array.isArray(coords))return;if(typeof coords[0]==="number"){fn(coords);return;}for(const item of coords)walkCoords(item,fn);}
function geometryValid(g){if(!g||!g.type||!g.coordinates)return false;let count=0,valid=true;walkCoords(g.coordinates,c=>{count++;if(c.length<2||!Number.isFinite(c[0])||!Number.isFinite(c[1])||c[0]<-180||c[0]>180||c[1]<-90||c[1]>90)valid=false;});return count>0&&valid;}
fileInput.addEventListener("change",async()=>{
 const file=fileInput.files?.[0];if(!file)return;
 statusEl.textContent="در حال خواندن فایل…";exportButton.disabled=true;fitButton.disabled=true;geoLayer.clearLayers();accepted=null;
 try{
  if(file.size>50*1024*1024)throw new Error("حجم فایل بیشتر از ۵۰ مگابایت است؛ برای آزمایش یک محدودهٔ کوچک‌تر استخراج کن.");
  const parsed=JSON.parse(await file.text());
  const features=parsed.type==="FeatureCollection"?parsed.features:parsed.type==="Feature"?[parsed]:null;
  if(!Array.isArray(features))throw new Error("ساختار فایل باید GeoJSON Feature یا FeatureCollection باشد.");
  let noGeom=0,badGeom=0,outside=0,roads=0,buildings=0,other=0;const good=[];
  for(const f of features){
   if(!f||f.type!=="Feature"||!f.geometry){noGeom++;continue;}
   if(!geometryValid(f.geometry)){badGeom++;continue;}
   let out=false;walkCoords(f.geometry.coordinates,c=>{if(c[1]<36.30||c[1]>36.52||c[0]<54.82||c[0]>55.12)out=true;});
   if(out)outside++;
   const p=f.properties||{};if(p.highway)roads++;else if(p.building)buildings++;else other++;good.push(f);
  }
  accepted={type:"FeatureCollection",features:good};geoLayer.addData(accepted);
  countEls.total.textContent=fa(features.length);countEls.roads.textContent=fa(roads);countEls.buildings.textContent=fa(buildings);countEls.other.textContent=fa(other);
  const bounds=geoLayer.getBounds();if(bounds.isValid())map.fitBounds(bounds.pad(.08),{maxZoom:18});
  statusEl.textContent=file.name+" · "+fa(file.size)+" بایت";
  setSummary("گزارش اولیهٔ بررسی","قابل نمایش: "+fa(good.length)+" | بدون هندسه: "+fa(noGeom)+" | هندسه/مختصات نامعتبر: "+fa(badGeom)+" | دارای مختصات خارج از کادر کنترل شاهرود: "+fa(outside)+". کادر کنترل صرفاً هشدار اولیه است و محدودهٔ رسمی شهر نیست.");
  exportButton.disabled=good.length===0;fitButton.disabled=!bounds.isValid();
 }catch(error){statusEl.textContent="خواندن فایل ناموفق بود";setSummary("خطا در فایل",error.message||"ساختار GeoJSON قابل خواندن نیست.");}
});
fitButton.addEventListener("click",()=>{const b=geoLayer.getBounds();if(b.isValid())map.fitBounds(b.pad(.08),{maxZoom:18});});
exportButton.addEventListener("click",()=>{if(!accepted)return;const blob=new Blob([JSON.stringify(accepted)],{type:"application/geo+json"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="shahrud-pilot-reviewed.geojson";a.click();URL.revokeObjectURL(url);});
setTimeout(()=>map.invalidateSize(),200);
