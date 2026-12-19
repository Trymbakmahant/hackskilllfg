import assert from "node:assert/strict";
import test from "node:test";
import { readEntries, uniqueEntries } from "../lib/records";
import { requestSchema, validateReflection } from "../lib/reflection";

test("quoted fields keep their provenance and repeated imports deduplicate", () => {
  const records = readEntries(
    'Month,Event\nMay,"Hike, north"\nJune,Workshop',
    "log.csv",
  );
  assert.deepEqual(records[0], {
    source: "log.csv · record 1",
    text: "Month: May | Event: Hike, north",
  });
  assert.equal(uniqueEntries([...records, ...records]).length, 2);
  assert.throws(() => readEntries("a,b\n1,2,3", "bad.csv"));
});

test("grounding rejects unknown references and supports an honest non-answer", () => {
  const request = requestSchema.parse({
    year: 2026,
    task: "question",
    question: "When?",
    entries: ["Undated"],
  });
  const result = {
    title: "Unknown date",
    sections: [],
    actions: [],
    highlights: [],
    uncertainty: "No dates provided.",
  };
  assert.deepEqual(validateReflection(JSON.stringify(result), request), result);
  assert.throws(
    () =>
      validateReflection(
        JSON.stringify({
          ...result,
          sections: [{ heading: "May", body: "Hiked", refs: [2] }],
        }),
        request,
      ),
    /Unknown source/,
  );
});
