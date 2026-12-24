// offline.js -- registers the service worker (sw.js), which makes the
// dashboard installable and lets it open without a connection.
export function initOffline() {
  const banner = document.getElementById("offline-banner");
  const showStatus = () => banner.classList.toggle("hidden", navigator.onLine);
  window.addEventListener("online", showStatus);
  window.addEventListener("offline", showStatus);
  showStatus();

  if (!("serviceWorker" in navigator)) return;
  const firstVisit = !navigator.serviceWorker.controller;
  navigator.serviceWorker
    .register("sw.js")
    .then(() => navigator.serviceWorker.ready)
    .then((registration) => {
      // On a first visit everything was loaded before the worker existed, so
      // tell it what this page is made of.
      if (!firstVisit) return;
      const files = performance.getEntriesByType("resource").map((entry) => entry.name);
      // The data may still be on its way, so name it.
      const data = ["data/latest.json", "data/history.csv"].map((path) => new URL(path, window.location.href).href);
      registration.active.postMessage({ save: [...new Set([window.location.href, ...data, ...files])] });
    })
    .catch((error) => console.error("EarthPulse: offline support unavailable", error));
}
