import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";
import { labels } from "../lib/analyze.mjs";
import { languages } from "../public/i18n.mjs";
import english from "../public/locales/en.mjs";

const supported = "as bn brx doi en gu hi kn kok ks mai ml mni mr ne or pa sa sat sd ta te ur".split(" ");
const catalogues = new URL("../public/locales/", import.meta.url);
const placeholders = text => [...text.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort();

test("every supported language has a complete catalogue and preserves the English placeholders", async () => {
  assert.deepEqual(Object.keys(languages).sort(), supported);
  const files = (await readdir(catalogues)).filter(name => name.endsWith(".mjs")).sort();
  assert.deepEqual(files, supported.map(code => code + ".mjs"));
  const keys = Object.keys(english).sort();
  for (const code of supported) {
    const { default: messages } = await import(new URL(code + ".mjs", catalogues));
    assert.deepEqual(Object.keys(messages).sort(), keys, code);
    for (const key of keys) {
      assert.equal(typeof messages[key], "string", `${code}:${key}`);
      assert.ok(messages[key].trim(), `${code}:${key} is empty`);
      assert.deepEqual(placeholders(messages[key]), placeholders(english[key]), `${code}:${key}`);
    }
  }
});

test("Kashmiri, Sindhi, and Urdu use right-to-left metadata", () => {
  const rightToLeft = new Set(["ks", "sd", "ur"]);
  for (const [code, [, tag, direction = "ltr"]] of Object.entries(languages)) {
    assert.equal(direction, rightToLeft.has(code) ? "rtl" : "ltr", code);
    if (rightToLeft.has(code)) assert.equal(new Intl.Locale(tag).maximize().script, "Arab", code);
  }
});

test("the HTML, app, analyzer labels, and analyzer notices use catalogued keys", async () => {
  const [html, app, analyzer] = await Promise.all([
    "../public/index.html", "../public/app.mjs", "../lib/analyze.mjs",
  ].map(path => readFile(new URL(path, import.meta.url), "utf8")));
  const noticeExpressions = [...analyzer.matchAll(/\bnotices\.(?:push|unshift)\(\[([^,\n]+),/g)];
  const keys = new Set([
    ...Object.keys(labels),
    ...[...html.matchAll(/\bdata-t="(\w+)"/g)].map(match => match[1]),
    ...[...app.matchAll(/\b(?:t|message|new DeskError)\("(\w+)"/g)].map(match => match[1]),
    ...noticeExpressions.flatMap(([, expression]) => [...expression.matchAll(/"(\w+)"/g)].map(match => match[1])),
  ]);
  for (const key of keys) assert.ok(Object.hasOwn(english, key), `Missing locale key: ${key}`);
});
