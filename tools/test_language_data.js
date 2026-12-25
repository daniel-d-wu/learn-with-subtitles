// deno run tools/test_language_data.js
import "../extension/core/heard.js";
import "../extension/core/language_data.js";
import "../extension/core/i18n.js";
import "../extension/core/levels.js";
import "../extension/core/my_level.js";
import assert from "node:assert/strict";

const { plan } = globalThis.LombLanguageData;
const records = {
  "x:de": {
    rec: "exposure",
    audio_lang: "de",
    content_id: "shared",
    track_lang: "ar",
    track_kind: "asr",
  },
  "x:ar": {
    rec: "exposure",
    audio_lang: "ar-EG",
    content_id: "shared",
    exp_id: "old",
  },
  "t:shared": { rec: "track", lang: "ar", kind: "asr", content_id: "shared" },
  "p:ar": { rec: "patterns", lang: "ar", hits: [] },
  "p:shared": { rec: "patterns", lang: "ar", hits: [] },
  "t:ar": {
    rec: "track",
    audio_lang: "ar",
    lang: "ar",
    content_id: "solo",
    kind: "asr",
  },
  "x:legacy": { rec: "exposure", content_id: "solo" },
  "s:ar:phrase": { rec: "saved", lang: "ar-SA", phrase: true },
  "s:de:word": { rec: "saved", lang: "de" },
  "l:ar": { rec: "lookup", audio_lang: "ar" },
  "l:old": { rec: "lookup", exp_id: "old" },
  "x:bn": { rec: "exposure", audio_lang: "bn" },
  "l:de": { rec: "lookup", audio_lang: "de" },
  "other": { lang: "ar" },
  settings: { nativeLang: "de", myLevel: { de: "3", es: "1" }, enabled: true },
  known: { "ar|test": {}, "de|test": {} },
  later: { "ar|example": {}, "bn|example": {} },
  reports: { a: { lang: "ar" }, b: { lang: "bn" } },
  suggestStats: {
    seen: { ar: {}, de: { haus: "1" } },
    answers: { ar: {}, es: {} },
  },
};
const original = structuredClone(records);
const p = plan(records, "ar");
assert.deepEqual(records, original);
assert.equal(p.views, 2);
assert.equal(p.saves, 1);
assert.deepEqual(p.remove.sort(), [
  "l:ar",
  "l:old",
  "p:ar",
  "s:ar:phrase",
  "t:ar",
  "x:ar",
  "x:legacy",
]);
assert.deepEqual(p.update, {
  known: { "de|test": {} },
  later: { "bn|example": {} },
  reports: { b: { lang: "bn" } },
  suggestStats: { seen: { de: { haus: "1" } }, answers: { es: {} } },
});
const rest = { ...records, ...p.update };
for (const k of p.remove) delete rest[k];
assert.deepEqual(plan(rest, "ar"), {
  remove: [],
  update: {},
  views: 0,
  saves: 0,
});
assert.deepEqual(plan(rest, "de").update.settings, {
  enabled: true,
  nativeLang: "de",
  myLevel: { es: "1" },
});
for (const invalid of [null, "", "*", "de-DE", "__proto__", "constructor"]) {
  assert.throws(() => plan(rest, invalid));
}
for (const lang of ["en", "de", "es"]) {
  LombI18n.setLang(lang);
  const options = LombMyLevel.optionsHtml("de", true);
  for (const n of LombMyLevel.LEVELS) {
    const label = LombI18n.t("freq." + n);
    assert.ok(
      options.includes(n + " · " + LombI18n.t("tier." + n) + " — " + label),
    );
    assert.ok(
      LombLevels.badge({ group: n + ".1", band: n, source: "rank" }, null, true)
        .includes(n + " · " + label),
    );
  }
}
console.log(
  "Language isolation, legacy data, shared tracks, invalid requests and all 15 level labels passed.",
);
