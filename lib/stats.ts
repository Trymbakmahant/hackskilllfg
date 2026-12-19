import type { Entry } from "./records";

export const monthNames = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

// Capitalised names only, so "may" as a verb isn't read as a date.
const namePattern = new RegExp(
  `\\b(${monthNames.map((m) => `${m}|${m.slice(0, 3)}`).join("|")})\\b\\.?`,
);

export function monthOf(text: string, year: number) {
  const iso = text.match(/\b(\d{4})-(\d{2})-\d{2}\b/);
  if (iso) return Number(iso[1]) === year ? Number(iso[2]) - 1 : undefined;
  const named = text.match(namePattern)?.[1];
  if (!named) return undefined;
  return monthNames.findIndex((m) => m.startsWith(named.slice(0, 3)));
}

export function sourceKind(source: string) {
  if (source.startsWith("Google Calendar")) return "Calendar";
  if (source === "Correction") return "Corrections";
  if (source.startsWith("Notes")) return "Notes";
  return "Files";
}

export type YearStats = ReturnType<typeof yearStats>;

// Counts records, not activity: an empty month means nothing was recorded.
export function yearStats(entries: Entry[], year: number) {
  const months = Array<number>(12).fill(0);
  let undated = 0;
  const sources = new Map<string, number>();
  for (const entry of entries) {
    const month = monthOf(entry.text, year);
    if (month === undefined || month < 0) undated++;
    else months[month]!++;
    const kind = sourceKind(entry.source);
    sources.set(kind, (sources.get(kind) ?? 0) + 1);
  }
  const top = Math.max(...months);
  const busiest = top ? months.flatMap((n, i) => (n === top ? [i] : [])) : [];
  let gap = 0;
  let run = 0;
  const first = months.findIndex(Boolean);
  const last = 11 - [...months].reverse().findIndex(Boolean);
  for (let i = Math.max(first, 0); i <= last && first >= 0; i++) {
    run = months[i] ? 0 : run + 1;
    gap = Math.max(gap, run);
  }
  return {
    total: entries.length,
    months,
    documented: months.filter(Boolean).length,
    undated,
    busiest,
    busiestCount: top,
    longestGap: gap,
    sources: [...sources].sort((a, b) => b[1] - a[1]),
  };
}
