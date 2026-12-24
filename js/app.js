// app.js -- entry point. Loads data/latest.json (regenerated every 15
// minutes by GitHub Actions -- see scripts/fetch_earthquake_data.py) and
// hands it to each panel's render function.
import { initLang, onLangChange, t, tn } from "./i18n.js";
import { escapeHtml, fetchJSON, fetchText, hoursSince, magnitudeText, safeUrl, timeAgo } from "./utils.js";
import { renderStats, updateLiveIndicator } from "./stats.js";
import { renderMap, setMapTheme } from "./map.js";
import { renderCharts, refreshChartTheme, renderHistoryChart } from "./charts.js";
import { renderCountries } from "./countries.js";
import { initTheme, onThemeChange } from "./theme.js";
import { renderTable } from "./table.js";
import { renderAlerts } from "./alerts.js";
import { renderNearby } from "./nearby.js";
import { renderHazards } from "./hazards.js";
import { renderTsunami, tsunamiInForce } from "./tsunami.js";
import { renderPlayback } from "./playback.js";
import { renderNotify } from "./notify.js";
import { renderCompare } from "./compare.js";
import { renderChecklist } from "./checklist.js";
import { initOffline } from "./offline.js";

const DATA_URL = "data/latest.json";
const HISTORY_URL = "data/history.csv";
// The pipeline runs every 15 minutes; GitHub's scheduler can lag, so only
// warn once the data is clearly older than a couple of missed runs.
const STALE_AFTER_HOURS = 2;
const BROWSER_REFRESH_MS = 5 * 60 * 1000; // re-poll every 5 min in the open tab

let latestData = null;
let historyCSV = null;
let errorKey = null; // the message in the error banner, if it is showing

async function load() {
  try {
    const data = await fetchJSON(DATA_URL);
    hideError();
    latestData = data;
    render(data);
  } catch (error) {
    console.error("EarthPulse: failed to load data/latest.json", error);
    showError(latestData ? "error_refresh" : "error_load");
  }
  loadHistory();
}

async function loadHistory() {
  try {
    historyCSV = await fetchText(HISTORY_URL);
    renderHistoryChart(historyCSV);
  } catch (error) {
    console.error("EarthPulse: failed to load data/history.csv", error);
    const summary = document.getElementById("history-summary");
    if (summary) summary.textContent = t("history_error");
  }
}

function showError(key) {
  errorKey = key;
  const banner = document.getElementById("error-banner");
  banner.querySelector("[data-error-text]").textContent = t(key);
  banner.classList.remove("hidden");
}

function hideError() {
  errorKey = null;
  document.getElementById("error-banner").classList.add("hidden");
}

function renderStaleBanner(data) {
  const banner = document.getElementById("stale-banner");
  const hours = hoursSince(data.generated_at);
  if (data.generated_at && hours > STALE_AFTER_HOURS) {
    const age = hours < 48 ? tn("age_hours", Math.round(hours)) : tn("age_days", Math.round(hours / 24));
    banner.querySelector("[data-stale-text]").textContent = t("stale", { age });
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
  renderTsunami(data);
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

  const tsunamiMessage = tsunamiInForce(data);

  if (tsunamiMessage) {
    banner.classList.remove("hidden");
    content.innerHTML =
      t("banner_tsunami", {
        level: t(`tsunami_${tsunamiMessage.level}`),
        place: escapeHtml(tsunamiMessage.place || t("unknown_location")),
        when: timeAgo(tsunamiMessage.issued),
      }) +
      ` <a href="${escapeHtml(safeUrl(tsunamiMessage.url))}" target="_blank" rel="noopener">${t("banner_tsunami_link")}</a>`;
  } else if (strongest && strongest.mag >= 6) {
    banner.classList.remove("hidden");
    const details = strongest.url
      ? ` <a href="${escapeHtml(strongest.url)}" target="_blank" rel="noopener">${t("banner_details")}</a>`
      : "";
    const tsunami = strongest.tsunami ? ` ${t("banner_tsunami_flag")}` : "";
    content.innerHTML = `${t("banner_quake", {
      mag: magnitudeText(strongest.mag),
      place: escapeHtml(strongest.place || t("unknown_location")),
      when: timeAgo(strongest.time),
    })}${tsunami}${details}`;
  } else if (hasExtremeWeather) {
    banner.classList.remove("hidden");
    content.innerHTML = t("banner_weather");
  } else {
    banner.classList.add("hidden");
  }
}

initTheme();
onThemeChange((theme) => {
  setMapTheme(theme);
  refreshChartTheme();
});

// Everything the panels wrote themselves has to be written again.
onLangChange(() => {
  renderCompare();
  renderChecklist();
  if (latestData) render(latestData);
  if (historyCSV) renderHistoryChart(historyCSV);
  if (errorKey) showError(errorKey);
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

// Pick the language first, so no panel is drawn in the wrong one.
await initLang();
renderCompare();
renderChecklist();
load();
initOffline();
setInterval(() => {
  lastLoad = Date.now();
  load();
}, BROWSER_REFRESH_MS);
