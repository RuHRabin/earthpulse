// nearby.js -- "Earthquakes near me". Asks the browser for the visitor's
// location (only when they click the button), then measures the distance to
// every quake in the data file. Everything happens on the device: the
// location is never sent anywhere, and is not stored.
import { fixed, num, onLangChange, t, tn } from "./i18n.js";
import {
  distanceKm,
  escapeHtml,
  formatDistance,
  magnitudeColor,
  magnitudeText,
  magnitudeTextColor,
  timeAgo,
} from "./utils.js";
import { clearUserLocation, focusQuake, pickPlace, showUserLocation } from "./map.js";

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
  const pick = document.getElementById("nearby-pick");
  const clear = document.getElementById("nearby-clear");

  if (!("geolocation" in navigator)) {
    locate.disabled = true;
    setStatus(t("nearby_unsupported"));
    onLangChange(() => setStatus(t("nearby_unsupported")));
  }

  locate.addEventListener("click", () => {
    setStatus(t("nearby_finding"));
    locate.disabled = true;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        locate.disabled = false;
        position = { lat: pos.coords.latitude, lon: pos.coords.longitude, label: "you_are_here" };
        clear.classList.remove("hidden");
        renderResults();
      },
      (err) => {
        locate.disabled = false;
        const reason =
          err.code === err.PERMISSION_DENIED
            ? t("nearby_denied")
            : t("nearby_failed");
        setStatus(reason);
      },
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 10 * 60 * 1000 }
    );
  });

  // For another place, or for anyone who would rather not share their location.
  pick.addEventListener("click", () => {
    pick.disabled = true;
    setStatus(t("nearby_picking"));
    pickPlace((place) => {
      pick.disabled = false;
      if (place) {
        position = { ...place, label: "picked_place" };
        clear.classList.remove("hidden");
        document.getElementById("nearby").scrollIntoView({ behavior: "smooth" });
      }
      if (position) renderResults();
      else setStatus(t("nearby_privacy"));
    });
  });

  radius.addEventListener("change", () => {
    if (position) renderResults();
  });

  clear.addEventListener("click", () => {
    position = null;
    clearUserLocation();
    clear.classList.add("hidden");
    document.getElementById("nearby-results").innerHTML = "";
    setStatus(t("nearby_cleared"));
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

  showUserLocation(position.lat, position.lon, radiusKm, t(position.label));

  const container = document.getElementById("nearby-results");
  if (!results.length) {
    const nearest = allQuakes()
      .map((q) => ({ ...q, distance: distanceKm(position.lat, position.lon, q.lat, q.lon) }))
      .sort((a, b) => a.distance - b.distance)[0];
    setStatus(
      t("nearby_none", { radius: formatDistance(radiusKm) }) +
        (nearest
          ? ` ${t("nearby_closest", {
              distance: formatDistance(nearest.distance),
              mag: magnitudeText(nearest.mag),
              place: escapeHtml(nearest.place || t("unknown_location")),
            })}`
          : "")
    );
    container.innerHTML = "";
    return;
  }

  const strongest = results.reduce((a, b) => ((b.mag ?? 0) > (a.mag ?? 0) ? b : a));
  setStatus(
    tn("nearby_found", results.length, {
      radius: formatDistance(radiusKm),
      mag: magnitudeText(strongest.mag),
    })
  );

  container.innerHTML = results
    .slice(0, 12)
    .map(
      (q) => `
      <li>
        <button type="button" class="nearby-row" data-quake-id="${escapeHtml(q.id)}" aria-label="${escapeHtml(t("nearby_row_label", { mag: magnitudeText(q.mag), place: q.place || t("unknown_location"), distance: formatDistance(q.distance) }))}">
          <span class="mag-badge" style="background:${magnitudeColor(q.mag)};color:${magnitudeTextColor(q.mag)}">${fixed(q.mag)}</span>
          <span class="nearby-place">${escapeHtml(q.place || t("unknown_location"))}</span>
          <span class="nearby-meta">${formatDistance(q.distance)} · ${timeAgo(q.time)}</span>
        </button>
      </li>`
    )
    .join("");
  if (results.length > 12) {
    container.insertAdjacentHTML("beforeend", `<li class="nearby-more">${t("nearby_more", { n: num(results.length - 12) })}</li>`);
  }
}

function setStatus(html) {
  document.getElementById("nearby-status").innerHTML = html;
}
