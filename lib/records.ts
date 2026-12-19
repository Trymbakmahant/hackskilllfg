import Papa from "papaparse";

// Private entries inform the reflection but never the shareable highlights.
export type Entry = { source: string; text: string; private?: boolean };

const privatePrefix = /^private:\s*/i;

// Every entry keeps its file and line or record number so citations can point back to it.
// CSV rows become "Header: value" pairs so the model sees column meaning, not bare cells.
export function readEntries(
  text: string,
  source = "Notes",
  year?: number,
): Entry[] {
  const kind = source.toLowerCase();
  if (kind.endsWith(".ics")) return readCalendar(text, source, year);
  if (!kind.endsWith(".csv")) {
    // A line starting with "private:" stays out of anything shared.
    return text.split(/\r?\n/).flatMap((line, index) => {
      const trimmed = line.trim();
      if (!trimmed) return [];
      const hidden = privatePrefix.test(trimmed);
      const body = trimmed.replace(privatePrefix, "").trim();
      if (!body) return [];
      return [
        {
          source: `${source} · line ${index + 1}`,
          text: body,
          ...(hidden && { private: true }),
        },
      ];
    });
  }
  const parsed = Papa.parse<string[]>(text, { skipEmptyLines: "greedy" });
  const [header, ...rows] = parsed.data;
  if (
    !header ||
    header.some((key) => !key.trim()) ||
    !rows.length ||
    parsed.errors.length ||
    rows.some((row) => row.length !== header.length)
  ) {
    throw new Error(
      "Check your CSV: include a header and the same number of columns in every row.",
    );
  }
  return rows.map((row, index) => ({
    source: `${source} · record ${index + 1}`,
    text: row.map((field, col) => `${header[col]}: ${field}`).join(" | "),
  }));
}

const unescapeIcs = (value: string) =>
  value
    .replace(/\\n/gi, " ")
    .replace(/\\([,;\\])/g, "$1")
    .trim();

// Calendar exports (.ics): one entry per event starting in the chosen year, titles and dates only.
// Recurring events count once, at their first occurrence, and are marked as repeating.
export function readCalendar(
  text: string,
  source: string,
  year?: number,
): Entry[] {
  const lines = text.replace(/\r?\n[ \t]/g, "").split(/\r?\n/);
  const events: {
    start?: string;
    summary?: string;
    repeats?: boolean;
    cancelled?: boolean;
  }[] = [];
  let current: (typeof events)[number] | null = null;
  for (const line of lines) {
    if (line === "BEGIN:VEVENT") current = {};
    else if (line === "END:VEVENT" && current) {
      events.push(current);
      current = null;
    } else if (current) {
      const split = line.indexOf(":");
      if (split < 0) continue;
      const name = line.slice(0, split).split(";")[0]!.toUpperCase();
      const value = line.slice(split + 1);
      if (name === "DTSTART") current.start = value;
      else if (name === "SUMMARY") current.summary = unescapeIcs(value);
      else if (name === "RRULE") current.repeats = true;
      else if (name === "STATUS")
        current.cancelled = value.trim().toUpperCase() === "CANCELLED";
    }
  }
  if (!events.length)
    throw new Error(
      "No events found. Export your calendar as .ics and try again.",
    );
  return events.flatMap((event, index) => {
    const match = event.start?.match(
      /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?/,
    );
    if (!match || event.cancelled || (year && Number(match[1]) !== year))
      return [];
    const [, y, m, d, hh, mm] = match;
    const when = `${y}-${m}-${d}${hh ? ` ${hh}:${mm}${event.start!.endsWith("Z") ? " UTC" : ""}` : ""}`;
    const title = event.summary || "Untitled event";
    return [
      {
        source: `${source} · event ${index + 1}`,
        text: `${when} · Scheduled: ${title}${event.repeats ? " (repeats)" : ""}`,
      },
    ];
  });
}

// Re-importing the same file or event must not inflate counts. A copy marked private wins.
export function uniqueEntries(entries: Entry[]) {
  const seen = new Map<string, Entry>();
  for (const entry of entries) {
    const first = seen.get(entry.text);
    if (!first) seen.set(entry.text, entry);
    else if (entry.private && !first.private)
      seen.set(entry.text, { ...first, private: true });
  }
  return [...seen.values()];
}

// Indices (1-based, as the model cites them) of entries the user marked private.
export const privateIds = (entries: Entry[]) =>
  entries.flatMap((e, i) => (e.private ? [i + 1] : []));

// Mirrors the server limits in requestSchema so users see the problem before a round trip.
export function inputProblem(entries: Entry[]) {
  if (!entries.length) return "Write a note or add a file first.";
  if (
    entries.length > 200 ||
    entries.reduce((n, e) => n + e.text.length, 0) > 24000
  )
    return "Use up to 200 entries and 24,000 characters per review.";
  if (entries.some((e) => e.text.length > 4000))
    return "Split long notes into lines under 4,000 characters.";
}
