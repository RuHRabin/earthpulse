// i18n.js -- the dashboard's languages.
//
// To add one: copy js/lang/en.js to js/lang/<code>.js, translate the values
// (never the keys or the {placeholders}), and add a line to LANGUAGES below.
// `node --test scripts/test_frontend.mjs` tells you if anything is missing.
//
// The English text is also in index.html, so the page is complete for search
// engines and before this module runs. Elements carry the key of their text:
//   data-i18n="key"                    plain text
//   data-i18n-html="key"               text with links or <strong> in it
//   data-i18n-attr="title:key;alt:key" attributes
//   data-i18n-digits                   only the digits are localised
import en from "./lang/en.js";

// English has no locale of its own on purpose: dates and numbers then follow
// the visitor's browser settings. A language file is only downloaded, and its
// web font only requested, when someone uses it.
export const LANGUAGES = {
  en: { name: "English" },
  bn: {
    name: "বাংলা",
    locale: "bn-BD",
    load: () => import("./lang/bn.js"),
    font: "https://fonts.googleapis.com/css2?family=Noto+Sans+Bengali:wght@400;500;600&display=swap",
  },
  es: { name: "Español", locale: "es-419", load: () => import("./lang/es.js") },
  id: { name: "Indonesia", locale: "id-ID", load: () => import("./lang/id.js") },
};

const STORAGE_KEY = "earthpulse-lang"; // shared with the Bangladesh page
const listeners = [];
let lang = "en";
let strings = en;
let requested = "en";

export function getLang() {
  return lang;
}

export function locale() {
  return LANGUAGES[lang].locale;
}

export function onLangChange(callback) {
  listeners.push(callback);
}

// Look up a string and fill in its {placeholders}. Values are inserted as they
// are, so escape anything from a data feed before it goes into innerHTML.
export function t(key, vars = {}) {
  const text = strings[key] ?? en[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (match, name) => vars[name] ?? match);
}

// Same, but picks the plural form for `count`: key_one, key_other, and any
// other category the language needs (key_few, key_many, ...).
export function tn(key, count, vars = {}) {
  const form = `${key}_${new Intl.PluralRules(lang).select(count)}`;
  return t(form in strings ? form : `${key}_other`, { n: num(count), ...vars });
}

export function num(value) {
  return value == null ? "\u2014" : value.toLocaleString(locale());
}

// A number with a fixed number of decimals, e.g. a magnitude.
export function fixed(value, digits = 1) {
  if (value == null) return "?";
  if (!locale()) return value.toFixed(digits);
  return value.toLocaleString(locale(), {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    useGrouping: false,
  });
}

// "3-4" or "12/24" with this language's digits.
export function localDigits(text) {
  return locale() ? text.replace(/\d/g, (d) => Number(d).toLocaleString(locale())) : text;
}

function applyStatic() {
  document.documentElement.lang = lang;
  document.title = t("page_title");
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  document.querySelectorAll("[data-i18n-html]").forEach((el) => {
    el.innerHTML = t(el.dataset.i18nHtml);
  });
  document.querySelectorAll("[data-i18n-attr]").forEach((el) => {
    el.dataset.i18nAttr.split(";").forEach((pair) => {
      const [attr, key] = pair.split(":");
      el.setAttribute(attr, t(key));
    });
  });
  document.querySelectorAll("[data-i18n-digits]").forEach((el) => {
    el.dataset.i18nDigits ||= el.textContent;
    el.textContent = localDigits(el.dataset.i18nDigits);
  });
}

function loadFont(url) {
  if (!url || document.querySelector(`link[href="${url}"]`)) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = url;
  document.head.appendChild(link);
}

async function setLang(next) {
  requested = next;
  let loaded = en;
  if (LANGUAGES[next].load) {
    try {
      loaded = (await LANGUAGES[next].load()).default;
    } catch (error) {
      console.error(`EarthPulse: failed to load language "${next}"`, error);
      if (requested === next) requested = lang;
      return;
    }
  }
  if (requested !== next) return; // another language was picked while loading
  lang = next;
  strings = loaded;
  loadFont(LANGUAGES[next].font);
  applyStatic();
  listeners.forEach((callback) => callback(lang));
}

// ?lang= in the address wins, then an earlier choice, then the browser's own
// language, then English.
function preferredLang() {
  let saved = null;
  try {
    saved = localStorage.getItem(STORAGE_KEY);
  } catch (e) {}
  const fromBrowser = (navigator.languages || []).map((tag) => tag.toLowerCase().split("-")[0]);
  const candidates = [new URLSearchParams(window.location.search).get("lang"), saved, ...fromBrowser];
  return candidates.find((code) => Object.hasOwn(LANGUAGES, code ?? "")) || "en";
}

// Resolves once the page is in the right language.
export async function initLang() {
  const select = document.getElementById("lang-select");
  Object.entries(LANGUAGES).forEach(([code, { name }]) => {
    const option = new Option(name, code);
    option.lang = code;
    select.add(option);
  });

  const first = preferredLang();
  if (first !== "en") await setLang(first);
  select.value = lang;

  select.addEventListener("change", async () => {
    await setLang(select.value);
    select.value = requested; // back to the old one if the file didn't load
    if (lang !== requested) return;
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch (e) {}
    // An old ?lang= would override this choice on the next visit.
    const url = new URL(window.location.href);
    if (url.searchParams.has("lang")) {
      url.searchParams.set("lang", lang);
      window.history.replaceState(null, "", url);
    }
  });
}
