(() => {
const $=s=>document.querySelector(s), STORAGE="shahrud-streetscape-draft-v1";
const catalog={
 tree:[["tree-1","چنار پهن‌تاج",""],["tree-2","کاج نواری",""],["tree-3","اقاقیای چتری",""],["tree-4","سرو ستونی",""],["tree-5","درخت پاییزی",""]],
 curb:[["curb-1","سنگ گرانیتی روشن",""],["curb-2","بتن شیاردار",""],["curb-3","سنگ بازالت تیره",""],["curb-4","جدول سنگی کرم",""],["curb-5","آجر قزاقی",""]],
 pole:[["pole-1","تیر بتنی با بازوی چراغ",""],["pole-2","پایه فلزی گالوانیزه",""],["pole-3","تیر چوبی شبکه برق",""],["pole-4","تیر دوبازو خیابانی",""],["pole-5","پایه مدرن کوتاه",""]],
 "park-light":[["light-1","چراغ فانوسی کلاسیک",""],["light-2","چراغ کاسه‌ای پارکی",""],["light-3","چراغ دوشاخه",""],["light-4","چراغ کوتاه مسیر",""],["light-5","چراغ LED مدرن",""]]
};
const colors={"tree-1":"#548b4c","tree-2":"#39734a","tree-3":"#7b9b45","tree-4":"#4d9870","tree-5":"#bd7845","curb-1":"#e7e1d2","curb-2":"#858b89","curb-3":"#555b59","curb-4":"#c8b99a","curb-5":"#a96d55","pole-1":"#858b87","pole-2":"#4d5552","pole-3":"#876b4e","pole-4":"#68716d","pole-5":"#596b65","light-1":"#c8a55e","light-2":"#e2c47e","light-3":"#d4b16a","light-4":"#f2d78c","light-5":"#e8c56d"};
function assetSvg(id){
const start='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 76" width="64" height="76"><ellipse cx="32" cy="68" rx="22" ry="5" fill="#26352e" opacity=".22"/>';
const shapes={
"tree-1":'<path d="M29 66h7V43h-7z" fill="#795b3d"/><path d="M32 5 18 17 10 34l9 15 13 5 15-6 8-16-9-17z" fill="#245b3c" stroke="#19452f" stroke-width="2"/><path d="m32 9-9 12 9 10 10-10z" fill="#5b9960"/><path d="m19 31 13-7 13 9-7 13-16-2z" fill="#3c7b4c"/>',
"tree-2":'<path d="M29 67h6V18h-6z" fill="#765b40"/><path d="m32 4-15 20h8L13 37h13L14 51h36L38 37h13L39 24h8z" fill="#1e5b43" stroke="#174432" stroke-width="2"/><path d="m32 8-6 14h12zM32 27l-10 10h20zM32 42l-10 8h20z" fill="#4e9465"/>',
"tree-3":'<path d="M29 67h7V40h-7z" fill="#795d3f"/><path d="M32 9c-9 0-19 8-20 19-1 10 7 20 20 21 14 0 21-10 20-21C51 17 42 9 32 9z" fill="#5d8844" stroke="#365d36" stroke-width="2"/><path d="M17 25q8-12 17-8M27 43q12 4 20-7" fill="none" stroke="#a9c278" stroke-width="3"/>',
"tree-4":'<path d="M29 67h7V24h-7z" fill="#76583c"/><path d="M32 3 19 29l8-2-9 15 14-4 14 4-9-15 8 2z" fill="#28664b" stroke="#1b4c38" stroke-width="2"/><path d="m32 9-6 17h12zM32 27l-8 13h16z" fill="#6ba176"/>',
"tree-5":'<path d="M29 67h7V43h-7z" fill="#77563b"/><path d="M32 7 16 18 11 34l10 15 13 4 15-8 5-15-9-17z" fill="#b96d36" stroke="#834b2b" stroke-width="2"/><path d="m32 12-9 13 10 8 11-11z" fill="#d89a4c"/>',
"pole-1":'<path d="M28 66h8V17h-8z" fill="#aeb6b2" stroke="#5d6762" stroke-width="2"/><path d="M17 17h30v5H17z" fill="#69736e"/><path d="M20 17v-6h7v6M37 17v-6h7v6" fill="none" stroke="#59645f" stroke-width="3"/><path d="M31 8h16l4 4H31z" fill="#e3c77e" stroke="#8e794b"/>',
"pole-2":'<path d="M29 67 31 9h4l2 58z" fill="#6e7774" stroke="#414b47" stroke-width="1.5"/><path d="M18 18h28v4H18z" fill="#4c5752"/><path d="M20 17v-4h5v4M39 17v-4h5v4" fill="none" stroke="#4c5752" stroke-width="2"/><path d="M34 9h17l-3 5H34z" fill="#e8d18c"/>',
"pole-3":'<path d="M28 67 26 12h8l2 55z" fill="#916c48" stroke="#61472f" stroke-width="2"/><path d="M15 17h34v4H15z" fill="#765437"/><path d="M18 17v-5h5v5M41 17v-5h5v5" fill="none" stroke="#5d432c" stroke-width="2"/>',
"pole-4":'<path d="M29 67V10h6v57z" fill="#717c77"/><path d="M7 17h50v4H7z" fill="#4b5752"/><path d="M10 17v-5h6v5M48 17v-5h6v5" fill="none" stroke="#46524d" stroke-width="2"/><path d="M11 12h8l-2 5h-6zM45 12h8l-2 5h-6z" fill="#e2c47d"/>',
"pole-5":'<path d="M29 67 31 21h4l1 46z" fill="#526f68" stroke="#334d47" stroke-width="1.5"/><path d="M32 22 17 14l2-3 16 8z" fill="#526f68"/><path d="M15 8h10l-2 7H13z" fill="#e5d39a"/>',
"light-1":'<path d="M29 67V19h6v48" fill="#6b716b"/><path d="M25 20h14l-2-6h-10z" fill="#c6a65f"/><path d="M23 13h18l-3-7H26z" fill="#d8bd79" stroke="#927744" stroke-width="2"/><path d="M25 14h14v8H25z" fill="#f3df9e"/>',
"light-2":'<path d="M30 67V22h4v45" fill="#65736b"/><path d="M17 22q15-13 30 0l-4 5H21z" fill="#536b60" stroke="#344b41" stroke-width="2"/><path d="M22 22q10-8 20 0l-3 7H25z" fill="#f0d98f"/>',
"light-3":'<path d="M30 67V16h4v51" fill="#5d7068"/><path d="M32 20 17 10M32 20 48 10" stroke="#58685f" stroke-width="3"/><path d="M10 8h13l-2 7H12zM42 8h13l-2 7H44z" fill="#e4cc89" stroke="#8e7c51"/>',
"light-4":'<path d="M27 67V40h10v27z" fill="#65756d"/><path d="M24 40h16l-3-9h-10z" fill="#e6d39c"/><path d="M23 31h18l-4-5H27z" fill="#536d60"/>',
"light-5":'<path d="M29 67V17h6v50z" fill="#5b716a"/><path d="M23 18 32 6l9 12-3 5H26z" fill="#d7e4dc" stroke="#6e8579" stroke-width="2"/>',
"curb-1":'<path d="M7 48 32 34l25 14-25 14z" fill="#777d78"/><path d="M7 42 32 28l25 14-25 14z" fill="#e1dccd" stroke="#8c9088"/><path d="m7 42 25 14 25-14" fill="none" stroke="#fff" stroke-width="2"/>',
"curb-2":'<path d="M7 48 32 34l25 14-25 14z" fill="#555e5a"/><path d="M7 41 32 27l25 14-25 14z" fill="#9da39f" stroke="#656e69"/><path d="M14 41 39 27M24 47 49 33" stroke="#d8dcd8" stroke-width="1.5"/>',
"curb-3":'<path d="M7 48 32 34l25 14-25 14z" fill="#343d39"/><path d="M7 41 32 27l25 14-25 14z" fill="#555f5b" stroke="#2e3834"/>',
"curb-4":'<path d="M7 48 32 34l25 14-25 14z" fill="#8e8067"/><path d="M7 41 32 27l25 14-25 14z" fill="#d5c5a5" stroke="#a39477"/><path d="M7 41h50" stroke="#f4e7ca" stroke-width="2"/>',
"curb-5":'<path d="M7 48 32 34l25 14-25 14z" fill="#744b3c"/><path d="M7 41 32 27l25 14-25 14z" fill="#b77b5d" stroke="#80543f"/><path d="m19 34 25 14m-12-21v28" stroke="#e1b095" stroke-width="1.5"/>'
};
return start+(shapes[id]||"")+ "</svg>";
}
let kind="tree",model=catalog.tree[0][0],items=[],selected=null,drawing=false,path=[],map,layerGroup;
try{items=JSON.parse(localStorage.getItem(STORAGE)||"[]")}catch{items=[]}
function save(){localStorage.setItem(STORAGE,JSON.stringify(items));$("#save-state").textContent="ذخیره شد در این مرورگر";renderCounts()}
function renderCounts(){$("#counts").textContent=items.length+" عنصر ثبت شده · "+items.filter(x=>x.kind==="tree").length+" درخت · "+items.filter(x=>x.kind==="curb").length+" مسیر جدول"}
function renderCatalog(){$("#catalog-title").textContent="مدل‌های "+({tree:"درخت",curb:"جدول",pole:"تیر برق","park-light":"چراغ پارکی"}[kind]);$("#catalog").innerHTML="";catalog[kind].forEach(([id,name])=>{const b=document.createElement("button");b.className="model"+(model===id?" active":"");b.innerHTML='<span class="preview">'+assetSvg(id)+'</span><b>'+name+'</b><small>'+id+'</small>';b.onclick=()=>{model=id;renderCatalog()};$("#catalog").append(b)})}
function icon(item){const el=document.createElement("div");el.className="asset-marker"+(selected===item.id?" selected":"");el.innerHTML=assetSvg(item.model);el.style.transform="rotate("+item.rotation+"deg) scale("+item.scale+")";return L.divIcon({className:"asset-div-icon",html:el.outerHTML,iconSize:[48,58],iconAnchor:[24,48]})}
function draw(){layerGroup.clearLayers();items.forEach(item=>{if(item.kind==="curb"){const opts={color:colors[item.model],weight:Math.max(4,7*item.scale),opacity:.98,lineCap:"square",lineJoin:"round",className:"curb-line"};L.polyline(item.path,opts).addTo(layerGroup).on("click",()=>select(item.id));L.polyline(item.path,{color:"#fff",weight:1,opacity:.35,interactive:false}).addTo(layerGroup)}else{const marker=L.marker([item.lat,item.lng],{icon:icon(item),draggable:true}).addTo(layerGroup);marker.on("click",()=>select(item.id));marker.on("dragend",e=>{const p=e.target.getLatLng();item.lat=p.lat;item.lng=p.lng;save();draw()})}});if(drawing&&path.length){L.polyline(path,{color:"#d5a74e",weight:5,dashArray:"7 7"}).addTo(layerGroup);path.forEach(p=>L.circleMarker(p,{radius:4,color:"#fff",weight:2,fillColor:"#b88d42",fillOpacity:1}).addTo(layerGroup))}}
function select(id){selected=id;const item=items.find(x=>x.id===id);$("#delete").disabled=!item;$("#duplicate").disabled=!item;$("#scale").value=Math.round((item?.scale||1)*100);$("#rotation").value=item?.rotation||0;$("#scale-value").textContent=$("#scale").value+"٪";$("#rotation-value").textContent=$("#rotation").value+"°";draw()}
function addPoint(latlng){if(drawing){path.push([latlng.lat,latlng.lng]);$("#curb-finish").disabled=path.length<2;$("#curb-undo").disabled=!path.length;draw();return}if(kind==="curb"){alert("برای جدول‌کشی از دکمهٔ «شروع مسیر جدول» استفاده کن.");return}const item={id:crypto.randomUUID(),kind,model,lat:latlng.lat,lng:latlng.lng,scale:1,rotation:0};items.push(item);save();select(item.id)}
async function loadLeaflet(){
  if(window.L)return;
  const cssSources=[
    "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css",
    "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css",
    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.css"
  ];
  let cssLoaded=false;
  for(const href of cssSources){
    try{
      await new Promise((resolve,reject)=>{
        const link=document.createElement("link");
        link.rel="stylesheet";link.href=href;
        link.onload=resolve;link.onerror=()=>{link.remove();reject(new Error("CSS failed"))};
        document.head.append(link);
      });
      cssLoaded=true;break;
    }catch{}
  }
  const jsSources=[
    "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js",
    "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js",
    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js"
  ];
  let lastError;
  for(const src of jsSources){
    try{
      await new Promise((resolve,reject)=>{
        const script=document.createElement("script");
        script.src=src;script.async=true;
        script.onload=resolve;script.onerror=()=>{script.remove();reject(new Error("JS failed: "+src))};
        document.head.append(script);
      });
      if(window.L){if(!cssLoaded)console.warn("Leaflet CSS could not be loaded");return}
    }catch(e){lastError=e}
  }
  throw new Error("کتابخانهٔ نقشه از سه منبع دریافت نشد. اینترنت/CDN مسدود است. "+(lastError?.message||""));
}
async function init(){try{await loadLeaflet();const cr=await fetch("/map-config.json",{cache:"no-store"});if(!cr.ok)throw new Error("تنظیمات نقشه دریافت نشد (HTTP "+cr.status+")");const cfg=await cr.json();const br=await fetch("/data/shahrud-city-base.json",{cache:"no-store"});if(!br.ok)throw new Error("مختصات نقشه دریافت نشد (HTTP "+br.status+")");const b=await br.json();const sw=b.southWest,ne=b.northEast;if(!Array.isArray(sw)||!Array.isArray(ne))throw new Error("مختصات محدوده نقشه نامعتبر است");map=L.map("admin-map",{maxZoom:22}).setView([36.4195,54.965],14);layerGroup=L.layerGroup().addTo(map);const bounds=L.latLngBounds(L.latLng(sw[0],sw[1]),L.latLng(ne[0],ne[1]));const url=cfg.citySvgUrl||"/data/shahrud-city-base.svg";const overlay=L.imageOverlay(url,bounds);overlay.on("load",()=>{$("#map-status").textContent="نقشهٔ پایه بارگذاری شد";map.fitBounds(bounds);setTimeout(()=>map.invalidateSize(),150)});overlay.on("error",()=>{$("#map-status").textContent="تصویر نقشه دریافت نشد: "+url;console.error("SVG overlay load failed",url)});overlay.addTo(map);map.on("click",e=>addPoint(e.latlng));draw();renderCounts();setTimeout(()=>map.invalidateSize(),300)}catch(e){console.error("Admin map initialization",e);$("#map-status").textContent=e.message||"نقشه بارگذاری نشد"}}
document.querySelectorAll(".tab").forEach(b=>b.onclick=()=>{document.querySelectorAll(".tab").forEach(x=>x.classList.toggle("active",x===b));kind=b.dataset.kind;model=catalog[kind][0][0];renderCatalog();if(kind==="curb")$("#curb-start").focus()});
$("#scale").oninput=e=>{const item=items.find(x=>x.id===selected);if(item){item.scale=+e.target.value/100;$("#scale-value").textContent=e.target.value+"٪";save();draw()}};
$("#rotation").oninput=e=>{const item=items.find(x=>x.id===selected);if(item&&item.kind!=="curb"){item.rotation=+e.target.value;$("#rotation-value").textContent=e.target.value+"°";save();draw()}};
$("#delete").onclick=()=>{items=items.filter(x=>x.id!==selected);selected=null;select(null);save();draw()};
$("#duplicate").onclick=()=>{const item=items.find(x=>x.id===selected);if(!item)return;const copy=JSON.parse(JSON.stringify(item));copy.id=crypto.randomUUID();if(copy.kind==="curb")copy.path=copy.path.map(([a,b])=>[a+0.00008,b+0.00008]);else{copy.lat+=0.00008;copy.lng+=0.00008}items.push(copy);save();select(copy.id)};
$("#curb-start").onclick=()=>{kind="curb";document.querySelectorAll(".tab").forEach(x=>x.classList.toggle("active",x.dataset.kind==="curb"));model=model.startsWith("curb-")?model:"curb-1";renderCatalog();drawing=true;path=[];map.getContainer().style.cursor="crosshair";$("#curb-finish").disabled=true;$("#curb-undo").disabled=true;$("#curb-start").textContent="ترسیم فعال است"};
$("#curb-undo").onclick=()=>{path.pop();$("#curb-finish").disabled=path.length<2;$("#curb-undo").disabled=!path.length;draw()};
$("#curb-finish").onclick=()=>{if(path.length<2)return;const item={id:crypto.randomUUID(),kind:"curb",model,path:path.slice(),scale:1,rotation:0,spacing:+$("#curb-spacing").value||2};items.push(item);drawing=false;path=[];map.getContainer().style.cursor="";$("#curb-start").textContent="شروع مسیر جدول";$("#curb-finish").disabled=true;$("#curb-undo").disabled=true;save();select(item.id)};
$("#export").onclick=()=>{const blob=new Blob([JSON.stringify({type:"ShahrudStreetscapeDraft",version:1,exportedAt:new Date().toISOString(),items},null,2)],{type:"application/json"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="shahrud-streetscape-draft.json";a.click();URL.revokeObjectURL(a.href)};
$("#import").onclick=()=>$("#import-file").click();
$("#import-file").onchange=async e=>{const file=e.target.files[0];if(!file)return;try{const data=JSON.parse(await file.text());if(data.type!=="ShahrudStreetscapeDraft"||!Array.isArray(data.items))throw Error();items=data.items;save();select(null);draw()}catch{alert("فایل پشتیبان معتبر نیست.")}e.target.value=""};
$("#clear-all").onclick=()=>{if(!confirm("همهٔ جانمایی‌های ذخیره‌شده در این مرورگر پاک شوند؟"))return;items=[];selected=null;save();select(null);draw()};
$("#map-status").textContent="در حال بارگذاری نقشه…";renderCatalog();init();
})();