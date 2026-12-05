// nearby.js -- "Earthquakes near me". Asks the browser for the visitor's
// location (only when they click the button), then measures the distance to
// every quake in the data file. Everything happens on the device: the
// location is never sent anywhere, and is not stored.
import {
  distanceKm,
  escapeHtml,
  formatDistance,
  magnitudeColor,
  magnitudeTextColor,
  timeAgo,
} from "./utils.js";
import { clearUserLocation, focusQuake, showUserLocation } from "./map.js";

let latestData = null;
let position = null;
let attached = false;

export function renderNearby(data) {
  latestData = data;
  attachOnce();
  if (position) renderResults();
}

function attachOnce() {
  if (attached) return;
  attached = true;

  const locate = document.getElementById("nearby-locate");
  const radius = document.getElementById("nearby-radius");
  const clear = document.getElementById("nearby-clear");

  if (!("geolocation" in navigator)) {
    locate.disabled = true;
    setStatus("Your browser doesn't support location lookup.");
  }

  locate.addEventListener("click", () => {
    setStatus("Finding your location…");
    locate.disabled = true;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        locate.disabled = false;
        position = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        clear.classList.remove("hidden");
        renderResults();
      },
      (err) => {
        locate.disabled = false;
        const reason =
          err.code === err.PERMISSION_DENIED
            ? "Location permission was denied. You can allow it in your browser's site settings and try again."
            : "Couldn't determine your location right now. Please try again.";
        setStatus(reason);
      },
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 10 * 60 * 1000 }
    );
  });

  radius.addEventListener("change", () => {
    if (position) renderResults();
  });

  clear.addEventListener("click", () => {
    position = null;
    clearUserLocation();
    clear.classList.add("hidden");
    document.getElementById("nearby-results").innerHTML = "";
    setStatus("Location cleared.");
  });

  document.getElementById("nearby-results").addEventListener("click", (event) => {
    const button = event.target.closest("[data-quake-id]");
    if (!button) return;
    const quake = allQuakes().find((q) => q.id === button.dataset.quakeId);
    if (quake) focusQuake(quake);
  });
}

// Merge the 24h list (all magnitudes) and the 30-day significant list,
// de-duplicated by event id.
function allQuakes() {
  if (!latestData) return [];
  const byId = new Map();
  [...(latestData.significant_recent || []), ...(latestData.today_quakes || [])].forEach((q) => {
    if (q.id && q.lat != null && q.lon != null) byId.set(q.id, q);
  });
  return [...byId.values()];
}

function renderResults() {
  const radiusKm = parseInt(document.getElementById("nearby-radius").value, 10) || 500;
  const results = allQuakes()
    .map((q) => ({ ...q, distance: distanceKm(position.lat, position.lon, q.lat, q.lon) }))
    .filter((q) => q.distance <= radiusKm)
    .sort((a, b) => a.distance - b.distance);

  showUserLocation(position.lat, position.lon, radiusKm);

  const container = document.getElementById("nearby-results");
  if (!results.length) {
    const nearest = allQuakes()
      .map((q) => ({ ...q, distance: distanceKm(position.lat, position.lon, q.lat, q.lon) }))
      .sort((a, b) => a.distance - b.distance)[0];
    setStatus(
      `No recorded earthquakes within ${radiusKm.toLocaleString()} km of you` +
        (nearest ? ` — the closest is ${formatDistance(nearest.distance)} away (M${nearest.mag?.toFixed(1) ?? "?"}, ${escapeHtml(nearest.place || "unknown")}).` : ".")
    );
    container.innerHTML = "";
    return;
  }

  const strongest = results.reduce((a, b) => ((b.mag ?? 0) > (a.mag ?? 0) ? b : a));
  setStatus(
    `${results.length.toLocaleString()} earthquake${results.length === 1 ? "" : "s"} within ${radiusKm.toLocaleString()} km ` +
      `(any size in the last 24 hours, plus M4.5+ over 30 days). Strongest: M${strongest.mag?.toFixed(1) ?? "?"}.`
  );

  container.innerHTML = results
    .slice(0, 12)
    .map(
      (q) => `
      <li>
        <button type="button" class="nearby-row" data-quake-id="${escapeHtml(q.id)}" aria-label="M${q.mag?.toFixed(1) ?? "?"}, ${escapeHtml(q.place || "Unknown")}, ${formatDistance(q.distance)} away. Show on map.">
          <span class="mag-badge" style="background:${magnitudeColor(q.mag)};color:${magnitudeTextColor(q.mag)}">${q.mag?.toFixed(1) ?? "?"}</span>
          <span class="nearby-place">${escapeHtml(q.place || "Unknown location")}</span>
          <span class="nearby-meta">${formatDistance(q.distance)} · ${timeAgo(q.time)}</span>
        </button>
      </li>`
    )
    .join("");
  if (results.length > 12) {
    container.insertAdjacentHTML("beforeend", `<li class="nearby-more">…and ${results.length - 12} more. Narrow the radius to see the closest.</li>`);
  }
}

function setStatus(html) {
  document.getElementById("nearby-status").innerHTML = html;
}
