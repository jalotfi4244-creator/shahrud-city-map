const statusEl = document.querySelector("#service-status");
const notice = document.querySelector("#notice");
const noticeTitle = notice.querySelector("strong");
const noticeText = notice.querySelector("p");
let map;

function showNotice(title, message) {
  noticeTitle.textContent = title;
  noticeText.textContent = message;
}

async function checkService() {
  try {
    const response = await fetch("/api/health", { headers: { accept: "application/json" } });
    if (!response.ok) throw new Error("Health check failed");
    const data = await response.json();
    statusEl.textContent = data.ok ? "سرویس فعال" : "سرویس نامشخص";
  } catch {
    statusEl.textContent = "عدم دسترسی به سرویس";
  }
}

function initMap() {
  if (!window.L) {
    showNotice("نقشه بارگذاری نشد", "کتابخانه نقشه از شبکه دریافت نشد. اتصال اینترنت را بررسی و صفحه را دوباره بارگذاری کن.");
    return;
  }
  map = L.map("map", { zoomControl: true, scrollWheelZoom: true }).setView([36.4195, 54.965], 14);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "© OpenStreetMap contributors"
  }).addTo(map);
  setTimeout(() => map.invalidateSize(), 150);
}

document.querySelector("#search-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const query = document.querySelector("#search-input").value.trim();
  if (!query) return;
  showNotice("جست‌وجوی مکان", "جست‌وجوی نام «" + query + "» هنوز به فهرست مکان‌ها متصل نشده است؛ در مرحلهٔ جست‌وجو پیاده‌سازی می‌شود.");
});

document.querySelectorAll(".category").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".category").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    showNotice("فیلتر دسته‌بندی", "فیلتر «" + button.textContent.trim() + "» پس از آماده‌شدن داده‌های تأییدشدهٔ فروشگاه‌ها و مکان‌ها فعال می‌شود.");
  });
});

document.querySelector("#locate-button").addEventListener("click", () => {
  if (!("geolocation" in navigator)) {
    showNotice("موقعیت‌یابی در دسترس نیست", "این مرورگر امکان دریافت موقعیت را فراهم نمی‌کند.");
    return;
  }
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      if (map) {
        map.flyTo([coords.latitude, coords.longitude], 16, { duration: 1.2 });
        L.circleMarker([coords.latitude, coords.longitude], {
          radius: 8, color: "#ffffff", weight: 3, fillColor: "#2675d8", fillOpacity: 1
        }).addTo(map).bindPopup("موقعیت فعلی شما").openPopup();
      }
      showNotice("موقعیت دریافت شد", "نقشه به موقعیت فعلی منتقل شد. موقعیت شما در سرور ذخیره نمی‌شود.");
    },
    () => showNotice("موقعیت دریافت نشد", "اجازهٔ دسترسی به موقعیت را بررسی کن و دوباره تلاش کن."),
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
  );
});

initMap();
checkService();


if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // The app remains usable online if service-worker registration is unavailable.
    });
  });
}

window.addEventListener("offline", () => {
  showNotice("اتصال اینترنت قطع شد", "پوستهٔ برنامه از حافظهٔ محلی در دسترس است؛ نقشهٔ پایه و داده‌های آنلاین بارگذاری نمی‌شوند.");
});

window.addEventListener("online", () => {
  showNotice("اتصال اینترنت برقرار شد", "برای دریافت آخرین اطلاعات نقشه، صفحه را دوباره بارگذاری کن.");
});
