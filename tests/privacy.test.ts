import assert from "node:assert/strict";
import test from "node:test";
import { privateIds, readEntries, uniqueEntries } from "../lib/records";
import { requestSchema, validateReflection } from "../lib/reflection";

const ics = [
  "BEGIN:VCALENDAR",
  "BEGIN:VEVENT",
  "DTSTART;TZID=Asia/Kolkata:20260105T062000",
  "SUMMARY:Train to Danapur\\, platform 2",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "DTSTART;VALUE=DATE:20261103",
  "SUMMARY:Devcon 8 India – a very long title that the export",
  "  folds onto a second line",
  "RRULE:FREQ=YEARLY",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "DTSTART:20251231T180000Z",
  "SUMMARY:Last year",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "DTSTART:20260601T090000Z",
  "SUMMARY:Cancelled meetup",
  "STATUS:CANCELLED",
  "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n");

test("calendar exports become dated entries for the chosen year", () => {
  assert.deepEqual(
    readEntries(ics, "work.ics", 2026).map((e) => e.text),
    [
      "2026-01-05 06:20 · Scheduled: Train to Danapur, platform 2",
      "2026-11-03 · Scheduled: Devcon 8 India – a very long title that the export folds onto a second line (repeats)",
    ],
  );
  assert.throws(
    () => readEntries("BEGIN:VCALENDAR\r\nEND:VCALENDAR", "empty.ics", 2026),
    /No events/,
  );
});

test("notes marked private: stay private, and a private duplicate wins", () => {
  const notes = readEntries(
    "Ran a 10K\nprivate: Therapy on Thursdays\nPRIVATE:   ",
  );
  assert.deepEqual(notes, [
    { source: "Notes · line 1", text: "Ran a 10K" },
    { source: "Notes · line 2", text: "Therapy on Thursdays", private: true },
  ]);
  const merged = uniqueEntries([
    { source: "a", text: "Ran a 10K" },
    { source: "b", text: "Ran a 10K", private: true },
  ]);
  assert.deepEqual(merged, [{ source: "a", text: "Ran a 10K", private: true }]);
  assert.deepEqual(privateIds([...notes, { source: "c", text: "x" }]), [2]);
});

test("highlights that cite or quote a private entry are removed before sharing", () => {
  const input = requestSchema.parse({
    year: 2026,
    task: "reflect",
    entries: [
      "Shipped the beta in May",
      "Weekly therapy sessions helped me through the move",
    ],
    private: [2],
  });
  const highlight = (label: string, detail: string, refs: number[]) => ({
    label,
    title: label,
    detail,
    refs,
  });
  const raw = JSON.stringify({
    title: "Year",
    sections: [{ heading: "Work", body: "A beta shipped.", refs: [1, 2] }],
    actions: [],
    highlights: [
      highlight("Beta", "The beta shipped in May.", [1]),
      highlight("Support", "Leaned on support.", [2]),
      highlight(
        "Moving",
        "Weekly therapy sessions helped during a big year.",
        [1],
      ),
    ],
    uncertainty: "",
  });
  const result = validateReflection(raw, input);
  assert.deepEqual(
    result.highlights.map((h) => h.label),
    ["Beta"],
  );
  assert.equal(
    result.sections.length,
    1,
    "private entries still inform the reflection",
  );
  assert.equal(
    requestSchema.safeParse({ ...input, private: [3] }).success,
    false,
  );
});
