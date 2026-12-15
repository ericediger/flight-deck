// Run with node --test dev/speech.test.mjs. No network or API keys needed.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

// The extension initializes its settings and buttons when the script loads.
const panel = {
  chrome: { storage: { local: { get: async defaults => defaults } } },
  document: {
    getElementById: () => ({ addEventListener() {}, classList: { remove() {} } }),
    querySelectorAll: () => [],
  },
};
runInNewContext(readFileSync(new URL("../sidepanel.js", import.meta.url), "utf8"), panel);
const format = panel.formatCreatorSpeech;

test("fares and both ends of price ranges", () => {
  assert.equal(format("$1,245"), "one thousand two hundred forty-five dollars");
  assert.equal(format("$450–$520"), "four hundred fifty to five hundred twenty dollars");
  assert.equal(format("$900-$1,000"), "nine hundred to one thousand dollars");
  assert.equal(format("$99-125"), "ninety-nine to one hundred twenty-five dollars");
  assert.equal(format("USD 1.01 and $0.50"), "one dollar and one cent and fifty cents");
  assert.equal(format("$375 – 2 stops"), "three hundred seventy-five dollars – two stops");
});

test("departure times and elapsed time", () => {
  assert.equal(format("8:05 AM–1:00 pm"), "eight oh five A.M. to one P.M.");
  assert.equal(format("17:05"), "five oh five P.M.");
  assert.equal(format("2h 45m"), "two hours and forty-five minutes");
  assert.equal(format("1h01m"), "one hour and one minute");
  assert.equal(format("1h 0m"), "one hour");
  assert.equal(format("45-minute layover"), "forty-five-minute layover");
});

test("flight numbers are spoken in groups, with leading zeros preserved", () => {
  assert.equal(format("DL 1402"), "Delta fourteen oh two");
  assert.equal(format("UA355"), "United three fifty-five");
  assert.equal(format("AA 007"), "American zero zero seven");
  assert.equal(format("Flight #1200"), "Flight twelve hundred");
});

test("dates, aircraft and unrelated text are left alone", () => {
  for (const text of ["Flight 8/05", "Delta 2026-12-31", "Boeing 737-800", "A320", "When are you returning?"]) {
    assert.equal(format(text), text);
  }
});
