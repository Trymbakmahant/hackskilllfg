import { z } from "zod";
import {
  assertSameOrigin,
  failure,
  HttpError,
  privateJson,
  readJson,
} from "@/lib/http";
import { verifyStory } from "@/lib/story-signature";
import { consumeQuota, requireUser } from "@/lib/supabase";

const snapshot = z.strictObject({
  year: z.number().int().min(1900).max(2100),
  title: z.string().trim().min(1).max(120),
  body: z.string().trim().min(1).max(8000),
  signature: z.string().min(1).max(200),
});
const signIn = "Sign in to manage published links.";
const unavailable = () =>
  new HttpError(
    503,
    "Published stories are unavailable. Check the Supabase migrations.",
  );

export async function GET() {
  try {
    const auth = await requireUser(signIn);
    const { data, error } = await auth.client
      .from("shared_recaps")
      .select("id,title,year")
      .eq("owner_id", auth.user.id)
      .order("created_at", { ascending: false });
    if (error) throw unavailable();
    return privateJson(data);
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const auth = await requireUser(signIn);
    const parsed = snapshot.safeParse(await readJson(request, 24_000));
    if (!parsed.success)
      throw new HttpError(400, "Check your title and story length.");
    const { signature, ...story } = parsed.data;
    // Only an unchanged story generated for this account in the last day can be published.
    if (!verifyStory(signature, { userId: auth.user.id, ...story }))
      throw new HttpError(
        403,
        "Generate the story again, then publish it without changes.",
      );
    await consumeQuota(auth, "publish");
    const { data, error } = await auth.client
      .from("shared_recaps")
      .insert(story)
      .select("id")
      .single();
    if (error?.code === "P0001")
      throw new HttpError(
        409,
        "You have 50 live links. Revoke one under My links first.",
      );
    if (error) throw unavailable();
    return privateJson(data, 201);
  } catch (error) {
    return failure(error);
  }
}

export async function DELETE(request: Request) {
  try {
    assertSameOrigin(request);
    const auth = await requireUser(signIn);
    const id = z.uuid().safeParse(new URL(request.url).searchParams.get("id"));
    if (!id.success) throw new HttpError(400, "Invalid link.");
    const { error } = await auth.client
      .from("shared_recaps")
      .delete()
      .eq("owner_id", auth.user.id)
      .eq("id", id.data);
    if (error) throw unavailable();
    return privateJson({ ok: true });
  } catch (error) {
    return failure(error);
  }
}
