import Papa from "papaparse";

export type Entry = { source: string; text: string };

// Every entry keeps its file and line or record number so citations can point back to it.
// CSV rows become "Header: value" pairs so the model sees column meaning, not bare cells.
export function readEntries(text: string, source = "Notes"): Entry[] {
  if (!source.toLowerCase().endsWith(".csv")) {
    return text
      .split(/\r?\n/)
      .flatMap((line, index) =>
        line.trim()
          ? [{ source: `${source} · line ${index + 1}`, text: line.trim() }]
          : [],
      );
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

// Re-importing the same file or event must not inflate counts.
export function uniqueEntries(entries: Entry[]) {
  const seen = new Set<string>();
  return entries.filter(({ text }) => {
    if (seen.has(text)) return false;
    seen.add(text);
    return true;
  });
}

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
