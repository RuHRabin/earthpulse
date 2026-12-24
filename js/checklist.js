// checklist.js -- the go-bag checklist. Ticks are kept in this browser only.
import { num, t } from "./i18n.js";

const STORAGE_KEY = "earthpulse-checklist";
const ITEMS = ["water", "food", "light", "radio", "first_aid", "medicine", "documents", "power", "cash", "whistle", "clothes", "hygiene"];

let packed = null;

export function renderChecklist() {
  const list = document.getElementById("checklist-items");
  if (!packed) {
    packed = load();
    list.addEventListener("change", (event) => {
      if (event.target.checked) packed.add(event.target.value);
      else packed.delete(event.target.value);
      save();
      renderProgress();
    });
    document.getElementById("checklist-reset").addEventListener("click", () => {
      packed.clear();
      save();
      renderChecklist();
    });
  }

  list.innerHTML = ITEMS.map(
    (item) =>
      `<li><label><input type="checkbox" value="${item}"${packed.has(item) ? " checked" : ""} /><span>${t(`bag_${item}`)}</span></label></li>`
  ).join("");
  renderProgress();
}

function renderProgress() {
  document.getElementById("checklist-progress").textContent = t(
    packed.size === ITEMS.length ? "checklist_done" : "checklist_progress",
    { n: num(packed.size), total: num(ITEMS.length) }
  );
  document.getElementById("checklist-reset").disabled = packed.size === 0;
}

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return new Set(ITEMS.filter((item) => saved.includes(item)));
  } catch (e) {
    return new Set();
  }
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...packed]));
  } catch (e) {}
}
