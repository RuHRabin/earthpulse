// stats.js -- the instrument-readout strip at the top of the page, and the
// live-status pulse in the header.
import { fixed, num, t } from "./i18n.js";
import { escapeHtml, magnitudeText, timeAgo } from "./utils.js";

let liveIntervalId = null;

export function renderStats(data) {
  const grid = document.getElementById("stats-grid");
  const items = [
    { value: num(data.counts?.today), label: t("stat_today") },
    { value: num(data.counts?.week), label: t("stat_week") },
    {
      value: data.strongest_today ? magnitudeText(data.strongest_today.mag) : "\u2014",
      label: t("stat_strongest"),
      sub: data.strongest_today?.place,
    },
    {
      value: num(data.countries_week_total),
      label: escapeHtml(t("stat_countries")),
    },
    {
      value: data.avg_magnitude_today != null ? fixed(data.avg_magnitude_today, 2) : "\u2014",
      label: t("stat_average"),
    },
    {
      value: num(data.us_weather_alerts?.active_count),
      label: t("stat_alerts"),
    },
  ];

  grid.innerHTML = items
    .map(
      (item) => `
      <div class="stat">
        <span class="stat-value">${item.value}</span>
        <span class="stat-label">${item.label}</span>
        ${item.sub ? `<span class="stat-sub">${escapeHtml(item.sub)}</span>` : ""}
      </div>`
    )
    .join("");
}

export function updateLiveIndicator(data) {
  const text = document.getElementById("last-updated-text");
  const dot = document.getElementById("live-dot");
  const banner = document.getElementById("sync-banner");

  if (liveIntervalId) {
    clearInterval(liveIntervalId);
    liveIntervalId = null;
  }

  if (!data.generated_at) {
    banner.classList.remove("hidden");
    text.textContent = t("awaiting_sync");
    dot.classList.add("dot-pending");
    return;
  }

  banner.classList.add("hidden");
  dot.classList.remove("dot-pending");
  const generatedAt = data.generated_at;
  const refresh = () => {
    text.textContent = t("updated", { when: timeAgo(generatedAt) });
  };
  refresh();
  liveIntervalId = setInterval(refresh, 30000);
}
