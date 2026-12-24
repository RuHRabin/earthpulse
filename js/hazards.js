// hazards.js -- "Other natural hazards worldwide": cyclones, floods,
// volcanoes, wildfires and droughts from GDACS (the Global Disaster Alert and
// Coordination System). The list lives here; map.js draws the map layer.
import { num, t } from "./i18n.js";
import { escapeHtml, HAZARD_ICONS, hazardType, safeUrl, timeAgo } from "./utils.js";
import { focusHazard } from "./map.js";

const COLLAPSED_COUNT = 8;

let events = [];
let activeType = "";
let expanded = false;
let listenersAttached = false;

export function renderHazards(data) {
  const hazards = data.world_hazards;
  const list = document.getElementById("hazard-list");
  const filters = document.getElementById("hazard-types");
  attachListenersOnce();

  if (!hazards || hazards.unavailable) {
    events = [];
    filters.innerHTML = "";
    document.getElementById("hazard-more").classList.add("hidden");
    list.innerHTML = `<li class="empty-state">${t("hazards_unavailable")}</li>`;
    return;
  }

  events = hazards.events || [];
  if (activeType && !events.some((e) => e.type === activeType)) activeType = "";
  renderFilters();
  renderList();
}

function attachListenersOnce() {
  if (listenersAttached) return;
  listenersAttached = true;

  document.getElementById("hazard-types").addEventListener("click", (event) => {
    const pill = event.target.closest("[data-type]");
    if (!pill) return;
    const type = pill.dataset.type;
    activeType = activeType === type ? "" : type;
    expanded = false;
    renderFilters();
    renderList();
    // The pills were re-created, so put keyboard focus back where it was.
    document.querySelector(`#hazard-types [data-type="${type}"]`)?.focus();
  });

  document.getElementById("hazard-list").addEventListener("click", (event) => {
    const button = event.target.closest("[data-hazard-id]");
    const hazard = button && events.find((e) => e.id === button.dataset.hazardId);
    if (hazard) focusHazard(hazard);
  });

  document.getElementById("hazard-more").addEventListener("click", () => {
    expanded = !expanded;
    renderList();
  });
}

function renderFilters() {
  document.getElementById("hazard-types").innerHTML = Object.keys(HAZARD_ICONS)
    .map((type) => ({ type, info: hazardType(type), count: events.filter((e) => e.type === type).length }))
    .filter(({ count }) => count > 0)
    .map(
      ({ type, info, count }) =>
        `<button type="button" class="severity-pill" data-type="${type}" aria-pressed="${activeType === type}"><span aria-hidden="true">${info.icon}</span>${info.plural}: ${num(count)}</button>`
    )
    .join("");
}

function renderList() {
  const list = document.getElementById("hazard-list");
  const more = document.getElementById("hazard-more");
  const matching = events.filter((e) => !activeType || e.type === activeType);
  const shown = expanded ? matching : matching.slice(0, COLLAPSED_COUNT);

  more.classList.toggle("hidden", matching.length <= COLLAPSED_COUNT);
  more.textContent = expanded ? t("show_fewer") : t("show_all", { n: num(matching.length) });

  if (!matching.length) {
    list.innerHTML = `<li class="empty-state">${t("hazards_none")}</li>`;
    return;
  }

  list.innerHTML = shown
    .map((e) => {
      const info = hazardType(e.type);
      const title = e.name || (e.country ? t("hazard_in", { type: info.label, country: e.country }) : info.label);
      const url = safeUrl(e.url);
      const report = url
        ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener" aria-label="${escapeHtml(t("hazard_report_for", { title }))}" title="${t("hazard_report")}"><i class="ic ic-external" style="--s:15px" aria-hidden="true"></i></a>`
        : "";
      return `
        <li class="hazard-row">
          <span class="hazard-icon" role="img" aria-label="${info.label}">${info.icon}</span>
          <div class="hazard-body">
            <strong>${escapeHtml(title)}</strong>
            <span class="hazard-level hazard-${escapeHtml(e.alert.toLowerCase())}">${escapeHtml(t(`hazard_level_${e.alert.toLowerCase()}`))}</span>
            ${e.severity_text ? `<p>${escapeHtml(e.severity_text)}</p>` : ""}
            <p class="hazard-meta">${t("hazard_reported", { when: reportedAgo(e.to) })}</p>
          </div>
          <div class="table-link-cell">
            <button type="button" class="icon-button" data-hazard-id="${escapeHtml(e.id)}" aria-label="${escapeHtml(t("show_on_map_for", { place: title }))}" title="${t("show_on_map")}"><i class="ic ic-pin" style="--s:15px" aria-hidden="true"></i></button>${report}
          </div>
        </li>`;
    })
    .join("");
}

// GDACS times are UTC but carry no "Z", which browsers would read as local time.
function reportedAgo(gdacsTime) {
  return timeAgo(/Z|[+-]\d\d:\d\d$/.test(gdacsTime) ? gdacsTime : `${gdacsTime}Z`);
}
