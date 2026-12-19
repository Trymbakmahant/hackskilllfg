import { z } from "zod";
import { CalendarError, calendarPage } from "@/lib/calendar";
import {
  assertSameOrigin,
  failure,
  HttpError,
  privateJson,
  readJson,
} from "@/lib/http";
import { consumeQuota, requireUser } from "@/lib/supabase";

const query = z.strictObject({
  year: z.number().int().min(1900).max(2100),
  timeZone: z.string().min(1).max(80),
  cursor: z.string().max(4096).optional(),
});

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const session = await requireUser("Sign in and allow Calendar access.");
    const input = query.safeParse(await readJson(request, 8_000));
    if (!input.success) throw new HttpError(400, "Invalid calendar range.");
    await consumeQuota(session, "calendar");
    // getUser authenticated the account; getSession only retrieves Google's short-lived token.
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
    const { year, timeZone, cursor } = input.data;
    return privateJson(await calendarPage(token, year, timeZone, cursor));
  } catch (error) {
    if (error instanceof CalendarError)
      return privateJson(
        { error: error.message, reconnect: error.reconnect },
        error.reconnect ? 403 : 502,
      );
    if (error instanceof HttpError && error.status === 401)
      return privateJson({ error: error.message, reconnect: true }, 401);
    return failure(error);
  }
}
