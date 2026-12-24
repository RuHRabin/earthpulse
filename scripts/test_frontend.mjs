// Offline checks for the pages and their translations, with no packages to
// install: node --test scripts/test_frontend.mjs
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import en from "../js/lang/en.js";
import { magnitudeRatio } from "../js/compare.js";
import { LANGUAGES } from "../js/i18n.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const html = read("index.html");
const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: "\u00a0", minus: "\u2212", times: "\u00d7", ldquo: "\u201c", rdquo: "\u201d", ndash: "\u2013" };
const decode = (text) =>
  text
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(code))
    .replace(/&(\w+);/g, (match, name) => ENTITIES[name] ?? match);
const matches = (text, pattern) => [...text.matchAll(pattern)].map((m) => m[1] ?? m[0]).sort();
const base = (key) => key.replace(/_(zero|one|two|few|many|other)$/, "");
const isPlural = (key) => base(key) !== key && `${base(key)}_other` in en;

const others = Object.keys(LANGUAGES).filter((code) => code !== "en");
const dictionaries = Object.fromEntries(
  await Promise.all(others.map(async (code) => [code, (await import(`../js/lang/${code}.js`)).default]))
);

test("en.js says the same as index.html", () => {
  const texts = [...html.matchAll(/<(\w+)[^<>]*?\sdata-i18n(-html)?="(\w+)"[^<>]*>(.*?)<\/\1>/g)];
  assert.equal(texts.length, matches(html, /\sdata-i18n(?:-html)?="/g).length);
  for (const [, , isHtml, key, text] of texts) {
    assert.equal(decode(en[key] ?? `(missing: ${key})`), decode(text), key);
    if (!isHtml) assert.doesNotMatch(text, /</, `${key} has markup, so it needs data-i18n-html`);
  }
  for (const [tag, pairs] of html.matchAll(/<[^<>]*\sdata-i18n-attr="([^"]+)"[^<>]*>/g)) {
    for (const [attr, key] of pairs.split(";").map((pair) => pair.split(":"))) {
      assert.equal(decode(tag.match(new RegExp(`\\s${attr}="([^"]*)"`))[1]), en[key], key);
    }
  }
  assert.equal(decode(html.match(/<title>(.*?)<\/title>/)[1]), en.page_title);
});

test("every string used by the code exists", () => {
  for (const file of readdirSync(new URL("../js", import.meta.url)).filter((f) => f.endsWith(".js") && !f.startsWith("bd-"))) {
    const code = read(`js/${file}`);
    for (const key of matches(code, /\bt\("(\w+)"/g)) assert.ok(key in en, `${file}: ${key}`);
    for (const key of matches(code, /\btn\("(\w+)"/g)) assert.ok(`${key}_other` in en, `${file}: ${key}_other`);
  }
});

for (const code of others) {
  const strings = dictionaries[code];

  test(`${code}: nothing missing, nothing left over`, () => {
    const missing = Object.keys(en).filter((key) => !(key in strings) && !(isPlural(key) && `${base(key)}_other` in strings));
    const unknown = Object.keys(strings).filter((key) => !(key in en) && !isPlural(key));
    assert.deepEqual({ missing, unknown }, { missing: [], unknown: [] });
  });

  test(`${code}: placeholders, links and tags match the English`, () => {
    for (const [key, text] of Object.entries(strings)) {
      const source = en[key] ?? en[`${base(key)}_other`];
      if (!source) continue;
      for (const pattern of [/\{(\w+)\}/g, /href="([^"]*)"/g, /<\/?(\w+)/g]) {
        assert.deepEqual(matches(text, pattern), matches(source, pattern), key);
      }
      assert.doesNotMatch(text, /<script|\son\w+=|javascript:/i, key);
    }
  });
}

test("CDN files have an exact version and an SRI hash", () => {
  for (const page of ["index.html", "bangladesh.html"]) {
    const tags = matches(read(page), /<(?:script|link)[^<>]*(?:unpkg\.com|cdn\.jsdelivr\.net)[^<>]*>/g);
    assert.ok(tags.length >= 5, page);
    for (const tag of tags) {
      assert.match(tag, /@\d+\.\d+\.\d+\//, tag);
      assert.match(tag, /\sintegrity="sha384-[A-Za-z0-9+/]{64}"/, tag);
      assert.match(tag, /\scrossorigin="anonymous"/, tag);
    }
  }
});

test("one magnitude step is 10 times the waves and about 32 times the energy", () => {
  const { energy, waves } = magnitudeRatio(5, 6);
  assert.equal(waves, 10);
  assert.equal(Math.round(energy), 32);
});

test("every checklist item has a name, and every name an item", () => {
  const items = matches(read("js/checklist.js").match(/const ITEMS = \[(.*?)\]/)[1], /"(\w+)"/g);
  assert.deepEqual(items, Object.keys(en).filter((key) => key.startsWith("bag_")).map((key) => key.slice(4)).sort());
});

test("the app manifest is valid and its icons exist", () => {
  const manifest = JSON.parse(read("manifest.webmanifest"));
  for (const { src } of manifest.icons) assert.ok(existsSync(new URL(`../${src}`, import.meta.url)), src);
});
