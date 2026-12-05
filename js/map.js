// map.js -- the live earthquake map. Leaflet, MapLibre GL, and the
// maplibre-gl-leaflet bridge are all loaded globally via <script> tags in
// index.html (see the note in that file about why this project doesn't
// use a bundler), so `L` and the MapLibre globals are available here.
//
// The basemap is OpenFreeMap's "dark" vector style, rendered by MapLibre
// GL and bridged into this Leaflet map -- NOT a plain Leaflet raster
// tileLayer. That's a deliberate, slightly more complex choice: CARTO's
// free raster dark tiles (basemaps.cartocdn.com), which this project used
// originally, started requiring an API key in August 2026. OpenFreeMap is
// currently free, keyless, and has no published request limit. If it ever
// changes too, swap the `style:` URL below (or the whole layer) for
// whatever's current -- everything else in this file (markers, popups,
// legend) is independent of the basemap and doesn't need to change.
import {
  escapeHtml,
  formatDateTime,
  getUrlParam,
  magnitudeColor,
  magnitudeDescription,
  magnitudeLegend,
  magnitudeRadius,
  setUrlParams,
  timeAgo,
} from "./utils.js";
import { getTheme } from "./theme.js";

// One OpenFreeMap style per theme, so the basemap matches the page.
const BASEMAP_STYLES = {
  dark: "https://tiles.openfreemap.org/styles/dark",
  light: "https://tiles.openfreemap.org/styles/positron",
};
const BASEMAP_ATTRIBUTION =
  'Basemap &copy; <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> &copy; <a href="https://openmaptiles.org" target="_blank" rel="noopener">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';

let map = null;
let markerLayer = null;
let basemapLayer = null;
let userLayer = null;
let lastQuakes = [];
let minMagnitude = parseFloat(getUrlParam("mapmag") || "0") || 0;

// Called by app.js when the visitor flips the theme.
export function setMapTheme(theme) {
  if (!basemapLayer) return;
  const glMap = basemapLayer.getMaplibreMap && basemapLayer.getMaplibreMap();
  if (glMap) glMap.setStyle(BASEMAP_STYLES[theme] || BASEMAP_STYLES.dark);
}

export function renderMap(data) {
  if (!map) {
    map = L.map("quake-map", {
      // draw the quake circles on a <canvas> instead of SVG (also faster with many markers)
      preferCanvas: true,
      worldCopyJump: true,
      scrollWheelZoom: false,
      minZoom: 2,
      // MapLibre GL (unlike Leaflet's own raster tiles) can misbehave if a
      // user pans/zooms out past the poles, per the maplibre-gl-leaflet
      // project's own example -- constrain to valid Web Mercator latitudes
      // as a defensive measure. Longitude is left open since
      // worldCopyJump already handles horizontal wrapping.
      maxBounds: [
        [-85, -Infinity],
        [85, Infinity],
      ],
    }).setView([15, 10], 2);
    // Leaflet's default attribution prefix includes an inline SVG flag; keep the credit as plain text
    map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');

    basemapLayer = L.maplibreGL({
      style: BASEMAP_STYLES[getTheme()],
      attribution: BASEMAP_ATTRIBUTION,
    }).addTo(map);

    markerLayer = L.layerGroup().addTo(map);
    userLayer = L.layerGroup().addTo(map);
    renderLegend();
    attachMapControls();
  }

  lastQuakes = data.today_quakes || [];
  drawMarkers();
}

function drawMarkers() {
  markerLayer.clearLayers();
  // Draw small quakes first so the big ones sit on top and stay clickable.
  const visible = lastQuakes
    .filter((q) => q.lat != null && q.lon != null && (q.mag ?? 0) >= minMagnitude)
    .sort((a, b) => (a.mag ?? 0) - (b.mag ?? 0));

  visible.forEach((quake) => {
    const color = magnitudeColor(quake.mag);
    const marker = L.circleMarker([quake.lat, quake.lon], {
      radius: magnitudeRadius(quake.mag),
      color,
      fillColor: color,
      fillOpacity: 0.55,
      weight: 1,
    });
    marker.bindPopup(buildPopup(quake));
    marker.bindTooltip(`M${quake.mag != null ? quake.mag.toFixed(1) : "?"} \u2014 ${escapeHtml(quake.place || "Unknown")}`, {
      direction: "top",
      offset: [0, -4],
    });
    markerLayer.addLayer(marker);
  });

  const count = document.getElementById("map-count");
  if (count) {
    const total = lastQuakes.length;
    count.textContent =
      minMagnitude > 0
        ? `Showing ${visible.length.toLocaleString()} of ${total.toLocaleString()} earthquakes (M${minMagnitude}+)`
        : `Showing all ${total.toLocaleString()} earthquakes`;
  }
}

function attachMapControls() {
  const filter = document.getElementById("map-mag-filter");
  if (filter) {
    filter.value = String(minMagnitude);
    if (filter.value !== String(minMagnitude)) {
      minMagnitude = 0;
      filter.value = "0";
    }
    filter.addEventListener("change", () => {
      minMagnitude = parseFloat(filter.value) || 0;
      setUrlParams({ mapmag: filter.value });
      drawMarkers();
    });
  }
  const reset = document.getElementById("map-reset-view");
  if (reset) reset.addEventListener("click", () => map.setView([15, 10], 2));
}

// Zoom to any quake (including 30-day ones not drawn on the 24h map) and open
// its popup. Used by the table's "show on map" buttons and the Near-me list.
export function focusQuake(quake) {
  if (!map || quake.lat == null || quake.lon == null) return;
  document.getElementById("map").scrollIntoView({ behavior: "smooth", block: "start" });
  map.flyTo([quake.lat, quake.lon], Math.max(map.getZoom(), 5), { duration: 0.8 });
  L.popup().setLatLng([quake.lat, quake.lon]).setContent(buildPopup(quake)).openOn(map);
}

// Show the visitor's location and the search radius used by the Near-me finder.
export function showUserLocation(lat, lon, radiusKm) {
  if (!map) return;
  userLayer.clearLayers();
  L.circle([lat, lon], {
    radius: radiusKm * 1000,
    color: "#4fd8c4",
    weight: 1,
    fillOpacity: 0.05,
    dashArray: "4 4",
    interactive: false,
  }).addTo(userLayer);
  L.circleMarker([lat, lon], {
    radius: 7,
    color: "#ffffff",
    weight: 2,
    fillColor: "#3b82f6",
    fillOpacity: 1,
  })
    .bindTooltip("You are here (approximate)")
    .addTo(userLayer);
  map.fitBounds(L.latLng(lat, lon).toBounds(radiusKm * 2000), { maxZoom: 7 });
}

export function clearUserLocation() {
  if (userLayer) userLayer.clearLayers();
}

function buildPopup(quake) {
  const magText = quake.mag != null ? quake.mag.toFixed(1) : "?";
  const depthText = quake.depth_km != null ? `${quake.depth_km.toFixed(1)} km` : "\u2014";
  const detailLink = quake.url
    ? `<a href="${quake.url}" target="_blank" rel="noopener">USGS event page</a>`
    : "";
  return `
    <div class="map-popup">
      <strong>M${magText}</strong> \u2014 ${escapeHtml(quake.place || "Unknown location")}
      <div class="popup-desc">${magnitudeDescription(quake.mag)}</div>
      <div>Depth: ${depthText}${quake.depth_km >= 300 ? " (deep \u2014 usually much less shaking at the surface)" : ""}</div>
      <div>${formatDateTime(quake.time)} (${timeAgo(quake.time)})</div>
      ${quake.tsunami ? '<div class="popup-tsunami">Tsunami flag set</div>' : ""}
      ${detailLink}
    </div>`;
}

function renderLegend() {
  const legend = document.getElementById("map-legend");
  legend.innerHTML = magnitudeLegend()
    .map(
      (band) =>
        `<span class="legend-item"><span class="legend-dot" style="background:${band.color}"></span>M${band.label}</span>`
    )
    .join("");
}
