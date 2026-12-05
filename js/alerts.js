// alerts.js -- active US severe weather alerts panel (National Weather
// Service). Regional by nature -- NWS only covers the United States.
import { escapeHtml, formatDateTime, timeAgo } from "./utils.js";

let currentAlerts = null;
let activeSeverity = "";
let listenersAttached = false;

const SEVERITY_COLOR = {
  Extreme: "#b33a3a",
  Severe: "#d2603f",
  Moderate: "#e8c468",
  Minor: "#7dd5a8",
  Unknown: "#6b7686",
};

// Mirrors magnitudeTextColor()'s reasoning: Extreme's background is dark
// enough that near-black text fails WCAG AA contrast (3.09:1) -- every
// other severity passes comfortably with dark text.
const SEVERITY_TEXT_COLOR = {
  Extreme: "#ffffff",
  Severe: "#12161d",
  Moderate: "#12161d",
  Minor: "#12161d",
  Unknown: "#ffffff",
};

export function renderAlerts(data) {
  const container = document.getElementById("alerts-container");
  const controls = document.getElementById("alerts-controls");
  const alerts = data.us_weather_alerts;
  currentAlerts = alerts;

  if (!alerts || alerts.unavailable) {
    controls.classList.add("hidden");
    container.innerHTML = `<p class="empty-state">Weather alert data is temporarily unavailable. Check <a href="https://www.weather.gov/alerts" target="_blank" rel="noopener">weather.gov/alerts</a> directly.</p>`;
    return;
  }

  if (!alerts.active_count) {
    controls.classList.add("hidden");
    container.innerHTML = `<p class="empty-state">No active severe weather alerts in the US right now.</p>`;
    return;
  }

  controls.classList.remove("hidden");
  attachListenersOnce();
  renderSummary();
  renderList();
}

function attachListenersOnce() {
  if (listenersAttached) return;
  listenersAttached = true;
  document.getElementById("alerts-search").addEventListener("input", renderList);
  document.getElementById("alerts-severity").addEventListener("click", (event) => {
    const pill = event.target.closest("[data-severity]");
    if (!pill) return;
    activeSeverity = activeSeverity === pill.dataset.severity ? "" : pill.dataset.severity;
    renderSummary();
    renderList();
  });
}

function renderSummary() {
  const entries = Object.entries(currentAlerts.by_severity || {}).sort(
    (a, b) => severityRank(a[0]) - severityRank(b[0])
  );
  if (activeSeverity && !entries.some(([sev]) => sev === activeSeverity)) activeSeverity = "";
  document.getElementById("alerts-severity").innerHTML = entries
    .map(
      ([severity, count]) =>
        `<button type="button" class="severity-pill" data-severity="${escapeHtml(severity)}" aria-pressed="${activeSeverity === severity}" style="border-color:${colorFor(severity)}" title="Show only ${escapeHtml(severity)} alerts"><span class="severity-dot" style="background:${colorFor(severity)}"></span>${escapeHtml(severity)}: ${count}</button>`
    )
    .join("");
}

function renderList() {
  const container = document.getElementById("alerts-container");
  const search = document.getElementById("alerts-search").value.trim().toLowerCase();
  const top = currentAlerts.top_alerts || [];
  const filtered = top.filter(
    (a) =>
      (!activeSeverity || (a.severity || "Unknown") === activeSeverity) &&
      (!search || `${a.event || ""} ${a.area || ""} ${a.headline || ""}`.toLowerCase().includes(search))
  );

  const note = `<p class="alerts-note">Showing ${filtered.length} of the ${top.length} most severe alerts (${currentAlerts.active_count.toLocaleString()} active in total). Full list at <a href="https://www.weather.gov/alerts" target="_blank" rel="noopener">weather.gov/alerts</a>.</p>`;

  if (!filtered.length) {
    container.innerHTML = `<p class="empty-state">No alerts among the most severe ${top.length} match your filters.</p>${note}`;
    return;
  }

  const list = filtered
    .map((alert) => {
      const expires = alert.expires
        ? `<span class="alert-expiry" title="${escapeHtml(formatDateTime(alert.expires))}">${expiryText(alert.expires)}</span>`
        : "";
      return `
      <div class="alert-item">
        <span class="alert-severity" style="background:${colorFor(alert.severity)};color:${textColorFor(alert.severity)}">${escapeHtml(alert.severity || "Unknown")}</span>
        <div class="alert-body">
          <strong>${escapeHtml(alert.event || "Alert")}</strong>${expires}
          <p>${escapeHtml(alert.area || "")}</p>
          ${alert.headline ? `<p class="alert-headline">${escapeHtml(alert.headline)}</p>` : ""}
        </div>
      </div>`;
    })
    .join("");

  container.innerHTML = `<div class="alert-list">${list}</div>${note}`;
}

function expiryText(iso) {
  const ms = new Date(iso).getTime() - Date.now();
  if (!Number.isFinite(ms)) return "";
  if (ms <= 0) return `expired ${timeAgo(iso)}`;
  const hours = Math.round(ms / 3600000);
  return hours < 1 ? "expires within the hour" : hours < 48 ? `expires in ${hours}h` : `expires in ${Math.round(hours / 24)}d`;
}

function colorFor(severity) {
  return SEVERITY_COLOR[severity] || SEVERITY_COLOR.Unknown;
}

function textColorFor(severity) {
  return SEVERITY_TEXT_COLOR[severity] || SEVERITY_TEXT_COLOR.Unknown;
}

function severityRank(severity) {
  const order = { Extreme: 0, Severe: 1, Moderate: 2, Minor: 3, Unknown: 4 };
  return order[severity] ?? 5;
}
