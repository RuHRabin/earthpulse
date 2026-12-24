// utils.js -- small, shared helpers with no dependencies on the DOM
// structure of any one panel, so every other module can import from here
// without creating circular imports.
import { fixed, locale, num, t } from "./i18n.js";

// The magnitude scale is drawn from topographic elevation-banding (the
// green-to-amber-to-rust gradient cartographers use for low-to-high
// terrain), repurposed here so color always encodes real information
// rather than acting as decoration.
const MAGNITUDE_SCALE = [
  { max: 3, color: "#7dd5a8", label: "<3" },
  { max: 4, color: "#c9d571", label: "3-4" },
  { max: 5, color: "#e8c468", label: "4-5" },
  { max: 6, color: "#e3914f", label: "5-6" },
  { max: 7, color: "#d2603f", label: "6-7" },
  { max: Infinity, color: "#b33a3a", label: "7+" },
];

export function magnitudeColor(mag) {
  if (mag == null) return "#6b7686";
  const band = MAGNITUDE_SCALE.find((b) => mag < b.max);
  return band ? band.color : MAGNITUDE_SCALE[MAGNITUDE_SCALE.length - 1].color;
}

// The top band (#b33a3a) and the "unknown magnitude" grey (#6b7686) are
// both dark enough that near-black label text fails WCAG AA contrast --
// every other band passes comfortably with dark text.
export function magnitudeTextColor(mag) {
  return mag == null || mag >= 7 ? "#ffffff" : "#12161d";
}

// "M5.4" in the visitor's language ("M?" when there is no magnitude yet).
export function magnitudeText(mag) {
  return t("mag", { mag: fixed(mag) });
}

export function magnitudeRadius(mag) {
  if (mag == null) return 3;
  return Math.max(3, mag * 2.6);
}

export function magnitudeLegend() {
  return MAGNITUDE_SCALE.map((b) => ({ color: b.color, label: b.label }));
}

export function timeAgo(isoString) {
  if (!isoString) return "\u2014";
  const diffMs = Date.now() - new Date(isoString).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return t("ago_now");
  if (mins < 60) return t("ago_minutes", { n: num(mins) });
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return t("ago_hours", { n: num(hrs) });
  const days = Math.floor(hrs / 24);
  return t("ago_days", { n: num(days) });
}

export function formatDateTime(isoString) {
  if (!isoString) return "\u2014";
  const date = new Date(isoString);
  return date.toLocaleString(locale(), {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str ?? "";
  return div.innerHTML;
}

export async function fetchJSON(path) {
  const res = await fetch(`${path}?t=${Date.now()}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`Failed to fetch ${path}: ${res.status}`);
  return res.json();
}

// Great-circle distance in km between two lat/lon points (haversine).
// Used by the "Near me" finder -- runs entirely in the browser, so the
// visitor's location never leaves their device.
export function distanceKm(lat1, lon1, lat2, lon2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function formatDistance(km) {
  if (km == null) return "—";
  return t("km", { n: km < 10 ? fixed(km) : num(Math.round(km)) });
}

// Hours since an ISO timestamp (or Infinity if missing/invalid).
export function hoursSince(isoString) {
  const t = new Date(isoString).getTime();
  return Number.isFinite(t) ? (Date.now() - t) / 3600000 : Infinity;
}

// Turn an array of flat objects into a CSV file and trigger a download.
export function downloadCSV(filename, columns, rows) {
  const quote = (v) => {
    const s = v == null ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [columns.map((c) => quote(c.label)).join(",")];
  rows.forEach((row) => lines.push(columns.map((c) => quote(c.value(row))).join(",")));
  downloadFile(filename, "text/csv;charset=utf-8", lines.join("\n") + "\n");
}

export function downloadFile(filename, type, content) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Copy text, and say so on the button that was pressed for a moment.
export async function copyFromButton(button, text, labelKey) {
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = t("copied");
  } catch (e) {
    window.prompt(t("copy_prompt"), text);
  }
  setTimeout(() => (button.textContent = t(labelKey)), 2000);
}

// The address of this page with only the given parameters.
export function pageUrl(params, hash = "") {
  return `${window.location.origin}${window.location.pathname}?${new URLSearchParams(params)}${hash}`;
}

// Shareable view state lives in the URL query string (e.g. ?minmag=5&country=Japan),
// so a filtered table can be bookmarked or sent to someone.
export function getUrlParam(name) {
  return new URLSearchParams(window.location.search).get(name);
}

export function setUrlParams(params) {
  const search = new URLSearchParams(window.location.search);
  Object.entries(params).forEach(([key, value]) => {
    if (value == null || value === "" || value === "0") search.delete(key);
    else search.set(key, value);
  });
  const qs = search.toString();
  const url = `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`;
  window.history.replaceState(null, "", url);
}

// Plain-language description of what a quake of a given magnitude usually
// feels like near the epicentre. Shared by the map popups and the magnitude guide.
export function magnitudeDescription(mag) {
  if (mag == null) return t("feels_unknown");
  if (mag < 3) return t("feels_1");
  if (mag < 4) return t("feels_2");
  if (mag < 5) return t("feels_3");
  if (mag < 6) return t("feels_4");
  if (mag < 7) return t("feels_5");
  return t("feels_6");
}

// GDACS event types shown in the worldwide-hazards panel and on the map.
export const HAZARD_ICONS = {
  TC: "\u{1F300}",
  FL: "\u{1F30A}",
  VO: "\u{1F30B}",
  WF: "\u{1F525}",
  DR: "\u{1F3DC}\uFE0F",
};

export function hazardType(type) {
  const known = HAZARD_ICONS[type] ? type : "unknown";
  return {
    icon: HAZARD_ICONS[type] || "\u26A0\uFE0F",
    label: t(`hazard_${known}`),
    plural: t(`hazards_${known}`),
  };
}

// Only allow web links from data feeds into an href.
export function safeUrl(url) {
  return /^https?:\/\//i.test(url || "") ? url : "";
}

// USGS PAGER: an automatic estimate of likely deaths and economic losses.
// Green means little or no impact is expected, so callers only highlight the rest.
export function pagerDescription(level) {
  return ["green", "yellow", "orange", "red"].includes(level) ? t(`pager_${level}_desc`) : undefined;
}

export function fetchText(path) {
  return fetch(`${path}?t=${Date.now()}`, { cache: "no-store" }).then((res) => {
    if (!res.ok) throw new Error(`Failed to fetch ${path}: ${res.status}`);
    return res.text();
  });
}
