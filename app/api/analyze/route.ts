import { reflect } from "@/lib/ai/reflect";
import {
  assertSameOrigin,
  failure,
  HttpError,
  privateJson,
  readJson,
} from "@/lib/http";
import { requestSchema } from "@/lib/reflection";
import { signStory } from "@/lib/story-signature";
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
    const result = await reflect(parsed.data).catch((error: unknown) => {
      console.error(
        "Azure reflection failed",
        error instanceof Error ? error.message : "",
      );
      throw new HttpError(
        502,
        "Azure didn't return a usable answer. Your entries are still here. Please try again.",
      );
    });
    if (parsed.data.task !== "publish") return privateJson(result);
    const story = {
      userId: session.user.id,
      year: parsed.data.year,
      title: result.title,
      body: result.sections.map((section) => section.body).join("\n\n"),
    };
    return privateJson({ ...result, signature: signStory(story) });
  } catch (error) {
    return failure(error);
  }
}
