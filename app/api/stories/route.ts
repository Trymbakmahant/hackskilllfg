import { z } from "zod";
import {
  assertSameOrigin,
  failure,
  HttpError,
  privateJson,
  readJson,
} from "@/lib/http";
import { buildDeck, choiceSchema, isEmptyChoice } from "@/lib/deck";
import { verifyShare } from "@/lib/share-signature";
import { consumeQuota, requireUser } from "@/lib/supabase";

const text = (max: number) => z.string().trim().min(1).max(max);
const payload = z.strictObject({
  year: z.number().int().min(1900).max(2100),
  title: text(120),
  total: z.number().int().min(0).max(100000),
  months: z.array(z.number().int().min(0).max(100000)).length(12),
  highlights: z
    .array(
      z.strictObject({ label: text(40), title: text(120), detail: text(400) }),
    )
    .max(12),
  actions: z
    .array(z.strictObject({ heading: text(100), body: text(1200) }))
    .max(3),
  signature: z.string().min(1).max(200),
  choice: choiceSchema,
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
      .select("id,title,year,created_at")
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
    const parsed = payload.safeParse(await readJson(request, 40_000));
    if (!parsed.success)
      throw new HttpError(400, "This recap can't be shared. Analyze it again.");
    const { signature, choice, ...source } = parsed.data;
    // Only an unchanged reflection generated for this account in the last day can be shared.
    if (!verifyShare(signature, { userId: auth.user.id, ...source }))
      throw new HttpError(
        403,
        "This recap changed or expired. Analyze it again, then share.",
      );
    if (isEmptyChoice(choice))
      throw new HttpError(400, "Pick at least one highlight to share.");
    const deck = buildDeck(source, choice);
    await consumeQuota(auth, "publish");
    const { data, error } = await auth.client
      .from("shared_recaps")
      .insert({ year: deck.year, title: deck.title, deck })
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
