import { z } from "zod";
import { CalendarError, calendarPage } from "@/lib/calendar";
import { privateJson, signedIn } from "@/lib/supabase";

const query = z.object({
  year: z.number().int().min(1900).max(2100),
  timeZone: z.string().min(1).max(80),
  cursor: z.string().max(4096).optional(),
});

export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site")
    return privateJson(null, 403);
  const session = await signedIn();
  if (!session)
    return privateJson(
      { error: "Sign in and allow Calendar access.", reconnect: true },
      401,
    );
  const input = query.safeParse(await request.json().catch(() => null));
  if (!input.success)
    return privateJson({ error: "Invalid calendar range." }, 400);
  // getUser above authenticates the account; getSession only retrieves Google's short-lived token.
  const { data } = await session.client.auth.getSession();
  const token = data.session?.provider_token;
  if (!token)
    return privateJson(
      {
        error: "Connect your Google Calendar to import events.",
        reconnect: true,
      },
      403,
    );
  try {
    const { year, timeZone, cursor } = input.data;
    return privateJson(await calendarPage(token, year, timeZone, cursor));
  } catch (error) {
    if (error instanceof CalendarError)
      return privateJson(
        { error: error.message, reconnect: error.reconnect },
        error.reconnect ? 403 : 502,
      );
    return privateJson(
      { error: "Could not read Google Calendar. Try again." },
      502,
    );
  }
}
