// playback.js -- replays the past 24 hours on the map: press play (or drag the
// slider) and quakes appear in the order they happened. Only the controls live
// here; map.js decides which markers to draw for a given moment.
import { locale, onLangChange, t } from "./i18n.js";
import { getMapRange, onMapRangeChange, setPlaybackTime } from "./map.js";

const WINDOW_MS = 24 * 60 * 60 * 1000;
const STEP_MS = 10 * 60 * 1000; // each frame moves 10 minutes...
const FRAME_MS = 100; // ...so a full day takes about 15 seconds

let end = 0; // the moment the data was generated
let timer = null;
let attached = false;
let hasQuakes = false;

export function renderPlayback(data) {
  const generated = new Date(data.generated_at).getTime();
  const slider = document.getElementById("playback-slider");
  const button = document.getElementById("playback-toggle");
  hasQuakes = Number.isFinite(generated) && (data.today_quakes || []).length > 0;
  enableControls();
  if (!hasQuakes) return;

  if (!attached) {
    attached = true;
    slider.max = String(WINDOW_MS / STEP_MS);
    slider.value = slider.max;
    slider.addEventListener("input", () => {
      stop();
      update();
    });
    button.addEventListener("click", () => (timer ? stop() : play()));
    onMapRangeChange(() => {
      stop();
      slider.value = slider.max;
      update();
      enableControls();
    });
    onLangChange(() => {
      showButton();
      update();
    });
  }
  // Don't shift the clock under someone who is part-way through a replay.
  if (atLive() || !end) end = generated;
  update();
}

// Only the 24-hour view has every quake, so only that one can be replayed.
function enableControls() {
  const usable = hasQuakes && getMapRange() === 1;
  document.getElementById("playback-slider").disabled = !usable;
  document.getElementById("playback-toggle").disabled = !usable;
}

function atLive() {
  const slider = document.getElementById("playback-slider");
  return slider.value === slider.max;
}

function play() {
  const slider = document.getElementById("playback-slider");
  if (atLive()) slider.value = "0";
  update();
  timer = setInterval(() => {
    slider.value = String(Number(slider.value) + 1);
    if (atLive()) stop();
    update();
  }, FRAME_MS);
  showButton();
}

function stop() {
  clearInterval(timer);
  timer = null;
  showButton();
}

function showButton() {
  document.getElementById("playback-toggle").textContent = t(timer ? "playback_pause" : "playback_play");
}

function update() {
  const slider = document.getElementById("playback-slider");
  const time = end - (Number(slider.max) - Number(slider.value)) * STEP_MS;
  const label = atLive()
    ? t("playback_now")
    : new Date(time).toLocaleString(locale(), { weekday: "short", hour: "2-digit", minute: "2-digit" });
  document.getElementById("playback-time").textContent = label;
  slider.setAttribute("aria-valuetext", label);
  setPlaybackTime(atLive() ? null : time);
}
