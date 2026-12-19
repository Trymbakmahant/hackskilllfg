import { reflect } from "@/lib/ai/reflect";
import {
  assertSameOrigin,
  failure,
  HttpError,
  privateJson,
  readJson,
} from "@/lib/http";
import { requestSchema } from "@/lib/reflection";
import { signShare } from "@/lib/share-signature";
import { yearStats } from "@/lib/stats";
import { consumeQuota, requireUser } from "@/lib/supabase";

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const session = await requireUser(
      "Sign in with Google to analyze your entries. Your draft is still here.",
    );
    const parsed = requestSchema.safeParse(await readJson(request, 120_000));
    if (!parsed.success)
      throw new HttpError(400, "Check your records and try again.");
    await consumeQuota(session, "analyze");
    const input = parsed.data;
    const result = await reflect(input).catch((error: unknown) => {
      console.error(
        "Azure reflection failed",
        error instanceof Error ? error.message : "",
      );
      throw new HttpError(
        502,
        "Azure didn't return a usable answer. Your entries are still here. Please try again.",
      );
    });
    if (input.task !== "reflect") return privateJson(result);
    // Counts come from the submitted records, not the model, and are signed with its output.
    const stats = yearStats(
      input.entries.map((text) => ({ source: "", text })),
      input.year,
    );
    const share = { total: stats.total, months: stats.months };
    const signature = signShare({
      userId: session.user.id,
      year: input.year,
      title: result.title,
      ...share,
      highlights: result.highlights,
      actions: result.actions,
    });
    return privateJson({ ...result, share: { ...share, signature } });
  } catch (error) {
    return failure(error);
  }
}
