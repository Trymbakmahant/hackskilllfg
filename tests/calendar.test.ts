import test from "node:test";
import assert from "node:assert/strict";
import { calendarPage } from "../lib/calendar";

test("Calendar keeps only scheduled titles in the selected local year and preserves pagination", async (t) => {
  t.mock.method(globalThis, "fetch", async (url: URL) => {
    assert.equal(url.searchParams.get("timeZone"), "Asia/Kolkata");
    assert.equal(url.searchParams.get("pageToken"), "more");
    assert.equal(url.searchParams.get("singleEvents"), "true");
    assert.doesNotMatch(
      url.searchParams.get("fields") ?? "",
      /attendees|description|location/,
    );
    return Response.json({
      nextPageToken: "last",
      items: [
        { start: { date: "2025-12-31" }, summary: "Previous year" },
        {
          start: { date: "2026-01-01" },
          summary: "Holiday",
          description: "secret",
        },
        { start: { dateTime: "2026-11-10T09:00:00+05:30" }, summary: "Review" },
        { start: { date: "2026-08-20" }, status: "cancelled" },
      ],
    });
  });
  const data = await calendarPage("fixture", 2026, "Asia/Kolkata", "more");
  assert.equal(data.cursor, "last");
  assert.deepEqual(
    data.entries.map((e) => e.text),
    ["2026-01-01 · Scheduled: Holiday", "2026-11-10 09:00 · Scheduled: Review"],
  );
});
