import assert from "node:assert/strict";
import test from "node:test";
import { monthOf, yearStats } from "../lib/stats";

test("months come from ISO dates or capitalised names, never other years or verbs", () => {
  assert.equal(monthOf("2026-11-03 09:30 · Scheduled: Devcon", 2026), 10);
  assert.equal(monthOf("2025-11-03 · Scheduled: Old", 2026), undefined);
  assert.equal(monthOf("February 2 — reserved Fridays", 2026), 1);
  assert.equal(monthOf("Sep 12: late handoff", 2026), 8);
  assert.equal(monthOf("I may write more", 2026), undefined);
  assert.equal(monthOf("Month: May | Event: Release", 2026), 4);
});

test("stats count records per month, ties, gaps and sources", () => {
  const stats = yearStats(
    [
      { source: "Google Calendar · 2026-01-05", text: "2026-01-05 · Train" },
      {
        source: "Google Calendar · 2026-04-02",
        text: "2026-04-02 · Fellowship",
      },
      { source: "Notes · line 1", text: "April 9 — wrote" },
      { source: "work.csv · record 1", text: "Month: Jan | Event: Kickoff" },
      { source: "Notes · line 2", text: "Undated thought" },
      { source: "Correction", text: "Correction: it was a beta" },
    ],
    2026,
  );
  assert.deepEqual(stats.busiest, [0, 3]);
  assert.equal(stats.busiestCount, 2);
  assert.equal(stats.documented, 2);
  assert.equal(stats.undated, 2);
  assert.equal(stats.longestGap, 2);
  assert.deepEqual(Object.fromEntries(stats.sources), {
    Calendar: 2,
    Notes: 2,
    Files: 1,
    Corrections: 1,
  });
});

test("a shared deck stores only what the chosen buttons show", async () => {
  const { buildDeck, isEmptyChoice } = await import("../lib/deck");
  const source = {
    year: 2026,
    title: "Builder year",
    total: 5,
    months: [2, 0, 0, 3, 0, 0, 0, 0, 0, 0, 0, 0],
    highlights: [
      {
        label: "Hackathons",
        title: "Three programs",
        detail: "Planned across the year.",
      },
      {
        label: "Travel",
        title: "Mumbai trip",
        detail: "Scheduled in November.",
      },
    ],
    actions: [
      { heading: "Ship one project", body: "Carry one idea to submission." },
    ],
  };
  const deck = buildDeck(source, {
    numbers: false,
    busiest: true,
    plan: false,
    highlights: [1, 1, 7],
  });
  assert.equal(deck.numbers, null);
  assert.deepEqual(deck.busiest, source.months);
  assert.deepEqual(deck.cards, [source.highlights[1]]);
  assert.deepEqual(deck.plan, []);
  assert.equal(
    isEmptyChoice({
      numbers: false,
      busiest: false,
      plan: false,
      highlights: [],
    }),
    true,
  );
});
