import assert from "node:assert/strict";
import test from "node:test";
import {
  getJuzNumber,
  JUZ_STARTS,
  RECITERS,
  RUB_EL_HIZB_STARTS,
  SURA_METADATA,
  TRANSLATIONS,
} from "./data.js";

test("provides localized names for every reciter folder", () => {
  assert.equal(Object.keys(RECITERS).length, 26);
  for (const names of Object.values(RECITERS)) {
    assert.ok(names.ltr);
    assert.ok(names.rtl);
  }
});

test("provides complete locale and display metadata for translations", () => {
  const fooladvand = TRANSLATIONS.find(
    (translation) => translation.id === "fa.fooladvand",
  );
  assert.deepEqual(
    {
      name: fooladvand.name,
      languageCode: fooladvand.languageCode,
      languageName: fooladvand.languageName,
      direction: fooladvand.direction,
      noJustify: fooladvand.noJustify,
      popular: fooladvand.popular,
      hasAudio: fooladvand.hasAudio,
    },
    {
      name: "فولادوند",
      languageCode: "fa",
      languageName: "Persian",
      direction: "rtl",
      noJustify: false,
      popular: true,
      hasAudio: true,
    },
  );
  assert.ok(fooladvand.fontList.length > 0);
  assert.equal(
    TRANSLATIONS.find((translation) => translation.id === "ml.abdulhameed")
      .noJustify,
    true,
  );
  assert.ok(
    TRANSLATIONS.every(
      (translation) =>
        translation.languageName &&
        /^[a-z]{2,3}_[a-z0-9_]+$/.test(translation.tableName),
    ),
  );
});

test("preserves all Sura metadata and the canonical verse totals", () => {
  assert.equal(SURA_METADATA.length, 114);
  assert.equal(
    SURA_METADATA.reduce((total, sura) => total + sura.ayaCount, 0),
    6236,
  );
  assert.deepEqual(SURA_METADATA[0], {
    number: 1,
    startVerseIndex: 1,
    ayaCount: 7,
    revelationOrder: 5,
    rukuCount: 1,
    arabicName: "الفاتحة",
    name: "Al-Fatiha",
    meaning: "The Opening",
    revelationType: "Meccan",
  });
  assert.equal(SURA_METADATA[113].arabicName, "الناس");
});

test("has all thirty Juz starts and selects the Juz at boundary verses", () => {
  assert.equal(JUZ_STARTS.length, 30);
  assert.equal(getJuzNumber(2, 141), 1);
  assert.equal(getJuzNumber(2, 142), 2);
  assert.equal(getJuzNumber(78, 1), 30);
  assert.equal(getJuzNumber(114, 6), 30);
});

test("has all 240 quarter-Hezb starts and aligns every Juz to an odd Hezb", () => {
  assert.equal(RUB_EL_HIZB_STARTS.length, 240);
  assert.deepEqual(RUB_EL_HIZB_STARTS.slice(0, 5), [
    { sura: 1, aya: 1 },
    { sura: 2, aya: 26 },
    { sura: 2, aya: 44 },
    { sura: 2, aya: 60 },
    { sura: 2, aya: 75 },
  ]);
  assert.deepEqual(
    JUZ_STARTS,
    RUB_EL_HIZB_STARTS.filter((_, index) => index % 8 === 0),
  );
});
