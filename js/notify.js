// notify.js -- optional browser notifications for strong new earthquakes.
// There is no push server, so this only works while the page is open in a tab
// (a background tab is fine). The setting is kept in this browser only.
import { localDigits, onLangChange, t } from "./i18n.js";
import { distanceKm, magnitudeText, timeAgo } from "./utils.js";

const STORAGE_KEY = "earthpulse-notify";
const MAX_AGE_MS = 6 * 60 * 60 * 1000; // never announce old news
const SAME_EVENT_MS = 2 * 60 * 1000;
const SAME_EVENT_KM = 150;

let latestQuakes = [];
let enabled = false;
let seen = null; // quakes at or above the threshold we already know about
let attached = false;

export function renderNotify(data) {
  latestQuakes = data.today_quakes || [];
  attachOnce();
  if (enabled) checkForNew();
}

function attachOnce() {
  if (attached) return;
  attached = true;
  const button = document.getElementById("notify-toggle");
  const select = document.getElementById("notify-threshold");

  if (!("Notification" in window)) {
    button.disabled = select.disabled = true;
    setStatus(t("notify_unsupported"));
    onLangChange(() => setStatus(t("notify_unsupported")));
    return;
  }

  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch (e) {}
  if ([...select.options].some((o) => o.value === saved.threshold)) select.value = saved.threshold;
  enabled = Boolean(saved.on) && Notification.permission === "granted";
  showState();
  onLangChange(showState);

  button.addEventListener("click", async () => {
    if (enabled) {
      enabled = false;
    } else {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setStatus(t("notify_blocked"));
        return;
      }
      enabled = true;
      seen = null;
      checkForNew();
    }
    save();
    showState();
  });

  select.addEventListener("change", () => {
    seen = null; // a new threshold starts from what is already on the page
    if (enabled) checkForNew();
    save();
    showState();
  });
}

function checkForNew() {
  const threshold = parseFloat(document.getElementById("notify-threshold").value);
  const strong = latestQuakes.filter((q) => q.mag >= threshold);
  if (seen === null) {
    seen = strong; // first look: these are already on screen, not news
    return;
  }
  const fresh = [];
  strong.forEach((q) => {
    if (seen.some((s) => isSameEvent(s, q))) return;
    seen.push(q);
    fresh.push(q);
  });
  fresh
    .filter((q) => Date.now() - new Date(q.time).getTime() < MAX_AGE_MS)
    .forEach(announce);
}

// USGS can swap an event's id when another network takes it over, so an id
// check alone would announce the same earthquake twice.
function isSameEvent(a, b) {
  if (a.id === b.id) return true;
  return (
    Math.abs(new Date(a.time) - new Date(b.time)) < SAME_EVENT_MS &&
    distanceKm(a.lat, a.lon, b.lat, b.lon) < SAME_EVENT_KM
  );
}

function announce(quake) {
  try {
    const note = new Notification(t("notify_note_title", { mag: magnitudeText(quake.mag) }), {
      body: `${quake.place || t("unknown_location")}, ${timeAgo(quake.time)}`,
      icon: "apple-touch-icon.png",
      tag: quake.id,
    });
    note.onclick = () => {
      window.focus();
      note.close();
    };
  } catch (e) {
    // Chrome on Android only allows notifications from a service worker.
    enabled = false;
    save();
    showState();
    setStatus(t("notify_failed"));
  }
}

function save() {
  const threshold = document.getElementById("notify-threshold").value;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ on: enabled, threshold }));
  } catch (e) {}
}

function showState() {
  const threshold = document.getElementById("notify-threshold").value;
  const button = document.getElementById("notify-toggle");
  button.textContent = t(enabled ? "notify_off" : "notify_on");
  setStatus(
    enabled
      ? t("notify_status_on", { mag: t("mag_plus", { mag: localDigits(threshold) }) })
      : t("notify_status_off")
  );
}

function setStatus(text) {
  document.getElementById("notify-status").textContent = text;
}
