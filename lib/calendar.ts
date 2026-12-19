import { z } from "zod";
import type { Entry } from "./records";

const pageSchema = z.object({
  nextPageToken: z.string().optional(),
  items: z
    .array(
      z.object({
        status: z.string().optional(),
        summary: z.string().optional(),
        start: z
          .object({
            date: z.string().optional(),
            dateTime: z.string().optional(),
          })
          .optional(),
      }),
    )
    .default([]),
});

export class CalendarError extends Error {
  constructor(
    message: string,
    readonly reconnect = false,
  ) {
    super(message);
  }
}

export async function calendarPage(
  token: string,
  year: number,
  timeZone: string,
  cursor?: string,
) {
  const url = new URL(
    "https://www.googleapis.com/calendar/v3/calendars/primary/events",
  );
  // Pad UTC boundaries, then filter by the requested local start year.
  url.search = new URLSearchParams({
    timeMin: `${year - 1}-12-31T00:00:00Z`,
    timeMax: `${year + 1}-01-02T00:00:00Z`,
    singleEvents: "true",
    orderBy: "startTime",
    timeZone,
    maxResults: "100",
    fields: "nextPageToken,items(status,summary,start(date,dateTime))",
    ...(cursor && { pageToken: cursor }),
  }).toString();
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(12000),
  });
  if (res.status === 401)
    throw new CalendarError(
      "Reconnect Google Calendar to refresh access.",
      true,
    );
  if (res.status === 403)
    throw new CalendarError(
      "Grant read-only Calendar access. If already granted, check that Google Calendar API is enabled.",
      true,
    );
  if (!res.ok)
    throw new CalendarError("Calendar could not be loaded. Please retry.");
  const { items, nextPageToken } = pageSchema.parse(await res.json());
  const entries: Entry[] = [];
  for (const event of items) {
    if (event.status === "cancelled" || !event.start) continue;
    const start = event.start.dateTime ?? event.start.date;
    if (!start?.startsWith(`${year}-`)) continue;
    const date = event.start.dateTime
      ? start.slice(0, 16).replace("T", " ")
      : start;
    // Calendar events are plans, so they are labelled "Scheduled" and the model won't claim they happened.
    entries.push({
      source: `Google Calendar · ${date}`,
      text: `${date} · Scheduled: ${event.summary?.trim() || "Untitled event"}`,
    });
  }
  return { entries, cursor: nextPageToken };
}
