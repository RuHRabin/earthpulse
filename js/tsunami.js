// tsunami.js -- the latest messages from the two US Tsunami Warning Centers.
// The pipeline picks one message per centre and earthquake, at its most serious
// level; see fetch_tsunami_messages() in scripts/fetch_earthquake_data.py.
import { fixed, t } from "./i18n.js";
import { escapeHtml, hoursSince, magnitudeColor, magnitudeText, magnitudeTextColor, safeUrl, timeAgo } from "./utils.js";
import { focusQuake } from "./map.js";

// The centres update a message in force about once an hour, so one that has
// been silent much longer than that has lapsed.
const IN_FORCE_HOURS = 6;
const SERIOUS = ["warning", "threat", "advisory", "watch"];

let messages = [];
let listenerAttached = false;

export function renderTsunami(data) {
  const list = document.getElementById("tsunami-list");
  if (!listenerAttached) {
    listenerAttached = true;
    list.addEventListener("click", (event) => {
      const button = event.target.closest("[data-tsunami-id]");
      const message = button && messages.find((m) => m.id === button.dataset.tsunamiId);
      // Without the id and url, which the popup would take for a USGS event's.
      if (message) focusQuake({ ...message, id: null, url: null });
    });
  }

  messages = data.tsunami?.messages || [];
  const unavailable = data.tsunami?.unavailable || ["ntwc", "ptwc"];
  const rows = messages.map(row);
  // Never say "no messages" when a centre couldn't be read.
  unavailable.forEach((centre) =>
    rows.push(`<li class="empty-state">${t("tsunami_unavailable", { centre: t(`tsunami_centre_${centre}`) })}</li>`)
  );
  list.innerHTML = rows.join("") || `<li class="empty-state">${t("tsunami_none")}</li>`;
}

// The most recent message that still calls for action, for the banner.
export function tsunamiInForce(data) {
  return (data.tsunami?.messages || []).find(
    (m) => SERIOUS.includes(m.level) && hoursSince(m.issued) < IN_FORCE_HOURS
  );
}

function row(message) {
  const place = message.place || t("unknown_location");
  const url = safeUrl(message.url);
  const pin =
    message.lat != null && message.lon != null
      ? `<button type="button" class="icon-button" data-tsunami-id="${escapeHtml(message.id)}" aria-label="${escapeHtml(t("show_on_map_for", { place }))}" title="${t("show_on_map")}"><i class="ic ic-pin" style="--s:15px" aria-hidden="true"></i></button>`
      : "";
  const link = url
    ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener" aria-label="${escapeHtml(t("tsunami_bulletin_for", { place }))}" title="${t("tsunami_bulletin")}"><i class="ic ic-external" style="--s:15px" aria-hidden="true"></i></a>`
    : "";
  return `
    <li class="hazard-row tsunami-row">
      <span class="mag-badge" aria-label="${magnitudeText(message.mag)}" style="background:${magnitudeColor(message.mag)};color:${magnitudeTextColor(message.mag)}">${fixed(message.mag)}</span>
      <div class="hazard-body">
        <strong>${escapeHtml(place)}</strong>
        <span class="hazard-level tsunami-${escapeHtml(message.level)}">${t(`tsunami_${message.level}`)}</span>
        ${message.headline ? `<p lang="en">${escapeHtml(message.headline)}</p>` : ""}
        <p class="hazard-meta">${t("tsunami_issued", { when: timeAgo(message.issued), centre: t(`tsunami_centre_${message.centre}`) })}</p>
      </div>
      <div class="table-link-cell">${pin}${link}</div>
    </li>`;
}
