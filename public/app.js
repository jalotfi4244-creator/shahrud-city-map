const statusEl = document.querySelector("#service-status");
const notice = document.querySelector("#notice");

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

document.querySelector("#search-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const query = document.querySelector("#search-input").value.trim();
  if (!query) return;
  notice.querySelector("strong").textContent = "جستجو";
  notice.querySelector("p").textContent =
    "جستجوی «" + query + "» پس از اتصال فهرست مکان‌ها و داده‌های واقعی نقشه فعال می‌شود.";
});

document.querySelectorAll(".category").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".category").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    notice.querySelector("strong").textContent = "فیلتر دسته‌بندی";
    notice.querySelector("p").textContent =
      "فیلتر مکان‌های این دسته پس از ورود داده‌های تأییدشده فعال خواهد شد.";
  });
});

document.querySelector("#locate-button").addEventListener("click", () => {
  if (!("geolocation" in navigator)) {
    notice.querySelector("p").textContent = "موقعیت‌یابی در این مرورگر در دسترس نیست.";
    return;
  }
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      notice.querySelector("strong").textContent = "موقعیت دریافت شد";
      notice.querySelector("p").textContent =
        "مختصات فعلی: " + coords.latitude.toFixed(5) + ", " + coords.longitude.toFixed(5) +
        " — پس از اتصال نقشه، موقعیت روی آن نمایش داده می‌شود.";
    },
    () => {
      notice.querySelector("p").textContent = "دسترسی به موقعیت داده نشد یا امکان دریافت آن وجود ندارد.";
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
  );
});

checkService();
