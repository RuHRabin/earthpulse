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
import { fixed, localDigits, num, onLangChange, t } from "./i18n.js";
import {
  escapeHtml,
  fetchJSON,
  formatDateTime,
  getUrlParam,
  hazardType,
  magnitudeColor,
  magnitudeDescription,
  magnitudeLegend,
  magnitudeRadius,
  magnitudeText,
  pagerDescription,
  safeUrl,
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
let hazardLayer = null;
let plateLayer = null;
let lastHazards = [];
let playbackTime = null; // null = live; otherwise only quakes up to this moment
const layersOn = new Set((getUrlParam("layers") || "").split(",").filter(Boolean));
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
    hazardLayer = L.layerGroup();
    // Plate lines get their own pane under the quakes, so they never block a click.
    map.createPane("plates").style.zIndex = 390;
    map.getPane("plates").style.pointerEvents = "none";
    renderLegend();
    onLangChange(() => {
      map.closePopup(); // its text is in the old language
      renderLegend();
    });
    attachMapControls();
  }

  lastQuakes = data.today_quakes || [];
  lastHazards = data.world_hazards?.events || [];
  drawMarkers();
  drawHazards();
}

// Called by playback.js. Pass null to go back to the live view.
export function setPlaybackTime(time) {
  if (time === playbackTime) return;
  playbackTime = time;
  if (map) drawMarkers();
}

function drawMarkers() {
  markerLayer.clearLayers();
  // Draw small quakes first so the big ones sit on top and stay clickable.
  const visible = lastQuakes
    .filter((q) => q.lat != null && q.lon != null && (q.mag ?? 0) >= minMagnitude)
    .filter((q) => playbackTime === null || new Date(q.time).getTime() <= playbackTime)
    .sort((a, b) => (a.mag ?? 0) - (b.mag ?? 0));

  visible.forEach((quake) => {
    const color = magnitudeColor(quake.mag);
    // During a replay, quakes from the last simulated hour stand out.
    const justHappened = playbackTime !== null && playbackTime - new Date(quake.time).getTime() < 3600000;
    const marker = L.circleMarker([quake.lat, quake.lon], {
      radius: magnitudeRadius(quake.mag),
      color,
      fillColor: color,
      fillOpacity: playbackTime === null ? 0.55 : justHappened ? 0.9 : 0.25,
      weight: justHappened ? 3 : 1,
    });
    marker.bindPopup(buildPopup(quake));
    marker.bindTooltip(`${magnitudeText(quake.mag)} \u2014 ${escapeHtml(quake.place || t("unknown_location"))}`, {
      direction: "top",
      offset: [0, -4],
    });
    markerLayer.addLayer(marker);
  });

  const count = document.getElementById("map-count");
  if (count) {
    const total = lastQuakes.length;
    count.textContent =
      minMagnitude > 0 || playbackTime !== null
        ? t("map_count_some", { n: num(visible.length), total: num(total) }) +
          (minMagnitude > 0 ? ` (${t("mag_plus", { mag: localDigits(String(minMagnitude)) })})` : "")
        : t("map_count_all", { total: num(total) });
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
  bindLayerToggle("layer-plates", "plates", drawPlates);
  bindLayerToggle("layer-hazards", "hazards", drawHazards);
  const reset = document.getElementById("map-reset-view");
  if (reset) reset.addEventListener("click", () => map.setView([15, 10], 2));
}

function bindLayerToggle(inputId, name, draw) {
  const input = document.getElementById(inputId);
  input.checked = layersOn.has(name);
  input.addEventListener("change", () => {
    if (input.checked) layersOn.add(name);
    else layersOn.delete(name);
    setUrlParams({ layers: [...layersOn].join(",") });
    draw();
  });
  if (input.checked) draw();
}

// Tectonic plate boundaries: loaded the first time someone asks for them.
async function drawPlates() {
  if (!layersOn.has("plates")) {
    if (plateLayer) plateLayer.remove();
    return;
  }
  if (!plateLayer) {
    try {
      const boundaries = await fetchJSON("assets/plate-boundaries.json");
      plateLayer ||= L.geoJSON(boundaries, {
        pane: "plates",
        interactive: false,
        style: { color: "#8b7bd8", weight: 1.5, opacity: 0.8 },
        attribution: 'Plates: <a href="https://github.com/fraxen/tectonicplates" target="_blank" rel="noopener">Bird 2003 / Ahlenius</a> (ODC-By)',
      });
    } catch (error) {
      console.error("EarthPulse: failed to load plate boundaries", error);
      layersOn.delete("plates");
      document.getElementById("layer-plates").checked = false;
      return;
    }
  }
  // It may have been switched off again while the file was loading.
  if (layersOn.has("plates")) plateLayer.addTo(map);
}

function drawHazards() {
  hazardLayer.clearLayers();
  if (!layersOn.has("hazards")) {
    hazardLayer.remove();
    return;
  }
  lastHazards.forEach((hazard) => {
    const info = hazardType(hazard.type);
    L.marker([hazard.lat, hazard.lon], {
      icon: L.divIcon({
        className: `hazard-marker hazard-${escapeHtml(hazard.alert.toLowerCase())}`,
        html: info.icon,
        iconSize: [26, 26],
      }),
      alt: `${info.label}: ${hazard.name || hazard.country || t("unknown")}`,
    })
      .bindPopup(buildHazardPopup(hazard))
      .addTo(hazardLayer);
  });
  hazardLayer.addTo(map);
}

// Used by the hazards list: switch the layer on and open this event.
export function focusHazard(hazard) {
  if (!map) return;
  const input = document.getElementById("layer-hazards");
  if (!input.checked) input.click();
  document.getElementById("map").scrollIntoView({ behavior: "smooth", block: "start" });
  map.flyTo([hazard.lat, hazard.lon], Math.max(map.getZoom(), 4), { duration: 0.8 });
  L.popup().setLatLng([hazard.lat, hazard.lon]).setContent(buildHazardPopup(hazard)).openOn(map);
}

function buildHazardPopup(hazard) {
  const info = hazardType(hazard.type);
  const url = safeUrl(hazard.url);
  return `
    <div class="map-popup">
      <strong>${escapeHtml(hazard.name || info.label)}</strong>
      <div>${info.label}, ${escapeHtml(t(`hazard_level_${hazard.alert.toLowerCase()}`))}</div>
      ${hazard.severity_text ? `<div class="popup-desc">${escapeHtml(hazard.severity_text)}</div>` : ""}
      ${url ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener">${t("hazard_report")}</a>` : ""}
    </div>`;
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
    .bindTooltip(t("you_are_here"))
    .addTo(userLayer);
  map.fitBounds(L.latLng(lat, lon).toBounds(radiusKm * 2000), { maxZoom: 7 });
}

export function clearUserLocation() {
  if (userLayer) userLayer.clearLayers();
}

function buildPopup(quake) {
  const depthText = quake.depth_km != null ? t("km", { n: fixed(quake.depth_km) }) : "\u2014";
  const detailLink = quake.url
    ? `<a href="${quake.url}" target="_blank" rel="noopener">${t("usgs_page")}</a>`
    : "";
  return `
    <div class="map-popup">
      <strong>${magnitudeText(quake.mag)}</strong> \u2014 ${escapeHtml(quake.place || t("unknown_location"))}
      <div class="popup-desc">${magnitudeDescription(quake.mag)}</div>
      <div>${t("popup_depth", { depth: depthText })}${quake.depth_km >= 300 ? ` ${t("popup_deep")}` : ""}</div>
      <div>${formatDateTime(quake.time)} (${timeAgo(quake.time)})</div>
      ${pagerDescription(quake.alert) ? `<div>${t("popup_impact", { level: t(`pager_${quake.alert}`), desc: pagerDescription(quake.alert) })}</div>` : ""}
      ${quake.tsunami ? `<div class="popup-tsunami">${t("tsunami_flag_set")}</div>` : ""}
      ${detailLink}
    </div>`;
}

function renderLegend() {
  const legend = document.getElementById("map-legend");
  legend.innerHTML = magnitudeLegend()
    .map(
      (band) =>
        `<span class="legend-item"><span class="legend-dot" style="background:${band.color}"></span>${t("mag", { mag: escapeHtml(localDigits(band.label)) })}</span>`
    )
    .join("");
}
