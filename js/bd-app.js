import { escapeHtml, magnitudeColor, magnitudeTextColor } from "./utils.js";
import { initTheme, onThemeChange } from "./theme.js";
import {
  initLang, onLangChange, t, getLang, num, weekdayShort, weekdayLong, dayMonth, dateTime, relativeTime,
} from "./bd-i18n.js";
import { renderMap, setMapTheme, setFocus, invalidateMap } from "./bd-map.js";

const DATA_URL = "data/bangladesh.json";
const REFRESH_MS = 5 * 60 * 1000;
const STALE_AFTER_MS = 3 * 60 * 60 * 1000;
const OUTLOOK_DAYS = 3;
const RISK_KINDS = ["rain", "heat", "wind", "thunder"];
const TAB_KINDS = ["cyclone", "flood", "lightning", "heat", "quake"];

let data = null;
let activeTab = null;
let quakesExpanded = false;

const ICON_PATHS = {
  rain: '<path d="M12 3c3 4 6 7 6 10a6 6 0 0 1-12 0c0-3 3-6 6-10Z"/>',
  heat: '<path d="M14 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0Z"/>',
  wind: '<path d="M3 8h10a3 3 0 1 0-3-3"/><path d="M3 12h14a3 3 0 1 1-3 3"/><path d="M3 16h7"/>',
  thunder: '<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/>',
};

function icon(kind) {
  return `<svg class="risk-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[kind]}</svg>`;
}

function divisionName(d) {
  return getLang() === "bn" ? d.bn : d.en;
}

function riverName(r) {
  return getLang() === "bn" ? r.bn : r.en;
}

function divisionLevel(division, kind, days = OUTLOOK_DAYS) {
  return Math.max(0, ...division.days.slice(0, days).map((d) => d.risk[kind] || 0));
}

function levelPill(level) {
  return `<span class="level-pill lv${level}">${escapeHtml(t("level_" + level))}</span>`;
}

function strongestAgreement(kind) {
  let best = 0;
  let total = 0;
  (data.divisions || []).forEach((division) => {
    division.days.slice(0, OUTLOOK_DAYS).forEach((day) => {
      if ((day.risk[kind] || 0) > 0 && day.agree) {
        best = Math.max(best, day.agree[kind] || 0);
        total = Math.max(total, day.models || 0);
      }
    });
  });
  return { best, total };
}

function renderNotices() {
  const parts = [];
  if (data.sample) parts.push(t("sample_notice"));
  if ((data.stale_sections || []).length) {
    const names = data.stale_sections
      .map((key) => t({ earthquakes: "sec_quakes", regional_events: "sec_events", divisions: "sec_forecast", rivers: "sec_rivers" }[key] || key))
      .join(getLang() === "bn" ? "، " : ", ");
    parts.push(t("stale_notice", { sections: names }));
  }
  const age = Date.now() - new Date(data.generated_at).getTime();
  if (!data.sample && age > STALE_AFTER_MS) parts.push(t("old_notice"));

  const bar = document.getElementById("data-notice");
  document.getElementById("data-notice-text").textContent = parts.join(" ");
  bar.classList.toggle("hidden", parts.length === 0);

  document.getElementById("last-updated-text").textContent = data.sample
    ? t("sample_notice").split("।")[0].split(".")[0]
    : t("updated", { when: relativeTime(data.generated_at) });
  document.getElementById("live-dot").classList.toggle("dot-pending", Boolean(data.sample) || age > STALE_AFTER_MS);
}

function renderOutlook() {
  const el = document.getElementById("outlook-list");
  const divisions = data.divisions || [];
  const today = divisions[0]?.days[0]?.date;
  const rows = (data.risk_summary || []).filter((r) => RISK_KINDS.includes(r.type));

  if (!rows.length) {
    el.innerHTML = `<div class="outlook-empty">${escapeHtml(t("outlook_none"))}</div>`;
    return;
  }

  el.innerHTML = rows
    .map((risk) => {
      const chips = divisions
        .map((d) => ({ d, level: divisionLevel(d, risk.type) }))
        .filter((x) => x.level > 0)
        .sort((a, b) => b.level - a.level)
        .map((x) => `<span class="div-chip lv${x.level}" title="${escapeHtml(t("level_" + x.level))}">${escapeHtml(divisionName(x.d))}</span>`)
        .join("");
      const from = risk.first_date === today ? t("fc_day_today") : t("outlook_from", { day: weekdayLong(risk.first_date) });
      const agreement = strongestAgreement(risk.type);
      const agreeText = agreement.total > 1 ? ` \u00b7 ${t("agree_label", { n: num(agreement.best), total: num(agreement.total) })}` : "";
      return `
        <div class="outlook-row">
          <div class="outlook-kind">
            <strong>${icon(risk.type)}${escapeHtml(t("risk_" + risk.type))}</strong>
            <small>${escapeHtml(t("risk_" + risk.type + "_hint"))}</small>
          </div>
          <div class="outlook-where">${levelPill(risk.level)}${chips}<span class="outlook-when">${escapeHtml(from + agreeText)}</span></div>
        </div>`;
    })
    .join("");
}

function renderEvents() {
  const el = document.getElementById("events-list");
  const events = data.regional_events || [];
  if (!events.length) {
    el.innerHTML = `<p class="events-empty">${escapeHtml(t("events_none"))}</p>`;
    return;
  }
  el.innerHTML = events
    .map((e) => {
      const link = e.url
        ? `<a href="${escapeHtml(e.url)}" target="_blank" rel="noopener">${escapeHtml(t("event_report"))} ↗</a>`
        : "";
      return `
        <article class="event-card alert-${escapeHtml(e.alert)}">
          <div class="event-head">
            <span class="event-type">${escapeHtml(t("event_" + e.type))}</span>
            <span class="alert-pill ${escapeHtml(e.alert)}">${escapeHtml(t("alert_label", { level: t("alert_" + e.alert) }))}</span>
          </div>
          <h4>${escapeHtml(e.name || "")}</h4>
          ${e.severity_text ? `<p>${escapeHtml(e.severity_text)}</p>` : ""}
          <p>${escapeHtml(t("km_to_coast", { km: num(e.km_to_bd_coast) }))}${e.affects_bd ? ` · <strong>${escapeHtml(t("affects_bd"))}</strong>` : ""}</p>
          ${link}
        </article>`;
    })
    .join("");
}

function renderForecast() {
  const table = document.getElementById("forecast-table");
  const divisions = data.divisions || [];
  if (!divisions.length) {
    table.innerHTML = "";
    return;
  }
  const days = divisions[0].days;
  const head = `<thead><tr><th scope="col">${escapeHtml(t("forecast_col_division"))}</th>${days
    .map(
      (d, i) =>
        `<th scope="col" class="${i === 0 ? "today" : ""}">${escapeHtml(i === 0 ? t("fc_day_today") : weekdayShort(d.date))}<small>${escapeHtml(dayMonth(d.date))}</small></th>`
    )
    .join("")}</tr></thead>`;

  const body = divisions
    .map((division) => {
      const cells = division.days
        .map((d) => {
          const level = Math.max(0, ...Object.values(d.risk));
          const flags = RISK_KINDS.filter((k) => d.risk[k] > 0);
          const label = t("forecast_cell_title", {
            division: divisionName(division),
            day: weekdayLong(d.date),
            rain: num(d.rain_mm, 1),
            tmax: num(d.tmax_c, 0),
            gust: num(d.gust_kmh),
          }) + (flags.length ? ". " + flags.map((k) => `${t("risk_" + k)}: ${t("level_" + d.risk[k])}${d.agree && d.models > 1 ? ` (${t("agree_label", { n: num(d.agree[k]), total: num(d.models) })})` : ""}`).join(", ") : "");
          return `<td><div class="fc-cell lv${level}" title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}" role="img">
              <span class="fc-rain">${num(d.rain_mm, d.rain_mm >= 10 ? 0 : 1)}<small>${escapeHtml(t("rain_unit"))}</small></span>
              <span class="fc-temp">${num(d.tmax_c, 0)}°</span>
              <span class="fc-icons">${flags.map((k) => icon(k)).join("")}</span>
            </div></td>`;
        })
        .join("");
      return `<tr><th scope="row">${escapeHtml(divisionName(division))}</th>${cells}</tr>`;
    })
    .join("");
  table.innerHTML = head + `<tbody>${body}</tbody>`;

  document.getElementById("forecast-legend").innerHTML =
    `<span class="legend-item"><span class="swatch"></span>${escapeHtml(t("level_0"))}</span>` +
    `<span class="legend-item"><span class="swatch lv1"></span>${escapeHtml(t("level_1"))}</span>` +
    `<span class="legend-item"><span class="swatch lv2"></span>${escapeHtml(t("level_2"))}</span>` +
    RISK_KINDS.map((k) => `<span class="legend-item">${icon(k)}${escapeHtml(t("risk_" + k))}</span>`).join("");
}

function sparkline(river) {
  const w = 200, h = 64, pad = 6;
  const values = river.series.map((p) => p.value);
  const extents = river.series.flatMap((p) => [p.value, p.low, p.high]).filter((v) => v != null);
  const min = Math.min(...extents), max = Math.max(...extents);
  const span = max - min || 1;
  const x = (i) => pad + (i / (values.length - 1)) * (w - pad * 2);
  const y = (v) => (max === min ? h / 2 : h - pad - ((v - min) / span) * (h - pad * 2));
  const todayIndex = Math.max(0, river.series.findIndex((p) => p.date >= river.today));
  const pts = (from, to) => values.slice(from, to + 1).map((v, i) => `${x(from + i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const banded = river.series.map((p, i) => ({ ...p, i })).filter((p) => p.low != null && p.high != null);
  const band = banded.length > 1
    ? `<polygon class="band" points="${banded.map((p) => `${x(p.i).toFixed(1)},${y(p.high).toFixed(1)}`).join(" ")} ${banded.slice().reverse().map((p) => `${x(p.i).toFixed(1)},${y(p.low).toFixed(1)}`).join(" ")}"/>`
    : "";
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
      ${band}
      <line class="today-line" x1="${x(todayIndex)}" y1="2" x2="${x(todayIndex)}" y2="${h - 2}" stroke-width="1"/>
      <polyline class="line past" points="${pts(0, todayIndex)}" vector-effect="non-scaling-stroke"/>
      <polyline class="line future" points="${pts(todayIndex, values.length - 1)}" vector-effect="non-scaling-stroke"/>
      <circle class="dot" cx="${x(todayIndex)}" cy="${y(values[todayIndex])}" r="4"/>
    </svg>`;
}

function renderRivers() {
  const el = document.getElementById("rivers-list");
  el.innerHTML = (data.rivers || [])
    .map((r) => {
      const near = getLang() === "bn" ? r.near_bn : r.near_en;
      const aria = t("rivers_chart_aria", { name: riverName(r), now: num(r.now), peak: num(r.peak), trend: t("trend_" + r.trend) });
      const change = r.peak_change_pct > 0 ? `<small>${escapeHtml(t("rivers_change", { pct: num(r.peak_change_pct) }))}</small>` : "";
      const range = r.peak_low != null && r.peak_high != null ? `<small>${escapeHtml(t("rivers_range", { low: num(r.peak_low), high: num(r.peak_high) }))}</small>` : "";
      return `
        <article class="river-card" role="group" aria-label="${escapeHtml(aria)}">
          <div class="river-head">
            <div><h4>${escapeHtml(riverName(r))}</h4><small>${escapeHtml(near)}</small></div>
            <span class="trend-pill ${escapeHtml(r.trend)}">${escapeHtml(t("trend_" + r.trend))}</span>
          </div>
          ${sparkline(r)}
          <div class="river-nums">
            <div><span>${escapeHtml(t("rivers_now"))}</span><strong>${num(r.now)}</strong></div>
            <div><span>${escapeHtml(t("rivers_peak"))} · ${escapeHtml(dayMonth(r.peak_date))}</span><strong>${num(r.peak)}</strong>${range}${change}</div>
            <div><span>&nbsp;</span><small>${escapeHtml(t("cumec"))}</small></div>
          </div>
        </article>`;
    })
    .join("");
}

function renderQuakes() {
  const q = data.earthquakes;
  const table = document.getElementById("bd-quake-table");
  const more = document.getElementById("quakes-more");
  if (!q) {
    table.innerHTML = "";
    return;
  }
  document.getElementById("quakes-sub").textContent = t("quakes_sub", { mag: num(q.min_magnitude, 1), days: num(q.window_days) });
  const s = q.strongest_30d;
  document.getElementById("quake-stats").innerHTML = `
    <div><span>${escapeHtml(t("quakes_7d"))}</span><strong>${num(q.count_7d)}</strong></div>
    <div><span>${escapeHtml(t("quakes_30d", { days: num(q.window_days) }))}</span><strong>${num(q.count_30d)}</strong></div>
    ${s ? `<div><span>${escapeHtml(t("quakes_strongest"))}</span><strong>M ${num(s.mag, 1)}</strong></div>` : ""}`;

  if (!q.items.length) {
    table.innerHTML = `<tbody><tr><td>${escapeHtml(t("quakes_none"))}</td></tr></tbody>`;
    more.classList.add("hidden");
    return;
  }
  const shown = quakesExpanded ? q.items : q.items.slice(0, 10);
  table.innerHTML = `
    <thead><tr>
      <th>${escapeHtml(t("col_mag"))}</th><th>${escapeHtml(t("col_place"))}</th>
      <th class="num">${escapeHtml(t("col_dist"))}</th><th class="num">${escapeHtml(t("col_depth"))}</th>
      <th>${escapeHtml(t("col_time"))}</th></tr></thead>
    <tbody>${shown
      .map(
        (e) => `<tr>
          <td><span class="mag-badge" style="background:${magnitudeColor(e.mag)};color:${magnitudeTextColor(e.mag)}">${num(e.mag, 1)}</span></td>
          <td>${e.url ? `<a href="${escapeHtml(e.url)}" target="_blank" rel="noopener">${escapeHtml(e.place || "")}</a>` : escapeHtml(e.place || "")}</td>
          <td class="num">${num(e.km_from_dhaka)} ${escapeHtml(t("km"))}</td>
          <td class="num">${e.depth_km == null ? "—" : num(e.depth_km, 0) + " " + escapeHtml(t("km"))}</td>
          <td>${escapeHtml(dateTime(e.time))}</td></tr>`
      )
      .join("")}</tbody>`;
  more.classList.toggle("hidden", q.items.length <= 10);
  more.textContent = quakesExpanded ? t("show_less") : t("show_more");
}

function suggestedTab() {
  if ((data.regional_events || []).some((e) => e.type === "TC" && e.alert !== "Green")) return "cyclone";
  const top = (data.risk_summary || [])[0];
  const map = { rain: "flood", thunder: "lightning", heat: "heat", wind: "cyclone" };
  return (top && map[top.type]) || "cyclone";
}

function renderPrep() {
  if (!activeTab) activeTab = suggestedTab();
  const tabs = document.getElementById("prep-tabs");
  tabs.innerHTML = TAB_KINDS.map(
    (k) =>
      `<button type="button" role="tab" id="tab-${k}" class="chip ${k === activeTab ? "active" : ""}" aria-selected="${k === activeTab}" aria-controls="prep-body" tabindex="${k === activeTab ? 0 : -1}" data-tab="${k}">${escapeHtml(t("tab_" + k))}</button>`
  ).join("");
  const tips = t("tips_" + activeTab);
  const body = document.getElementById("prep-body");
  body.setAttribute("aria-labelledby", "tab-" + activeTab);
  body.innerHTML = `<ul>${(Array.isArray(tips) ? tips : []).map((tip) => `<li>${escapeHtml(tip)}</li>`).join("")}</ul>`;
}

function setupPrepEvents() {
  const tabs = document.getElementById("prep-tabs");
  tabs.addEventListener("click", (event) => {
    const button = event.target.closest("[data-tab]");
    if (!button) return;
    activeTab = button.dataset.tab;
    renderPrep();
    document.getElementById("tab-" + activeTab).focus();
  });
  tabs.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    const step = event.key === "ArrowRight" ? 1 : -1;
    const next = TAB_KINDS[(TAB_KINDS.indexOf(activeTab) + step + TAB_KINDS.length) % TAB_KINDS.length];
    activeTab = next;
    renderPrep();
    document.getElementById("tab-" + activeTab).focus();
  });
}

function renderAll() {
  if (!data) return;
  renderNotices();
  renderOutlook();
  renderEvents();
  renderMap(data);
  renderForecast();
  renderRivers();
  renderQuakes();
  renderPrep();
}

async function load() {
  try {
    const response = await fetch(`${DATA_URL}?t=${Math.floor(Date.now() / REFRESH_MS)}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    data = await response.json();
    renderAll();
  } catch (error) {
    console.error("Could not load Bangladesh data", error);
    if (!data) {
      document.getElementById("data-notice-text").textContent = t("load_error");
      document.getElementById("data-notice").classList.remove("hidden");
    }
  }
}

initTheme();
initLang();
setupPrepEvents();
onLangChange(renderAll);
onThemeChange((theme) => setMapTheme(theme));

document.getElementById("focus-bd").addEventListener("click", () => switchFocus(false));
document.getElementById("focus-all").addEventListener("click", () => switchFocus(true));
function switchFocus(all) {
  setFocus(all);
  document.getElementById("focus-bd").classList.toggle("active", !all);
  document.getElementById("focus-all").classList.toggle("active", all);
  document.getElementById("focus-bd").setAttribute("aria-pressed", String(!all));
  document.getElementById("focus-all").setAttribute("aria-pressed", String(all));
}

document.getElementById("quakes-more").addEventListener("click", () => {
  quakesExpanded = !quakesExpanded;
  renderQuakes();
});

window.addEventListener("load", invalidateMap);
load();
setInterval(load, REFRESH_MS);
