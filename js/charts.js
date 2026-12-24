// charts.js -- magnitude distribution and 7-day trend. Chart.js is loaded
// globally via a <script> tag in index.html (see index.html for why).
import { locale, localDigits, num, t, tn } from "./i18n.js";
import { magnitudeLegend, magnitudeText } from "./utils.js";
import { cssVar } from "./theme.js";

let magnitudeChart = null;
let trendChart = null;
let historyChart = null;
let historyRows = [];
let historyRange = 90;

// Chart.js draws to <canvas>, which can't read CSS variables itself -- so
// pull the live theme colors in whenever options are built or the theme flips.
function gridColor() {
  return cssVar("--hairline") || "#2b3340";
}
function textColor() {
  return cssVar("--ink-muted") || "#9ba5b4";
}
function signalColor() {
  return cssVar("--signal") || "#4fd8c4";
}

export function refreshChartTheme() {
  [magnitudeChart, trendChart, historyChart].forEach((chart) => {
    if (!chart) return;
    Object.values(chart.options.scales).forEach((scale) => {
      if (scale.grid && scale.grid.display !== false) scale.grid.color = gridColor();
      if (scale.ticks) scale.ticks.color = textColor();
    });
    chart.options.plugins.legend.labels.color = textColor();
    chart.update("none");
  });
  if (trendChart) {
    const line = trendChart.data.datasets[0];
    line.borderColor = signalColor();
    line.backgroundColor = hexToRgba(signalColor(), 0.12);
    trendChart.update("none");
  }
  if (historyChart) {
    const bars = historyChart.data.datasets[0];
    bars.backgroundColor = hexToRgba(signalColor(), 0.55);
    historyChart.update("none");
  }
}

function hexToRgba(hex, alpha) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

export function renderCharts(data) {
  renderMagnitudeChart(data.magnitude_distribution_week || {});
  renderTrendChart(data.daily_trend_7d || []);
}

function renderMagnitudeChart(distribution) {
  const bands = magnitudeLegend();
  const labels = bands.map((b) => t("mag", { mag: localDigits(b.label) }));
  const values = bands.map((b) => distribution[b.label] || 0);
  const colors = bands.map((b) => b.color);

  const config = {
    type: "bar",
    data: {
      labels,
      datasets: [{ label: t("chart_count"), data: values, backgroundColor: colors, borderRadius: 3 }],
    },
    options: baseOptions({ legend: false }),
  };

  if (magnitudeChart) {
    magnitudeChart.data = config.data;
    magnitudeChart.options.locale = locale();
    magnitudeChart.update();
  } else {
    magnitudeChart = new Chart(document.getElementById("magnitude-chart"), config);
  }
}

function renderTrendChart(trend) {
  const config = {
    type: "line",
    data: {
      labels: trend.map((t) => formatShortDate(t.date)),
      datasets: [
        {
          label: t("chart_count"),
          data: trend.map((t) => t.count),
          borderColor: signalColor(),
          backgroundColor: hexToRgba(signalColor(), 0.12),
          tension: 0.25,
          fill: true,
          yAxisID: "y",
        },
        {
          label: t("chart_strongest"),
          data: trend.map((t) => t.max_magnitude),
          borderColor: "#d2603f",
          tension: 0.25,
          yAxisID: "y1",
          pointRadius: 3,
        },
      ],
    },
    options: baseOptions({ legend: true, dualAxis: true }),
  };

  if (trendChart) {
    trendChart.data = config.data;
    trendChart.options.locale = locale();
    trendChart.update();
  } else {
    trendChart = new Chart(document.getElementById("trend-chart"), config);
  }
}

function formatShortDate(dateStr) {
  return new Date(`${dateStr}T00:00:00Z`).toLocaleDateString(locale(), {
    month: "numeric",
    day: "numeric",
    timeZone: "UTC",
  });
}

function baseOptions({ legend = true, dualAxis = false } = {}) {
  const scales = {
    x: { grid: { color: gridColor() }, ticks: { color: textColor() } },
    y: {
      grid: { color: gridColor() },
      ticks: { color: textColor(), precision: 0 },
      beginAtZero: true,
    },
  };
  if (dualAxis) {
    scales.y1 = {
      position: "right",
      grid: { display: false },
      ticks: { color: textColor() },
      beginAtZero: true,
    };
  }
  return {
    locale: locale(),
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 400 },
    plugins: { legend: { display: legend, labels: { color: textColor(), boxWidth: 12 } } },
    scales,
  };
}

// ---------- Long-range history (data/history.csv) ----------
// One row per UTC day, appended by the data pipeline. Parsed here with a
// tiny CSV reader since the file only ever holds plain numbers and dates.
export function renderHistoryChart(csvText) {
  historyRows = parseHistoryCSV(csvText);
  attachHistoryControlsOnce();
  drawHistoryChart();
}

function parseHistoryCSV(text) {
  const [header, ...lines] = text.trim().split(/\r?\n/);
  const cols = header.split(",");
  const idx = (name) => cols.indexOf(name);
  return lines
    .map((line) => line.split(","))
    .filter((parts) => parts.length >= cols.length)
    .map((parts) => ({
      date: parts[idx("date")],
      count: Number(parts[idx("count")]),
      max: parts[idx("max_magnitude")] === "" ? null : Number(parts[idx("max_magnitude")]),
      avg: parts[idx("avg_magnitude")] === "" ? null : Number(parts[idx("avg_magnitude")]),
    }))
    .filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.date))
    .sort((a, b) => a.date.localeCompare(b.date));
}

let historyControlsAttached = false;
function attachHistoryControlsOnce() {
  if (historyControlsAttached) return;
  historyControlsAttached = true;
  document.querySelectorAll("[data-history-range]").forEach((button) => {
    button.addEventListener("click", () => {
      historyRange = parseInt(button.dataset.historyRange, 10) || 0;
      document.querySelectorAll("[data-history-range]").forEach((b) =>
        b.setAttribute("aria-pressed", String(b === button))
      );
      drawHistoryChart();
    });
  });
}

function drawHistoryChart() {
  const rows = historyRange ? historyRows.slice(-historyRange) : historyRows;
  const summary = document.getElementById("history-summary");
  if (summary) {
    if (rows.length) {
      const total = rows.reduce((sum, r) => sum + r.count, 0);
      const avg = total / rows.length;
      const peak = rows.reduce((a, b) => (b.count > a.count ? b : a));
      const strongest = rows.reduce((a, b) => ((b.max ?? 0) > (a.max ?? 0) ? b : a));
      summary.innerHTML =
        `<span>${tn("history_days", rows.length)}</span>` +
        `<span>${t("history_average", { n: num(Math.round(avg)) })}</span>` +
        `<span>${t("history_busiest", { date: formatLongDate(peak.date), n: num(peak.count) })}</span>` +
        (strongest.max != null ? `<span>${t("history_strongest", { mag: magnitudeText(strongest.max), date: formatLongDate(strongest.date) })}</span>` : "");
    } else {
      summary.textContent = t("history_empty");
    }
  }

  const data = {
    labels: rows.map((r) => formatShortDate(r.date)),
    datasets: [
      {
        type: "bar",
        label: t("chart_count_daily"),
        data: rows.map((r) => r.count),
        backgroundColor: hexToRgba(signalColor(), 0.55),
        borderRadius: 2,
        yAxisID: "y",
        order: 2,
      },
      {
        type: "line",
        label: t("chart_strongest_mag"),
        data: rows.map((r) => r.max),
        borderColor: "#d2603f",
        backgroundColor: "#d2603f",
        pointRadius: rows.length > 60 ? 0 : 2,
        borderWidth: 1.5,
        tension: 0.2,
        yAxisID: "y1",
        order: 1,
      },
    ],
  };

  if (historyChart) {
    historyChart.data = data;
    historyChart.options.locale = locale();
    historyChart.update();
    return;
  }
  const canvas = document.getElementById("history-chart");
  if (!canvas) return;
  const options = baseOptions({ legend: true, dualAxis: true });
  options.interaction = { mode: "index", intersect: false };
  options.scales.x.ticks.maxTicksLimit = 12;
  options.scales.x.ticks.autoSkip = true;
  historyChart = new Chart(canvas, { data, options });
}

function formatLongDate(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(locale(), {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}
