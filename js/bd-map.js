import { magnitudeColor, magnitudeRadius, escapeHtml } from "./utils.js";
import { getTheme } from "./theme.js";
import { t, getLang, num, dateTime } from "./bd-i18n.js";

const BASEMAPS = {
  dark: "https://tiles.openfreemap.org/styles/dark",
  light: "https://tiles.openfreemap.org/styles/positron",
};
const ATTRIBUTION =
  '&copy; <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> ' +
  '<a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">&copy; OpenMapTiles</a> ' +
  'Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';

const BD_BOUNDS = [[20.3, 87.9], [26.9, 92.9]];

let map = null;
let basemap = null;
let layer = null;
let focusAll = false;
let lastData = null;

const LEVEL_COLORS = { 0: "#6b7686", 1: "#e8c468", 2: "#d2603f" };

export function setMapTheme(theme) {
  if (!basemap) return;
  const gl = basemap.getMaplibreMap && basemap.getMaplibreMap();
  if (gl) gl.setStyle(BASEMAPS[theme] || BASEMAPS.dark);
}

export function setFocus(all) {
  focusAll = all;
  if (lastData) fit(lastData);
}

function init() {
  map = L.map("bd-map", { zoomControl: true, scrollWheelZoom: false, attributionControl: true });
  try {
    basemap = L.maplibreGL({ style: BASEMAPS[getTheme()], attribution: ATTRIBUTION }).addTo(map);
  } catch (e) {
    map.attributionControl.addAttribution(ATTRIBUTION);
  }
  layer = L.layerGroup().addTo(map);
  map.fitBounds(BD_BOUNDS);
}

function fit(data) {
  const points = [];
  if (focusAll) {
    (data.regional_events || []).forEach((e) => points.push([e.lat, e.lon]));
    points.push(...BD_BOUNDS);
  }
  if (points.length > 2) map.fitBounds(L.latLngBounds(points).pad(0.08));
  else map.fitBounds(BD_BOUNDS);
}

function eventIcon(alert) {
  return L.divIcon({
    className: "",
    html: `<div class="event-marker ${escapeHtml(alert)}"></div>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  });
}

export function renderMap(data) {
  lastData = data;
  if (!map) init();
  layer.clearLayers();

  (data.earthquakes?.items || []).forEach((q) => {
    L.circleMarker([q.lat, q.lon], {
      radius: Math.min(magnitudeRadius(q.mag), 16),
      color: "#12161d",
      weight: 1,
      fillColor: magnitudeColor(q.mag),
      fillOpacity: 0.75,
    })
      .bindPopup(
        `<strong>M ${num(q.mag, 1)}</strong><br>${escapeHtml(q.place || "")}<br>` +
          `${escapeHtml(dateTime(q.time))}<br>${num(q.km_from_dhaka)} ${t("km")}`
      )
      .addTo(layer);
  });

  (data.divisions || []).forEach((d) => {
    const name = getLang() === "bn" ? d.bn : d.en;
    L.circleMarker([d.lat, d.lon], {
      radius: 9,
      color: "#ffffff",
      weight: 2,
      fillColor: LEVEL_COLORS[d.worst],
      fillOpacity: 1,
    })
      .bindTooltip(`${escapeHtml(name)} · ${t("level_" + d.worst)}`, { direction: "top" })
      .addTo(layer);
  });

  (data.regional_events || []).forEach((e) => {
    L.marker([e.lat, e.lon], { icon: eventIcon(e.alert) })
      .bindPopup(
        `<strong>${escapeHtml(e.name || "")}</strong><br>${escapeHtml(t("event_" + e.type))}, ` +
          `${escapeHtml(t("alert_label", { level: t("alert_" + e.alert) }))}<br>` +
          `${escapeHtml(t("km_to_coast", { km: num(e.km_to_bd_coast) }))}`
      )
      .addTo(layer);
  });

  fit(data);
  renderLegend();
}

export function renderLegend() {
  const el = document.getElementById("bd-legend");
  el.innerHTML = `
    <span class="legend-item"><span class="legend-dot" style="background:${LEVEL_COLORS[0]}"></span><span class="legend-dot" style="background:${LEVEL_COLORS[1]}"></span><span class="legend-dot" style="background:${LEVEL_COLORS[2]}"></span>${escapeHtml(t("legend_division"))}</span>
    <span class="legend-item"><span class="legend-dot" style="background:${magnitudeColor(4.5)}"></span>${escapeHtml(t("legend_quake"))}</span>
    <span class="legend-item"><span class="legend-diamond"></span>${escapeHtml(t("legend_event"))}</span>`;
}

export function invalidateMap() {
  if (map) setTimeout(() => map.invalidateSize(), 50);
}
