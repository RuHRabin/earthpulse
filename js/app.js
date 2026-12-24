// app.js -- entry point. Loads data/latest.json (regenerated every 15
// minutes by GitHub Actions -- see scripts/fetch_earthquake_data.py) and
// hands it to each panel's render function.
import { fetchJSON, fetchText, hoursSince, timeAgo } from "./utils.js";
import { renderStats, updateLiveIndicator } from "./stats.js";
import { renderMap, setMapTheme } from "./map.js";
import { renderCharts, refreshChartTheme, renderHistoryChart } from "./charts.js";
import { renderCountries } from "./countries.js";
import { initTheme, onThemeChange } from "./theme.js";
import { renderTable } from "./table.js";
import { renderAlerts } from "./alerts.js";
import { renderNearby } from "./nearby.js";
import { renderHazards } from "./hazards.js";
import { renderPlayback } from "./playback.js";
import { renderNotify } from "./notify.js";

const DATA_URL = "data/latest.json";
const HISTORY_URL = "data/history.csv";
// The pipeline runs every 15 minutes; GitHub's scheduler can lag, so only
// warn once the data is clearly older than a couple of missed runs.
const STALE_AFTER_HOURS = 2;
const BROWSER_REFRESH_MS = 5 * 60 * 1000; // re-poll every 5 min in the open tab

let hasRendered = false;

async function load() {
  try {
    const data = await fetchJSON(DATA_URL);
    hideError();
    render(data);
    hasRendered = true;
  } catch (error) {
    console.error("EarthPulse: failed to load data/latest.json", error);
    showError(
      hasRendered
        ? "Couldn't refresh the data \u2014 showing the last version that loaded."
        : "Couldn't load earthquake data. Check your connection and try again."
    );
  }
  loadHistory();
}

async function loadHistory() {
  try {
    renderHistoryChart(await fetchText(HISTORY_URL));
  } catch (error) {
    console.error("EarthPulse: failed to load data/history.csv", error);
    const summary = document.getElementById("history-summary");
    if (summary) summary.textContent = "History data couldn't be loaded.";
  }
}

function showError(message) {
  const banner = document.getElementById("error-banner");
  banner.querySelector("[data-error-text]").textContent = message;
  banner.classList.remove("hidden");
}

function hideError() {
  document.getElementById("error-banner").classList.add("hidden");
}

function renderStaleBanner(data) {
  const banner = document.getElementById("stale-banner");
  const hours = hoursSince(data.generated_at);
  if (data.generated_at && hours > STALE_AFTER_HOURS) {
    const age = hours < 48 ? `${Math.round(hours)} hours` : `${Math.round(hours / 24)} days`;
    banner.querySelector("[data-stale-text]").textContent =
      `Heads up: this data is ${age} old, so the automatic update may have stopped. Recent earthquakes may be missing.`;
    banner.classList.remove("hidden");
  } else {
    banner.classList.add("hidden");
  }
}

function render(data) {
  updateLiveIndicator(data);
  renderStaleBanner(data);
  renderStats(data);
  renderSignificantBanner(data);
  renderMap(data);
  renderCharts(data);
  renderCountries(data);
  renderTable(data);
  renderAlerts(data);
  renderNearby(data);
  renderPlayback(data);
  renderHazards(data);
  renderNotify(data);
}

function renderSignificantBanner(data) {
  const banner = document.getElementById("significant-banner");
  // Write into the inner .container (not the banner itself) so the text keeps
  // the page's max-width and side padding.
  const content = banner.querySelector(".container");
  const strongest = data.strongest_today;
  const hasExtremeWeather = (data.us_weather_alerts?.by_severity?.Extreme || 0) > 0;

  if (strongest && strongest.mag >= 6) {
    banner.classList.remove("hidden");
    const details = strongest.url
      ? ` <a href="${escapeHtmlLocal(strongest.url)}" target="_blank" rel="noopener">USGS details</a>`
      : "";
    const tsunami = strongest.tsunami ? " Tsunami flag set \u2014 follow official tsunami warning centres." : "";
    content.innerHTML = `Significant earthquake: <strong>M${strongest.mag.toFixed(1)}</strong> \u2014 ${escapeHtmlLocal(strongest.place || "location unknown")}, ${timeAgo(strongest.time)}.${tsunami}${details}`;
  } else if (hasExtremeWeather) {
    banner.classList.remove("hidden");
    content.innerHTML = `Extreme severe weather alerts are active in the US \u2014 see Alerts below.`;
  } else {
    banner.classList.add("hidden");
  }
}

// Tiny local copy so this file has no import solely for one string escape.
function escapeHtmlLocal(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

initTheme();
onThemeChange((theme) => {
  setMapTheme(theme);
  refreshChartTheme();
});

document.getElementById("current-year").textContent = new Date().getFullYear();

document.getElementById("error-retry").addEventListener("click", load);

// Press "/" anywhere (outside a text field) to jump to the earthquake search.
document.addEventListener("keydown", (event) => {
  if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
  const tag = (event.target.tagName || "").toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select" || event.target.isContentEditable) return;
  event.preventDefault();
  const search = document.getElementById("quake-search");
  search.scrollIntoView({ behavior: "smooth", block: "center" });
  search.focus({ preventScroll: true });
});

// Back-to-top button appears once the visitor has scrolled past the hero.
const toTop = document.getElementById("back-to-top");
window.addEventListener(
  "scroll",
  () => toTop.classList.toggle("visible", window.scrollY > 900),
  { passive: true }
);
toTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));

// Refresh immediately when the visitor comes back to a tab that's been hidden,
// so a backgrounded dashboard never shows stale numbers on return.
let lastLoad = Date.now();
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && Date.now() - lastLoad > 60 * 1000) {
    lastLoad = Date.now();
    load();
  }
});

load();
setInterval(() => {
  lastLoad = Date.now();
  load();
}, BROWSER_REFRESH_MS);
