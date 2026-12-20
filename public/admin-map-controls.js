(() => {
  const host = document.querySelector(".map-head");
  if (!host) return;
  const controls = document.createElement("div");
  controls.className = "map-controls";
  controls.innerHTML = '<button type="button" id="admin-zoom-in" aria-label="بزرگ‌نمایی">＋</button><button type="button" id="admin-zoom-out" aria-label="کوچک‌نمایی">−</button><button type="button" id="admin-zoom-reset">نمای کامل</button>';
  host.insertBefore(controls, host.querySelector("span"));
  const state = { svg: null, base: null, zoom: 1, panX: 0, panY: 0, pointers: new Map(), gesture: null, dragged: false };
  function apply() {
    if (!state.svg || !state.base) return;
    const w = state.base.width / state.zoom, h = state.base.height / state.zoom;
    state.svg.setAttribute("viewBox", state.panX + " " + state.panY + " " + w + " " + h);
  }
  function local(clientX, clientY) {
    const p = state.svg.createSVGPoint(); p.x = clientX; p.y = clientY;
    return p.matrixTransform(state.svg.getScreenCTM().inverse());
  }
  function zoomAt(next, x, y) {
    const rect = state.svg.getBoundingClientRect();
    const p = local(x == null ? rect.left + rect.width / 2 : x, y == null ? rect.top + rect.height / 2 : y);
    const oldW = state.base.width / state.zoom, oldH = state.base.height / state.zoom;
    state.zoom = Math.max(.5, Math.min(60, next));
    const nw = state.base.width / state.zoom, nh = state.base.height / state.zoom;
    state.panX = p.x - (p.x - state.panX) * nw / oldW;
    state.panY = p.y - (p.y - state.panY) * nh / oldH;
    apply();
  }
  function center() {
    const pts = Array.from(state.pointers.values());
    return pts.length > 1 ? {x:(pts[0].x+pts[1].x)/2,y:(pts[0].y+pts[1].y)/2} : pts[0];
  }
  function dist(a,b) { return Math.hypot(a.x-b.x,a.y-b.y); }
  function begin() {
    if (!state.pointers.size) { state.gesture = null; return; }
    const c = center(), pts = Array.from(state.pointers.values());
    state.gesture = { zoom:state.zoom, x:state.panX, y:state.panY, center:c, distance:pts.length>1?dist(pts[0],pts[1]):0, anchor:local(c.x,c.y) };
  }
  function move() {
    if (!state.gesture) return;
    const pts = Array.from(state.pointers.values()), c = center(), rect = state.svg.getBoundingClientRect();
    if (pts.length === 1) {
      const w = state.base.width / state.gesture.zoom, h = state.base.height / state.gesture.zoom;
      state.zoom = state.gesture.zoom;
      state.panX = state.gesture.x - (c.x-state.gesture.center.x)*w/rect.width;
      state.panY = state.gesture.y - (c.y-state.gesture.center.y)*h/rect.height;
    } else {
      state.zoom = Math.max(.5,Math.min(60,state.gesture.zoom*dist(pts[0],pts[1])/(state.gesture.distance||1)));
      const w = state.base.width/state.zoom, h = state.base.height/state.zoom;
      state.panX = state.gesture.anchor.x-(state.gesture.anchor.x-state.gesture.x)*w/(state.base.width/state.gesture.zoom)+(state.gesture.center.x-c.x)*w/rect.width;
      state.panY = state.gesture.anchor.y-(state.gesture.anchor.y-state.gesture.y)*h/(state.base.height/state.gesture.zoom)+(state.gesture.center.y-c.y)*h/rect.height;
    }
    apply();
  }
  function attach(svg) {
    if (state.svg === svg) return;
    state.svg = svg; state.base = {width:6000,height:5004}; state.zoom=1;state.panX=0;state.panY=0;
    svg.style.touchAction = "none";
    svg.addEventListener("pointerdown", e => {
      if (e.target.closest && e.target.closest("#admin-placement-layer .placed")) return;
      e.preventDefault(); state.dragged=false;
      try { svg.setPointerCapture(e.pointerId); } catch {}
      state.pointers.set(e.pointerId,{x:e.clientX,y:e.clientY}); begin();
    }, true);
    svg.addEventListener("pointermove", e => {
      if (!state.pointers.has(e.pointerId)) return;
      const prev=state.pointers.get(e.pointerId);
      if (Math.hypot(e.clientX-prev.x,e.clientY-prev.y)>3) state.dragged=true;
      state.pointers.set(e.pointerId,{x:e.clientX,y:e.clientY}); move();
      if(state.dragged)e.preventDefault();
    }, true);
    const end = e => { if(!state.pointers.has(e.pointerId))return;state.pointers.delete(e.pointerId);begin(); };
    svg.addEventListener("pointerup",end,true);svg.addEventListener("pointercancel",end,true);
    svg.addEventListener("click",e=>{if(state.dragged){e.stopImmediatePropagation();state.dragged=false;}},true);
    svg.addEventListener("wheel",e=>{e.preventDefault();e.stopImmediatePropagation();zoomAt(state.zoom*(e.deltaY<0?1.2:1/1.2),e.clientX,e.clientY);},{capture:true,passive:false});
    apply();
  }
  const observer = new MutationObserver(() => { const svg=document.querySelector("#admin-map>svg"); if(svg)attach(svg); });
  observer.observe(document.querySelector("#admin-map") || document.body,{childList:true,subtree:true});
  const existing=document.querySelector("#admin-map>svg");if(existing)attach(existing);
  document.getElementById("admin-zoom-in").onclick=()=>state.svg&&zoomAt(state.zoom*1.6);
  document.getElementById("admin-zoom-out").onclick=()=>state.svg&&zoomAt(state.zoom/1.6);
  document.getElementById("admin-zoom-reset").onclick=()=>{state.zoom=1;state.panX=0;state.panY=0;apply();};
})();