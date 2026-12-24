// notify.js -- optional browser notifications for strong new earthquakes and
// serious tsunami messages.
// There is no push server, so this only works while the page is open in a tab
// (a background tab is fine). The setting is kept in this browser only.
import { num, onLangChange, t } from "./i18n.js";
import { tsunamiInForce } from "./tsunami.js";
import { distanceKm, magnitudeText, timeAgo } from "./utils.js";

const STORAGE_KEY = "earthpulse-notify";
const MAX_AGE_MS = 6 * 60 * 60 * 1000; // never announce old news
const SAME_EVENT_MS = 2 * 60 * 1000;
const SAME_EVENT_KM = 150;

let latestQuakes = [];
let latestTsunami = null; // the message in force, if there is one
let enabled = false;
let seen = null; // quakes at or above the threshold we already know about
let seenTsunami = null; // the same for tsunami messages, as "id level"
let attached = false;

export function renderNotify(data) {
  latestQuakes = data.today_quakes || [];
  latestTsunami = tsunamiInForce(data) || null;
  attachOnce();
  if (enabled) checkForNew();
}

function attachOnce() {
  if (attached) return;
  attached = true;
  const button = document.getElementById("notify-toggle");
  const select = document.getElementById("notify-threshold");
  const tsunami = document.getElementById("notify-tsunami");

  if (!("Notification" in window)) {
    button.disabled = select.disabled = tsunami.disabled = true;
    setStatus(t("notify_unsupported"));
    onLangChange(() => setStatus(t("notify_unsupported")));
    return;
  }

  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch (e) {}
  if ([...select.options].some((o) => o.value === saved.threshold)) select.value = saved.threshold;
  tsunami.checked = saved.tsunami !== false;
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
      seen = seenTsunami = null;
      checkForNew();
    }
    save();
    showState();
  });

  tsunami.addEventListener("change", save);
  select.addEventListener("change", () => {
    seen = null; // a new threshold starts from what is already on the page
    if (enabled) checkForNew();
    save();
    showState();
  });
}

function checkForNew() {
  checkTsunami();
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

// A message that changes level (say, from watch to warning) is news again.
function checkTsunami() {
  const key = latestTsunami && `${latestTsunami.id} ${latestTsunami.level}`;
  if (seenTsunami === null) {
    seenTsunami = new Set([key]); // already on screen in the banner
    return;
  }
  if (!key || seenTsunami.has(key)) return;
  seenTsunami.add(key);
  if (!document.getElementById("notify-tsunami").checked) return;
  show(t("notify_tsunami_title", { level: t(`tsunami_${latestTsunami.level}`) }), {
    body: `${latestTsunami.place || t("unknown_location")}, ${timeAgo(latestTsunami.issued)}`,
    tag: key,
  });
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
  show(t("notify_note_title", { mag: magnitudeText(quake.mag) }), {
    body: `${quake.place || t("unknown_location")}, ${timeAgo(quake.time)}`,
    tag: quake.id,
  });
}

async function show(title, options) {
  options.icon = "assets/icons/app-192.png";
  // Chrome on Android only shows notifications that come from a service worker.
  const worker = await navigator.serviceWorker?.getRegistration().catch(() => null);
  try {
    if (worker?.active) {
      await worker.showNotification(title, options);
      return;
    }
    const note = new Notification(title, options);
    note.onclick = () => {
      window.focus();
      note.close();
    };
  } catch (e) {
    enabled = false;
    save();
    showState();
    setStatus(t("notify_failed"));
  }
}

function save() {
  const threshold = document.getElementById("notify-threshold").value;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ on: enabled, threshold, tsunami: document.getElementById("notify-tsunami").checked }));
  } catch (e) {}
}

function showState() {
  const threshold = document.getElementById("notify-threshold").value;
  const button = document.getElementById("notify-toggle");
  button.textContent = t(enabled ? "notify_off" : "notify_on");
  setStatus(
    enabled
      ? t("notify_status_on", { mag: t("mag_plus", { mag: num(Number(threshold)) }) })
      : t("notify_status_off")
  );
}

function setStatus(text) {
  document.getElementById("notify-status").textContent = text;
}
