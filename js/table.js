// table.js -- the significant earthquakes list (M4.5+, past 30 days),
// with client-side search, magnitude/country filters, sortable columns,
// CSV export, and filters mirrored into the URL so a view can be shared.
import { fixed, num, t } from "./i18n.js";
import {
  copyFromButton,
  downloadCSV,
  downloadFile,
  escapeHtml,
  formatDateTime,
  getUrlParam,
  magnitudeColor,
  magnitudeTextColor,
  pagerDescription,
  setUrlParams,
  timeAgo,
} from "./utils.js";
import { focusQuake } from "./map.js";

let allQuakes = [];
let visibleQuakes = [];
let listenersAttached = false;
let restoredFromUrl = false;
let sort = { key: "time", dir: "desc" };

const PAGE_SIZE = 20;
let shownCount = PAGE_SIZE;

const SORTERS = {
  mag: (q) => q.mag ?? -Infinity,
  place: (q) => (q.place || "").toLowerCase(),
  depth: (q) => q.depth_km ?? -Infinity,
  time: (q) => new Date(q.time).getTime() || 0,
};

export function renderTable(data) {
  allQuakes = data.significant_recent || [];
  attachListenersOnce();
  populateCountryFilter();
  restoreFromUrlOnce();
  applyFilters();
}

// Rebuild the country dropdown from the current data, keeping the visitor's
// selection across the 5-minute auto-refresh (if that country is still listed).
function populateCountryFilter() {
  const select = document.getElementById("country-filter");
  const previous = select.value || (!restoredFromUrl ? getUrlParam("country") || "" : "");
  const counts = new Map();
  allQuakes.forEach((q) => counts.set(q.country || "Unknown", (counts.get(q.country || "Unknown") || 0) + 1));
  const names = [...counts.keys()].sort((a, b) => a.localeCompare(b));
  select.innerHTML =
    `<option value="">${escapeHtml(t("all_countries"))}</option>` +
    names.map((n) => `<option value="${escapeHtml(n)}">${escapeHtml(n)} (${num(counts.get(n))})</option>`).join("");
  select.value = names.includes(previous) ? previous : "";
}

function restoreFromUrlOnce() {
  if (restoredFromUrl) return;
  restoredFromUrl = true;
  const q = getUrlParam("q");
  if (q) document.getElementById("quake-search").value = q;
  const minmag = getUrlParam("minmag");
  const magSelect = document.getElementById("magnitude-filter");
  if (minmag && [...magSelect.options].some((o) => o.value === minmag)) magSelect.value = minmag;
  const sortParam = getUrlParam("sort");
  if (sortParam) {
    const [key, dir] = sortParam.split("-");
    if (SORTERS[key] && (dir === "asc" || dir === "desc")) sort = { key, dir };
  }
}

// Used by the "Where it's shaking" panel: pick a country, jump to the table.
export function filterTableByCountry(country) {
  const select = document.getElementById("country-filter");
  const known = [...select.options].some((o) => o.value === country);
  // Countries with no M4.5+ quake in the past 30 days aren't in the table;
  // fall back to a location search so the click still does something useful.
  if (known) {
    select.value = country;
    document.getElementById("quake-search").value = "";
  } else {
    select.value = "";
    document.getElementById("quake-search").value = country;
  }
  shownCount = PAGE_SIZE;
  applyFilters();
  document.getElementById("quakes").scrollIntoView({ behavior: "smooth" });
}

function attachListenersOnce() {
  if (listenersAttached) return;
  document.getElementById("quake-search").addEventListener("input", applyFilters);
  document.getElementById("magnitude-filter").addEventListener("change", applyFilters);
  document.getElementById("country-filter").addEventListener("change", applyFilters);
  document.getElementById("clear-filters").addEventListener("click", clearFilters);
  document.getElementById("download-csv").addEventListener("click", exportCSV);
  document.getElementById("download-geojson").addEventListener("click", exportGeoJSON);
  document.getElementById("copy-link").addEventListener("click", copyLink);
  document.getElementById("show-more").addEventListener("click", () => {
    shownCount += PAGE_SIZE;
    renderRows(visibleQuakes);
  });

  document.querySelectorAll("th[data-sort] button").forEach((button) => {
    button.addEventListener("click", () => {
      const key = button.closest("th").dataset.sort;
      // Sensible first direction per column: biggest/newest first, A-Z for text.
      const firstDir = key === "place" ? "asc" : "desc";
      sort = sort.key === key ? { key, dir: sort.dir === "asc" ? "desc" : "asc" } : { key, dir: firstDir };
      shownCount = PAGE_SIZE;
      applyFilters();
    });
  });

  // One delegated listener for the per-row "show on map" buttons.
  document.getElementById("quake-table-body").addEventListener("click", (event) => {
    const button = event.target.closest("[data-map-id]");
    if (!button) return;
    const quake = allQuakes.find((q) => q.id === button.dataset.mapId);
    if (quake) focusQuake(quake);
  });

  listenersAttached = true;
}

function clearFilters() {
  document.getElementById("quake-search").value = "";
  document.getElementById("magnitude-filter").value = "0";
  document.getElementById("country-filter").value = "";
  shownCount = PAGE_SIZE;
  applyFilters();
  document.getElementById("quake-search").focus();
}

// Filter/sort changes start back at the first page; the 5-minute refresh
// (renderTable) keeps however many rows the visitor has already expanded.
function applyFilters(event) {
  if (event) shownCount = PAGE_SIZE;
  const rawSearch = document.getElementById("quake-search").value.trim();
  const search = rawSearch.toLowerCase();
  const minMagValue = document.getElementById("magnitude-filter").value || "0";
  const minMag = parseFloat(minMagValue);
  const country = document.getElementById("country-filter").value;

  const filtered = allQuakes.filter(
    (q) =>
      (q.place || "").toLowerCase().includes(search) &&
      (q.mag || 0) >= minMag &&
      (!country || (q.country || "Unknown") === country)
  );

  const getter = SORTERS[sort.key];
  const factor = sort.dir === "asc" ? 1 : -1;
  filtered.sort((a, b) => {
    const va = getter(a);
    const vb = getter(b);
    return va < vb ? -factor : va > vb ? factor : 0;
  });

  visibleQuakes = filtered;
  renderRows(filtered);
  updateSortHeaders();
  updateSummary(filtered.length, Boolean(search || minMag || country));

  const defaultSort = sort.key === "time" && sort.dir === "desc";
  setUrlParams({
    q: rawSearch,
    minmag: minMagValue,
    country,
    sort: defaultSort ? "" : `${sort.key}-${sort.dir}`,
  });
}

function updateSummary(count, filtered) {
  const summary = document.getElementById("table-summary");
  const total = allQuakes.length;
  summary.textContent = filtered
    ? t("table_matching", { n: num(count), total: num(total) })
    : t("table_total", { total: num(total) });
  document.getElementById("clear-filters").disabled = !filtered;
  document.getElementById("download-csv").disabled = count === 0;
  document.getElementById("download-geojson").disabled = count === 0;
}

function updateSortHeaders() {
  document.querySelectorAll("th[data-sort]").forEach((th) => {
    const active = th.dataset.sort === sort.key;
    th.setAttribute("aria-sort", active ? (sort.dir === "asc" ? "ascending" : "descending") : "none");
    const arrow = th.querySelector(".sort-arrow");
    if (arrow) arrow.textContent = active ? (sort.dir === "asc" ? "▲" : "▼") : "⇅";
  });
}

function renderRows(quakes) {
  const tbody = document.getElementById("quake-table-body");
  const more = document.getElementById("show-more");
  const remaining = quakes.length - shownCount;
  more.classList.toggle("hidden", remaining <= 0);
  more.textContent = t("table_more", { n: num(Math.min(PAGE_SIZE, remaining)), hidden: num(remaining) });

  if (!quakes.length) {
    // Distinguish "nothing has synced yet" from "your filters excluded
    // everything" -- these need different messages or the empty state reads
    // as a bug rather than an honest reflection of what's happened.
    const message = t(allQuakes.length === 0 ? "no_data_yet" : "table_no_match");
    tbody.innerHTML = `<tr><td colspan="5" class="empty-row">${message}</td></tr>`;
    return;
  }

  tbody.innerHTML = quakes
    .slice(0, shownCount)
    .map((quake) => {
      const place = quake.place || t("this_earthquake");
      const depthText = quake.depth_km != null ? t("km", { n: fixed(quake.depth_km) }) : "—";
      const detail = quake.url
        ? `<a href="${escapeHtml(quake.url)}" target="_blank" rel="noopener" aria-label="${escapeHtml(t("usgs_page_for", { place }))}" title="${t("usgs_page")}">${externalLinkIcon()}</a>`
        : "";
      const mapButton =
        quake.lat != null && quake.lon != null
          ? `<button type="button" class="icon-button" data-map-id="${escapeHtml(quake.id)}" aria-label="${escapeHtml(t("show_on_map_for", { place }))}" title="${t("show_on_map")}">${pinIcon()}</button>`
          : "";
      const tsunami = quake.tsunami
        ? ` <span class="tsunami-tag" title="${escapeHtml(t("tsunami_flag_title"))}">🌊 ${t("tsunami_flag")}</span>`
        : "";
      // Green is the normal case, so only the levels worth noticing get a tag.
      const pager = pagerDescription(quake.alert);
      const impact = pager && quake.alert !== "green"
        ? ` <span class="pager-tag pager-${quake.alert}" title="${escapeHtml(t("pager_title", { desc: pager }))}">${t("pager_tag", { level: t(`pager_${quake.alert}`) })}</span>`
        : "";
      return `
        <tr>
          <td><span class="mag-badge" style="background:${magnitudeColor(quake.mag)};color:${magnitudeTextColor(quake.mag)}">${fixed(quake.mag)}</span></td>
          <td>${escapeHtml(quake.place || t("unknown_location"))}${tsunami}${impact}</td>
          <td>${depthText}</td>
          <td><span title="${escapeHtml(new Date(quake.time).toString())}">${formatDateTime(quake.time)}</span><span class="time-ago">${timeAgo(quake.time)}</span></td>
          <td class="table-link-cell">${mapButton}${detail}</td>
        </tr>`;
    })
    .join("");
}

function exportCSV() {
  const stamp = new Date().toISOString().slice(0, 10);
  downloadCSV(`earthpulse-significant-quakes-${stamp}.csv`, [
    { label: "time_utc", value: (q) => q.time },
    { label: "magnitude", value: (q) => q.mag },
    { label: "place", value: (q) => q.place },
    { label: "country", value: (q) => q.country },
    { label: "latitude", value: (q) => q.lat },
    { label: "longitude", value: (q) => q.lon },
    { label: "depth_km", value: (q) => q.depth_km },
    { label: "tsunami_flag", value: (q) => (q.tsunami ? 1 : 0) },
    { label: "pager_alert", value: (q) => q.alert },
    { label: "usgs_url", value: (q) => q.url },
  ], visibleQuakes);
}

// GeoJSON opens directly in QGIS, geojson.io and most other mapping tools.
function exportGeoJSON() {
  const features = visibleQuakes
    .filter((q) => q.lat != null && q.lon != null)
    .map(({ id, lat, lon, ...properties }) => ({
      type: "Feature",
      id,
      geometry: { type: "Point", coordinates: [lon, lat] },
      properties,
    }));
  const stamp = new Date().toISOString().slice(0, 10);
  downloadFile(
    `earthpulse-significant-quakes-${stamp}.geojson`,
    "application/geo+json",
    JSON.stringify({ type: "FeatureCollection", features })
  );
}

function copyLink() {
  const url = `${window.location.origin}${window.location.pathname}${window.location.search}#quakes`;
  copyFromButton(document.getElementById("copy-link"), url, "copy_link");
}

function externalLinkIcon() {
  return `<i class="ic ic-external" style="--s:14px" aria-hidden="true"></i>`;
}

function pinIcon() {
  return `<i class="ic ic-pin" style="--s:14px" aria-hidden="true"></i>`;
}
