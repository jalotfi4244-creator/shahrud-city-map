(() => {
// Admin map editor: the same Leaflet projection and SVG bounds as the public map.
const $=s=>document.querySelector(s), STORAGE="shahrud-streetscape-draft-v1";
const catalog={
 tree:[["tree-1","چنار پهن‌تاج",""],["tree-2","کاج نواری",""],["tree-3","اقاقیای چتری",""],["tree-4","سرو ستونی",""],["tree-5","درخت پاییزی",""],["tree-6","بید مجنون",""],["tree-7","درخت شکوفه‌دار",""],["tree-8","سرو همیشه‌سبز",""],["tree-9","اقاقیای طلایی",""],["tree-10","سدر پهن‌برگ",""],["tree-11","درخت زینتی صورتی",""],["tree-12","صنوبر بلند",""]],
 curb:[["curb-1","سنگ گرانیتی روشن",""],["curb-2","بتن شیاردار",""],["curb-3","سنگ بازالت تیره",""],["curb-4","جدول سنگی کرم",""],["curb-5","آجر قزاقی",""]],
 pole:[["pole-1","تیر برق بتنی ساده",""],["pole-2","تیر برق بتنی کنفی",""],["pole-3","تیر بتنی چراغ‌دار",""],["pole-4","دکل فلزی مشبک فشارقوی",""],["pole-5","دکل فلزی سبک",""],["pole-6","تیر برق چوبی",""]],
 "park-light":[["light-1","چراغ خیابانی مدرن LED",""],["light-2","چراغ دوشاخه",""],["light-3","چراغ کلاسیک",""],["light-4","چراغ خورشیدی",""],["light-5","چراغ پروژکتوری چندگانه",""],["light-6","چراغ تزئینی",""]],
 plant:[["plant-1","رز بوته‌ای"],["plant-2","شمعدانی"],["plant-3","یاس"],["plant-4","اسطوخودوس"],["plant-5","همیشه‌بهار"],["plant-6","اطلسی"],["plant-7","زنبق"],["plant-8","کانا"],["plant-9","مینا"],["plant-10","داوودی"],["plant-11","شمشاد کروی"],["plant-12","شمشاد ابلق"],["plant-13","شمشاد کوتاه ردیفی"],["plant-14","شمشاد هرمی"],["plant-15","پیچ امین‌الدوله"],["plant-16","رزماری"],["plant-17","آرتمیسیا"],["plant-18","علف زینتی"],["plant-19","گل‌سنگ"],["plant-20","بوته گلدار"]].map(([id,name])=>[id,name,""])
};
const colors={"tree-1":"#548b4c","tree-2":"#39734a","tree-3":"#7b9b45","tree-4":"#4d9870","tree-5":"#bd7845","tree-6":"#6f965b","tree-7":"#d58b9c","tree-8":"#244f3c","tree-9":"#b2a34d","tree-10":"#39734b","tree-11":"#e5b3b0","tree-12":"#66865b","curb-1":"#e7e1d2","curb-2":"#858b89","curb-3":"#555b59","curb-4":"#c8b99a","curb-5":"#a96d55","pole-1":"#858b87","pole-2":"#4d5552","pole-3":"#876b4e","pole-4":"#68716d","pole-5":"#596b65","pole-6":"#876b4e","light-1":"#c8a55e","light-2":"#e2c47e","light-3":"#d4b16a","light-4":"#f2d78c","light-5":"#e8c56d","light-6":"#b89a5c","plant-1":"#c84d67","plant-2":"#d65b78","plant-3":"#f2eee2","plant-4":"#8872b6","plant-5":"#e9a72f","plant-6":"#d85c91","plant-7":"#8c79c5","plant-8":"#d64c45","plant-9":"#f1c84a","plant-10":"#d77b37","plant-11":"#39734b","plant-12":"#75965a","plant-13":"#47764b","plant-14":"#315f43","plant-15":"#4e8c53","plant-16":"#668b52","plant-17":"#9b9b75","plant-18":"#72945d","plant-19":"#8ba16b","plant-20":"#56854b"};
function assetSvg(id){
const start='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 76" width="64" height="76"><ellipse cx="32" cy="68" rx="22" ry="5" fill="#26352e" opacity=".22"/>';
const shapes={
"tree-1":'<path d="M29 66h7V43h-7z" fill="#795b3d"/><path d="M32 5 18 17 10 34l9 15 13 5 15-6 8-16-9-17z" fill="#245b3c" stroke="#19452f" stroke-width="2"/><path d="m32 9-9 12 9 10 10-10z" fill="#5b9960"/><path d="m19 31 13-7 13 9-7 13-16-2z" fill="#3c7b4c"/>',
"tree-2":'<path d="M29 67h6V18h-6z" fill="#765b40"/><path d="m32 4-15 20h8L13 37h13L14 51h36L38 37h13L39 24h8z" fill="#1e5b43" stroke="#174432" stroke-width="2"/><path d="m32 8-6 14h12zM32 27l-10 10h20zM32 42l-10 8h20z" fill="#4e9465"/>',
"tree-3":'<path d="M29 67h7V40h-7z" fill="#795d3f"/><path d="M32 9c-9 0-19 8-20 19-1 10 7 20 20 21 14 0 21-10 20-21C51 17 42 9 32 9z" fill="#5d8844" stroke="#365d36" stroke-width="2"/><path d="M17 25q8-12 17-8M27 43q12 4 20-7" fill="none" stroke="#a9c278" stroke-width="3"/>',
"tree-4":'<path d="M29 67h7V24h-7z" fill="#76583c"/><path d="M32 3 19 29l8-2-9 15 14-4 14 4-9-15 8 2z" fill="#28664b" stroke="#1b4c38" stroke-width="2"/><path d="m32 9-6 17h12zM32 27l-8 13h16z" fill="#6ba176"/>',
"tree-5":'<path d="M29 67h7V43h-7z" fill="#77563b"/><path d="M32 7 16 18 11 34l10 15 13 4 15-8 5-15-9-17z" fill="#b96d36" stroke="#834b2b" stroke-width="2"/><path d="m32 12-9 13 10 8 11-11z" fill="#d89a4c"/>',
"tree-6":'<path d="M30 67h5V34h-5z" fill="#795b3d"/><path d="M32 28Q10 10 8 25q-1 13 22 17M33 31Q56 8 57 25q0 12-24 19M32 38Q13 30 12 45q7 9 20 3M34 40Q53 28 54 44q-7 10-20 7" fill="none" stroke="#5d8844" stroke-width="7" stroke-linecap="round"/>',
"tree-7":'<path d="M29 67h7V42h-7z" fill="#76583c"/><path d="M32 8 17 20 12 36l10 14 12 4 15-8 4-15-9-17z" fill="#477c49"/><g fill="#f1c5d0"><circle cx="20" cy="24" r="5"/><circle cx="40" cy="19" r="5"/><circle cx="47" cy="35" r="5"/><circle cx="24" cy="42" r="5"/></g>',
"tree-8":'<path d="M29 67h7V18h-7z" fill="#765b40"/><path d="m32 4-15 20h8L13 37h13L14 51h36L38 37h13L39 24h8z" fill="#244f3c" stroke="#174432" stroke-width="2"/>',
"tree-9":'<path d="M29 67h7V43h-7z" fill="#795d3f"/><path d="M32 8 14 22 12 38l12 13 17-1 12-14-6-17z" fill="#b2a34d"/><path d="M18 29q12-12 26 0" fill="none" stroke="#e1d47a" stroke-width="4"/>',
"tree-10":'<path d="M29 67h7V38h-7z" fill="#76583c"/><path d="M32 5 17 22 12 39l10 12h20l10-14-6-17z" fill="#39734b"/><path d="M32 10v37M19 29h26" stroke="#78a16a" stroke-width="2"/>',
"tree-11":'<path d="M29 67h7V43h-7z" fill="#76583c"/><path d="M32 7 16 18 11 34l10 15 13 4 15-8 5-15-9-17z" fill="#e5b3b0"/><circle cx="22" cy="27" r="5" fill="#f4d6d9"/><circle cx="42" cy="36" r="6" fill="#f4d6d9"/>',
"tree-12":'<path d="M29 67h7V43h-7z" fill="#76583c"/><path d="M32 4 18 20 22 25 12 38 25 40 17 52h30L39 40l13-2L42 25l4-5z" fill="#66865b"/>',
"pole-1":'<path d="M28 66h8V17h-8z" fill="#aeb6b2" stroke="#5d6762" stroke-width="2"/><path d="M17 17h30v5H17z" fill="#69736e"/><path d="M20 17v-6h7v6M37 17v-6h7v6" fill="none" stroke="#59645f" stroke-width="3"/><path d="M31 8h16l4 4H31z" fill="#e3c77e" stroke="#8e794b"/>',
"pole-2":'<path d="M29 67 31 9h4l2 58z" fill="#6e7774" stroke="#414b47" stroke-width="1.5"/><path d="M18 18h28v4H18z" fill="#4c5752"/><path d="M20 17v-4h5v4M39 17v-4h5v4" fill="none" stroke="#4c5752" stroke-width="2"/><path d="M34 9h17l-3 5H34z" fill="#e8d18c"/>',
"pole-3":'<path d="M28 67 26 12h8l2 55z" fill="#916c48" stroke="#61472f" stroke-width="2"/><path d="M15 17h34v4H15z" fill="#765437"/><path d="M18 17v-5h5v5M41 17v-5h5v5" fill="none" stroke="#5d432c" stroke-width="2"/>',
"pole-4":'<path d="M29 67V10h6v57z" fill="#717c77"/><path d="M7 17h50v4H7z" fill="#4b5752"/><path d="M10 17v-5h6v5M48 17v-5h6v5" fill="none" stroke="#46524d" stroke-width="2"/><path d="M11 12h8l-2 5h-6zM45 12h8l-2 5h-6z" fill="#e2c47d"/>',
"pole-5":'<path d="M29 67 31 21h4l1 46z" fill="#526f68" stroke="#334d47" stroke-width="1.5"/><path d="M32 22 17 14l2-3 16 8z" fill="#526f68"/><path d="M15 8h10l-2 7H13z" fill="#e5d39a"/>',
"pole-6":'<path d="M29 67 31 8h4l2 59z" fill="#916c48" stroke="#61472f" stroke-width="2"/><path d="M12 17h40v4H12z" fill="#765437"/><path d="M17 17v-6h5v6M42 17v-6h5v6" fill="none" stroke="#5d432c" stroke-width="2"/>',
"light-1":'<path d="M29 67V19h6v48" fill="#6b716b"/><path d="M25 20h14l-2-6h-10z" fill="#c6a65f"/><path d="M23 13h18l-3-7H26z" fill="#d8bd79" stroke="#927744" stroke-width="2"/><path d="M25 14h14v8H25z" fill="#f3df9e"/>',
"light-2":'<path d="M30 67V22h4v45" fill="#65736b"/><path d="M17 22q15-13 30 0l-4 5H21z" fill="#536b60" stroke="#344b41" stroke-width="2"/><path d="M22 22q10-8 20 0l-3 7H25z" fill="#f0d98f"/>',
"light-3":'<path d="M30 67V16h4v51" fill="#5d7068"/><path d="M32 20 17 10M32 20 48 10" stroke="#58685f" stroke-width="3"/><path d="M10 8h13l-2 7H12zM42 8h13l-2 7H44z" fill="#e4cc89" stroke="#8e7c51"/>',
"light-4":'<path d="M27 67V40h10v27z" fill="#65756d"/><path d="M24 40h16l-3-9h-10z" fill="#e6d39c"/><path d="M23 31h18l-4-5H27z" fill="#536d60"/>',
"light-5":'<path d="M29 67V17h6v50z" fill="#5b716a"/><path d="M23 18 32 6l9 12-3 5H26z" fill="#d7e4dc" stroke="#6e8579" stroke-width="2"/>',
"light-6":'<path d="M29 67V15h5v52" fill="#5d7068"/><path d="M32 17Q48 13 52 3M32 17 19 7" fill="none" stroke="#58685f" stroke-width="3"/><path d="M44 3h12l-2 8H44zM11 5h12l-2 8H11z" fill="#e4cc89" stroke="#8e7c51"/>',
"curb-1":'<path d="M7 48 32 34l25 14-25 14z" fill="#777d78"/><path d="M7 42 32 28l25 14-25 14z" fill="#e1dccd" stroke="#8c9088"/><path d="m7 42 25 14 25-14" fill="none" stroke="#fff" stroke-width="2"/>',
"curb-2":'<path d="M7 48 32 34l25 14-25 14z" fill="#555e5a"/><path d="M7 41 32 27l25 14-25 14z" fill="#9da39f" stroke="#656e69"/><path d="M14 41 39 27M24 47 49 33" stroke="#d8dcd8" stroke-width="1.5"/>',
"curb-3":'<path d="M7 48 32 34l25 14-25 14z" fill="#343d39"/><path d="M7 41 32 27l25 14-25 14z" fill="#555f5b" stroke="#2e3834"/>',
"curb-4":'<path d="M7 48 32 34l25 14-25 14z" fill="#8e8067"/><path d="M7 41 32 27l25 14-25 14z" fill="#d5c5a5" stroke="#a39477"/><path d="M7 41h50" stroke="#f4e7ca" stroke-width="2"/>',
"curb-5":'<path d="M7 48 32 34l25 14-25 14z" fill="#744b3c"/><path d="M7 41 32 27l25 14-25 14z" fill="#b77b5d" stroke="#80543f"/><path d="m19 34 25 14m-12-21v28" stroke="#e1b095" stroke-width="1.5"/>'
};
if(id.startsWith("plant-")){
 const n=Number(id.split("-")[1]),color=colors[id]||"#56854b",flower=n<=10||n>=19;
 if(flower){
  const petals=Array.from({length:8},(_,i)=>{const a=i*Math.PI/4,x=32+Math.cos(a)*10,y=27+Math.sin(a)*10;return '<ellipse cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" rx="5.5" ry="9" transform="rotate('+(i*45)+' '+x.toFixed(1)+' '+y.toFixed(1)+')" fill="'+color+'" stroke="#ffffff" stroke-opacity=".22"/>'}).join("");
  return start+'<path d="M32 66Q30 49 32 31M31 49l-12-9m14 15 12-10" fill="none" stroke="#47734b" stroke-width="3"/><path d="M30 50q-10-10-14-2 7 9 14 2m4 7q8-11 15-5-5 10-15 5" fill="#6b9957"/>'+petals+'<circle cx="32" cy="27" r="5" fill="#e9c85d"/></svg>';
 }
 if(n>=11&&n<=17){
  const blobs=Array.from({length:n===13?5:3},(_,i)=>'<ellipse cx="'+(18+i*13)+'" cy="'+(39+(i%2)*-9)+'" rx="'+(n===13?10:14)+'" ry="'+(n===14?19:15)+'" fill="'+(i%2?"#78a05e":color)+'" stroke="#315d3b" stroke-opacity=".35"/>').join("");
  return start+blobs+(n===12?'<path d="M9 35l12-9 12 7 12-10 12 8" fill="none" stroke="#e9e3bd" stroke-width="3"/>':"")+'<path d="M10 55q22 9 44 0" fill="none" stroke="#315d3b" stroke-width="2"/></svg>';
 }
 return start+'<path d="M32 67V24" stroke="#527c4a" stroke-width="3"/><path d="M32 44Q12 36 14 20M32 51Q52 39 50 21M32 35Q24 20 28 9" fill="none" stroke="#5d8c50" stroke-width="3"/>'+Array.from({length:5},(_,i)=>'<path d="M'+(13+i*9)+' 63q-7-17 1-28 9 12 4 28" fill="'+color+'" opacity=".9"/>').join("")+'</svg>';
}
const details={
"tree-1":'<g fill="#8dbb75" opacity=".8"><circle cx="19" cy="24" r="3"/><circle cx="29" cy="17" r="2.6"/><circle cx="43" cy="23" r="3.2"/><circle cx="17" cy="36" r="2.5"/><circle cx="38" cy="39" r="3"/><circle cx="48" cy="34" r="2.2"/></g><path d="M32 48v17m0-12-8-9m8 3 8-11" fill="none" stroke="#674a32" stroke-width="2.2" stroke-linecap="round"/><path d="M31 53v12m3-10v10" stroke="#a27a52" stroke-width="1"/>',
"tree-2":'<g fill="#75a982"><path d="m32 9-3 10h6zM32 27l-3 10h6zM32 42l-3 8h6z"/></g><path d="M32 18v48m-1-26-8-8m9 17 9-9" fill="none" stroke="#765638" stroke-width="1.8"/>',
"tree-3":'<g fill="#a5bd72" opacity=".8"><circle cx="19" cy="24" r="3"/><circle cx="26" cy="17" r="2.4"/><circle cx="42" cy="20" r="3"/><circle cx="47" cy="31" r="2.4"/><circle cx="23" cy="39" r="2.8"/><circle cx="37" cy="42" r="3"/></g><path d="M32 37v29m0-18-9-8m9 3 9-9" stroke="#765438" stroke-width="2" fill="none"/>',
"tree-4":'<path d="M32 12v54m0-35-7-8m7 20 8-10" fill="none" stroke="#765438" stroke-width="2"/><g fill="#91b58b"><circle cx="28" cy="18" r="2"/><circle cx="36" cy="31" r="2"/><circle cx="27" cy="43" r="2"/></g>',
"tree-5":'<g fill="#e5ad61"><circle cx="20" cy="25" r="2.5"/><circle cx="42" cy="20" r="3"/><circle cx="47" cy="35" r="2.4"/><circle cx="25" cy="41" r="2.6"/><circle cx="35" cy="31" r="2"/></g><path d="M32 40v26m0-12-8-8m8 2 9-10" stroke="#765438" stroke-width="2" fill="none"/>',
"tree-6":'<path d="M32 38v28m0-18-13-8m13 13 14-13" stroke="#765438" stroke-width="2" fill="none"/><g fill="none" stroke="#9bbd72" stroke-width="1.5"><path d="M13 25q8 8 17 11M36 35q10-8 15-12M16 45q7 2 14 2M35 48q8-2 13-7"/></g>',
"tree-7":'<g fill="#fff0f2"><circle cx="20" cy="24" r="1.6"/><circle cx="40" cy="19" r="1.5"/><circle cx="47" cy="35" r="1.7"/><circle cx="24" cy="42" r="1.5"/></g><path d="M32 40v26m0-13-8-9m8 5 9-10" stroke="#765438" stroke-width="2" fill="none"/>',
"tree-8":'<path d="M32 10v56m0-34-8-9m8 23 8-10" stroke="#765438" stroke-width="2" fill="none"/><g fill="#67977a"><circle cx="24" cy="23" r="2"/><circle cx="39" cy="36" r="2"/><circle cx="27" cy="46" r="2"/></g>',
"tree-9":'<g fill="#e1d47a"><circle cx="19" cy="29" r="2.5"/><circle cx="31" cy="16" r="2.5"/><circle cx="44" cy="27" r="2.5"/><circle cx="37" cy="42" r="2.5"/></g><path d="M32 40v26m0-13-8-8m8 3 8-10" stroke="#765438" stroke-width="2" fill="none"/>',
"tree-10":'<path d="M32 9v57M32 22l-9-8m9 19 9-11m-9 22-9-7m9 16 9-8" stroke="#765438" stroke-width="2" fill="none"/><g fill="#8db28a"><circle cx="23" cy="22" r="2"/><circle cx="41" cy="31" r="2"/><circle cx="25" cy="43" r="2"/></g>',
"tree-11":'<g fill="#fff0e8"><circle cx="22" cy="27" r="1.7"/><circle cx="42" cy="36" r="1.8"/><circle cx="33" cy="16" r="1.6"/></g><path d="M32 42v24m0-13-8-9m8 5 8-10" stroke="#765438" stroke-width="2" fill="none"/>',
"tree-12":'<path d="M32 8v58m0-38-8-8m8 21 8-9m-8 19-7-6" stroke="#765438" stroke-width="2" fill="none"/><g fill="#a4bd86"><circle cx="23" cy="24" r="2"/><circle cx="41" cy="33" r="2"/><circle cx="28" cy="44" r="2"/></g>',
"pole-1":'<g fill="#d8ded9" stroke="#56615b" stroke-width="1"><rect x="14" y="13" width="7" height="5" rx="1"/><rect x="43" y="13" width="7" height="5" rx="1"/><rect x="28" y="13" width="8" height="5" rx="1"/></g><path d="M4 10Q32 3 60 10M4 13Q32 6 60 13" fill="none" stroke="#303b36" stroke-width="1"/><path d="M30 24v39" stroke="#dce1dc" stroke-width="1.2"/><circle cx="32" cy="31" r="1.5" fill="#e8d7a2"/>',
"pole-2":'<g fill="#d6ddd9" stroke="#424e49" stroke-width=".8"><rect x="18" y="12" width="5" height="7" rx="1"/><rect x="41" y="12" width="5" height="7" rx="1"/><rect x="29" y="12" width="6" height="7" rx="1"/></g><path d="M3 8q29-8 58 0M3 11q29-8 58 0" fill="none" stroke="#2e3934" stroke-width="1"/><path d="m30 26 4 0m-4 7 4 0m-4 7 4 0" stroke="#d5ddd8" stroke-width="1.2"/>',
"pole-3":'<path d="M30 23v39m4-39v39" stroke="#b48b61" stroke-width="1"/><g fill="#e4ddd0"><rect x="17" y="12" width="5" height="6" rx="1"/><rect x="42" y="12" width="5" height="6" rx="1"/></g><path d="M4 8q28-7 56 0" fill="none" stroke="#333d38" stroke-width="1.2"/>',
"pole-4":'<g fill="#d8dfda" stroke="#46514c" stroke-width=".8"><rect x="8" y="11" width="6" height="7" rx="1"/><rect x="27" y="11" width="8" height="7" rx="1"/><rect x="49" y="11" width="6" height="7" rx="1"/></g><path d="M1 7q31-8 62 0M1 10q31-8 62 0" fill="none" stroke="#303b36" stroke-width="1"/><path d="M31 23v40" stroke="#b7c1bc" stroke-width="1"/>',
"pole-5":'<path d="M16 10q16 4 33-1" fill="none" stroke="#35443e" stroke-width="1.5"/><path d="M17 11v5m28-7v5" stroke="#d7dcd7" stroke-width="2"/><path d="M31 26v38" stroke="#9bb3a8" stroke-width="1.2"/>',
"pole-6":'<g fill="#e3ddd0"><rect x="15" y="12" width="6" height="6" rx="1"/><rect x="43" y="12" width="6" height="6" rx="1"/></g><path d="M3 8q29-7 58 0" fill="none" stroke="#303b36" stroke-width="1.2"/><path d="M31 24v39" stroke="#bd9b73" stroke-width="1"/>',
"light-1":'<path d="M32 22v-6m-8 0h16" stroke="#8c754b" stroke-width="1.5"/><path d="M26 16h12" stroke="#fff4c9" stroke-width="2"/><path d="M27 21h10" stroke="#f8e9b5" stroke-width="1.5"/>',
"light-2":'<path d="M21 23q11-8 22 0" fill="none" stroke="#d9c58d" stroke-width="1.5"/><path d="M25 25h14" stroke="#fff1bc" stroke-width="2"/><path d="M32 29v34" stroke="#aebdb4" stroke-width="1"/>',
"light-3":'<path d="M12 14h10m20-1h10" stroke="#fff1bd" stroke-width="2"/><path d="M14 15v4m36-5v4" stroke="#d7c58e" stroke-width="1"/>',
"light-4":'<path d="M25 34h14" stroke="#fff2c5" stroke-width="2"/><path d="M29 43v18m6-18v18" stroke="#9eafa5" stroke-width="1"/>',
"light-5":'<path d="M28 17h8" stroke="#fff4d1" stroke-width="2"/><path d="M32 24v39" stroke="#a8b8ae" stroke-width="1"/>',
"light-6":'<path d="M44 8h10m-43 2h10" stroke="#fff0bb" stroke-width="2"/><path d="M47 11v4M16 13v4" stroke="#d6c38b" stroke-width="1"/>',
"curb-1":'<path d="M7 42 32 56 57 42M15 38l25 14m-9-24v28m16-30v28" fill="none" stroke="#aaa99e" stroke-width="1"/>',
"curb-2":'<path d="m13 38 25 14m-8-23v28m16-30v28" stroke="#d9dfdb" stroke-width="1" fill="none"/>',
"curb-3":'<path d="m7 41 25 14 25-14" fill="none" stroke="#7b8580" stroke-width="1"/>',
"curb-4":'<path d="M7 41 32 55 57 41M19 34l25 14m-12-21v28" fill="none" stroke="#b8a98c" stroke-width="1"/>',
"curb-5":'<path d="m7 41 25 14 25-14M19 34l25 14m-12-21v28" fill="none" stroke="#8c5e49" stroke-width="1"/>'
};
return start+(shapes[id]||"")+(details[id]||"")+ "</svg>";
}
let kind="tree",model=catalog.tree[0][0],items=[],selected=null,drawing=false,path=[],map,layerGroup;
try{items=JSON.parse(localStorage.getItem(STORAGE)||"[]")}catch{items=[]}
function save(){localStorage.setItem(STORAGE,JSON.stringify(items));$("#save-state").textContent="ذخیره شد در این مرورگر";renderCounts()}
function renderCounts(){$("#counts").textContent=items.length+" عنصر ثبت شده · "+items.filter(x=>x.kind==="tree").length+" درخت · "+items.filter(x=>x.kind==="curb").length+" مسیر جدول"}
function renderCatalog(){$("#catalog-title").textContent="مدل‌های "+({tree:"درخت",curb:"جدول",pole:"تیر برق","park-light":"چراغ پارکی",plant:"گل و گیاه زینتی"}[kind]);$("#catalog").innerHTML="";catalog[kind].forEach(([id,name])=>{const b=document.createElement("button");b.className="model"+(model===id?" active":"");b.innerHTML='<span class="preview">'+assetSvg(id)+'</span><b>'+name+'</b><small>'+id+'</small>';b.onclick=()=>{model=id;renderCatalog()};$("#catalog").append(b)})}
let svgRoot=null,overlayGroup=null,baseViewBox=null,panning=null,adminLeafletMap=null,mapBounds=null;
function svgEl(tag,attrs={}){const el=document.createElementNS("http://www.w3.org/2000/svg",tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);return el}
function updateZoomLabel(){const z=$("#zoom-level");if(z&&adminLeafletMap)z.textContent="سطح "+adminLeafletMap.getZoom().toFixed(1)}
function resetView(){if(adminLeafletMap&&mapBounds)adminLeafletMap.fitBounds(mapBounds,{animate:false})}
function pointFromEvent(e){const p=svgRoot.createSVGPoint();p.x=e.clientX;p.y=e.clientY;return p.matrixTransform(svgRoot.getScreenCTM().inverse())}
function draw(){
 if(!overlayGroup)return;overlayGroup.replaceChildren();
 items.forEach(item=>{
  if(item.kind==="curb"){
   const d=item.path.map((p,i)=>(i?"L":"M")+p[0]+","+p[1]).join(" ");
   const g=svgEl("g",{class:selected===item.id?"placed selected":"placed","data-id":item.id});
   g.append(svgEl("path",{d,fill:"none",stroke:"#202923", "stroke-width":Math.max(14,22*item.scale),"stroke-linecap":"butt","stroke-linejoin":"round",opacity:".5"}));
   g.append(svgEl("path",{d,fill:"none",stroke:colors[item.model],"stroke-width":Math.max(10,18*item.scale),"stroke-linecap":"butt","stroke-linejoin":"round"}));
   g.addEventListener("click",e=>{e.stopPropagation();select(item.id)});overlayGroup.append(g);
  }else{
   const g=svgEl("g",{class:selected===item.id?"placed selected":"placed","data-id":item.id,transform:`translate(${item.x} ${item.y}) rotate(${item.rotation||0}) scale(${item.scale||1}) translate(-32 -68)`});
   const nested=svgEl("svg",{x:0,y:0,width:64,height:76,viewBox:"0 0 64 76"});nested.innerHTML=assetSvg(item.model).replace(/^<svg[^>]*>/,"").replace(/<\/svg>$/,"");g.append(nested);
   g.addEventListener("pointerdown",e=>{if(drawing)return;e.stopPropagation();select(item.id);g.setPointerCapture?.(e.pointerId);panning={item,start:pointFromEvent(e),x:item.x,y:item.y,move:true}});
   g.addEventListener("pointermove",e=>{if(!panning||panning.item!==item)return;const q=pointFromEvent(e);item.x=panning.x+q.x-panning.start.x;item.y=panning.y+q.y-panning.start.y;g.setAttribute("transform",`translate(${item.x} ${item.y}) rotate(${item.rotation||0}) scale(${item.scale||1}) translate(-32 -68)`);});
   g.addEventListener("pointerup",()=>{if(panning?.item===item){panning=null;save()}});overlayGroup.append(g);
  }
 });
 if(drawing&&path.length){const d=path.map((p,i)=>(i?"L":"M")+p[0]+","+p[1]).join(" ");overlayGroup.append(svgEl("path",{d,fill:"none",stroke:"#d5a74e","stroke-width":18,"stroke-dasharray":"30 20","stroke-linecap":"round"}));path.forEach(p=>overlayGroup.append(svgEl("circle",{cx:p[0],cy:p[1],r:16,fill:"#b88d42",stroke:"#fff","stroke-width":5})))}
}
function select(id){selected=id;const item=items.find(x=>x.id===id);$("#delete").disabled=!item;$("#duplicate").disabled=!item;$("#scale").value=Math.round((item?.scale||1)*100);$("#rotation").value=item?.rotation||0;$("#scale-value").textContent=$("#scale").value+"٪";$("#rotation-value").textContent=$("#rotation").value+"°";draw()}
function addPoint(p){if(drawing){path.push([p.x,p.y]);$("#curb-finish").disabled=path.length<2;$("#curb-undo").disabled=!path.length;draw();return}if(kind==="curb"){alert("برای جدول‌کشی از دکمهٔ «شروع مسیر جدول» استفاده کن.");return}const item={id:crypto.randomUUID(),kind,model,x:p.x,y:p.y,scale:1,rotation:0};items.push(item);save();select(item.id)}
async function init(){try{
 const imageUrl="/data/shahrud-city-base.svg?v=admin-base-4";
 const [response,boundsResponse]=await Promise.all([
  fetch(imageUrl,{method:"GET",cache:"no-store"}),
  fetch("/data/shahrud-city-base.json",{cache:"no-store"})
 ]);
 if(!response.ok)throw new Error("فایل نقشه از سرور دریافت نشد (HTTP "+response.status+")");
 if(!boundsResponse.ok)throw new Error("محدودهٔ جغرافیایی نقشه دریافت نشد");
 const svgText=await response.text(),boundsData=await boundsResponse.json();
 if(!svgText.includes('<svg')||svgText.length<10000)throw new Error("فایل SVG معتبر یا کامل نیست؛ اندازه: "+svgText.length+" نویسه");
 if(!Array.isArray(boundsData.southWest)||!Array.isArray(boundsData.northEast))throw new Error("مختصات نقشه معتبر نیست");
 mapBounds=L.latLngBounds(boundsData.southWest,boundsData.northEast);
 adminLeafletMap=L.map("admin-map",{zoomControl:false,attributionControl:false,scrollWheelZoom:true,doubleClickZoom:true,touchZoom:true,dragging:true,maxZoom:22,minZoom:10,zoomSnap:0.25});
 svgRoot=svgEl("svg",{xmlns:"http://www.w3.org/2000/svg",width:"6000",height:"5004",viewBox:"0 0 6000 5004",preserveAspectRatio:"xMidYMid meet",role:"img","aria-label":"نقشهٔ وکتوری شاهرود"});
 svgRoot.style.display="block";
 baseViewBox={x:0,y:0,width:6000,height:5004};
 const baseImage=svgEl("image",{x:0,y:0,width:6000,height:5004,href:imageUrl,preserveAspectRatio:"none"});
 baseImage.setAttributeNS("http://www.w3.org/1999/xlink","xlink:href",imageUrl);
 baseImage.addEventListener("load",()=>{$("#map-status").textContent="نقشهٔ پایه با همان تصویر و پروجکشن صفحهٔ اصلی بارگذاری شد";},{once:true});
 baseImage.addEventListener("error",()=>{$("#map-status").textContent="نمایش SVG ناموفق بود؛ نوع پاسخ: "+(response.headers.get("content-type")||"نامشخص")+"؛ حجم: "+svgText.length+" نویسه";},{once:true});
 svgRoot.append(baseImage);
 overlayGroup=svgEl("g",{id:"admin-placement-layer"});svgRoot.append(overlayGroup);
 const sharedOverlay=L.svgOverlay(svgRoot,mapBounds,{interactive:true,opacity:1});
 sharedOverlay.addTo(adminLeafletMap);
 adminLeafletMap.fitBounds(mapBounds,{animate:false});
 adminLeafletMap.setMaxBounds(mapBounds.pad(0.18));
 adminLeafletMap.on("zoomend",updateZoomLabel);
 adminLeafletMap.on("resize",()=>adminLeafletMap.invalidateSize({pan:false}));
 setTimeout(()=>{adminLeafletMap.invalidateSize({pan:false});adminLeafletMap.fitBounds(mapBounds,{animate:false});updateZoomLabel()},120);
 svgRoot.addEventListener("click",e=>{if(e.target.closest?.("#admin-placement-layer .placed"))return;if(drawing){path.push(pointFromEvent(e));$("#curb-finish").disabled=path.length<2;$("#curb-undo").disabled=!path.length;draw();return;}addPoint(pointFromEvent(e))});
 $("#map-zoom-in").onclick=()=>adminLeafletMap.zoomIn(1);
 $("#map-zoom-out").onclick=()=>adminLeafletMap.zoomOut(1);
 $("#map-reset").onclick=resetView;
 draw();renderCounts();
 }catch(e){console.error("Admin SVG initialization",e);$("#map-status").textContent=e.message||"نقشه بارگذاری نشد"}}
document.querySelectorAll(".tab").forEach(b=>b.onclick=()=>{document.querySelectorAll(".tab").forEach(x=>x.classList.toggle("active",x===b));kind=b.dataset.kind;model=catalog[kind][0][0];renderCatalog();if(kind==="curb")$("#curb-start").focus()});
$("#scale").oninput=e=>{const item=items.find(x=>x.id===selected);if(item){item.scale=+e.target.value/100;$("#scale-value").textContent=e.target.value+"٪";save();draw()}};
$("#rotation").oninput=e=>{const item=items.find(x=>x.id===selected);if(item&&item.kind!=="curb"){item.rotation=+e.target.value;$("#rotation-value").textContent=e.target.value+"°";save();draw()}};
$("#delete").onclick=()=>{items=items.filter(x=>x.id!==selected);selected=null;select(null);save();draw()};
$("#duplicate").onclick=()=>{const item=items.find(x=>x.id===selected);if(!item)return;const copy=JSON.parse(JSON.stringify(item));copy.id=crypto.randomUUID();if(copy.kind==="curb")copy.path=copy.path.map(([a,b])=>[a+35,b+35]);else{copy.x+=35;copy.y+=35}items.push(copy);save();select(copy.id)};
$("#curb-start").onclick=()=>{kind="curb";document.querySelectorAll(".tab").forEach(x=>x.classList.toggle("active",x.dataset.kind==="curb"));model=model.startsWith("curb-")?model:"curb-1";renderCatalog();drawing=true;path=[];svgRoot.style.cursor="crosshair";$("#curb-finish").disabled=true;$("#curb-undo").disabled=true;$("#curb-start").textContent="ترسیم فعال است"};
$("#curb-undo").onclick=()=>{path.pop();$("#curb-finish").disabled=path.length<2;$("#curb-undo").disabled=!path.length;draw()};
$("#curb-finish").onclick=()=>{if(path.length<2)return;const item={id:crypto.randomUUID(),kind:"curb",model,path:path.slice(),scale:1,rotation:0,spacing:+$("#curb-spacing").value||2};items.push(item);drawing=false;path=[];svgRoot.style.cursor="";$("#curb-start").textContent="شروع مسیر جدول";$("#curb-finish").disabled=true;$("#curb-undo").disabled=true;save();select(item.id)};
$("#export").onclick=()=>{const blob=new Blob([JSON.stringify({type:"ShahrudStreetscapeDraft",version:1,exportedAt:new Date().toISOString(),items},null,2)],{type:"application/json"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="shahrud-streetscape-draft.json";a.click();URL.revokeObjectURL(a.href)};
$("#import").onclick=()=>$("#import-file").click();
$("#import-file").onchange=async e=>{const file=e.target.files[0];if(!file)return;try{const data=JSON.parse(await file.text());if(data.type!=="ShahrudStreetscapeDraft"||!Array.isArray(data.items))throw Error();items=data.items;save();select(null);draw()}catch{alert("فایل پشتیبان معتبر نیست.")}e.target.value=""};
$("#clear-all").onclick=()=>{if(!confirm("همهٔ جانمایی‌های ذخیره‌شده در این مرورگر پاک شوند؟"))return;items=[];selected=null;save();select(null);draw()};
$("#map-status").textContent="در حال بارگذاری فایل SVG…";renderCatalog();init();
})();