import { reflect } from "@/lib/ai/reflect";
import { requestSchema } from "@/lib/reflection";
import { signedIn } from "@/lib/supabase";

export const maxDuration = 45;
const headers = { "Cache-Control": "private, no-store" };
function problem(error: string, status: number) {
  return Response.json({ error }, { headers, status });
}

// Limit bursts per server instance. Set a deployment-wide spend cap in Azure.
let windowStart = 0;
let requests = 0;

export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site")
    return problem("Use this app to submit your notes.", 403);
  if (!(await signedIn()))
    return problem(
      "Sign in with Google to analyze your entries. Your draft is still here.",
      401,
    );
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return problem("Expected JSON.", 415);
  if (Number(request.headers.get("content-length")) > 120000)
    return problem("Please shorten your records.", 413);
  const parsed = requestSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) return problem("Check your records and try again.", 400);
  if (Date.now() - windowStart >= 60000) {
    windowStart = Date.now();
    requests = 0;
  }
  if (++requests > 20)
    return problem("Too many requests. Try again in a minute.", 429);
  try {
    return Response.json(await reflect(parsed.data), { headers });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.startsWith("Missing or invalid Azure settings:")
    )
      return problem(error.message, 503);
    return problem(
      "We couldn't verify an answer from Azure. Your entries are still here. Please try again.",
      502,
    );
  }
}
