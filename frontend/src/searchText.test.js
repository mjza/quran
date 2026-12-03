import assert from "node:assert/strict";
import test from "node:test";
import { findSearchTextMatches } from "./searchText.js";

test("matches Arabic query text across harakat and alif wasla", () => {
  const text = "وَٱللَّهُ";

  assert.deepEqual(findSearchTextMatches(text, "الله"), [
    { start: text.indexOf("ٱ"), end: text.length },
  ]);
});

test("returns every match while keeping source offsets", () => {
  const text = "اللَّهُ والله";

  assert.deepEqual(findSearchTextMatches(text, "الله"), [
    { start: 0, end: "اللَّهُ".length },
    { start: text.indexOf("والله") + 1, end: text.length },
  ]);
});
