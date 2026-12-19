import { z } from "zod";
import { privateJson, signedIn } from "@/lib/supabase";

const snapshot = z.strictObject({
  year: z.number().int().min(1900).max(2100),
  title: z.string().trim().min(1).max(120),
  body: z.string().trim().min(1).max(8000),
});
const unauthorized = () =>
  privateJson({ error: "Sign in to manage published links." }, 401);
const unavailable = () =>
  privateJson(
    {
      error:
        "Cannot access published stories. Check the Supabase shared_recaps migration.",
    },
    503,
  );

export async function GET() {
  const auth = await signedIn();
  if (!auth) return unauthorized();
  const { data, error } = await auth.client
    .from("shared_recaps")
    .select("id,title,year")
    .eq("owner_id", auth.user.id)
    .order("created_at", { ascending: false });
  return error ? unavailable() : privateJson(data);
}

export async function POST(request: Request) {
  if (
    request.headers.get("sec-fetch-site") === "cross-site" ||
    !request.headers.get("content-type")?.startsWith("application/json")
  )
    return privateJson(null, 403);
  const auth = await signedIn();
  if (!auth) return unauthorized();
  const parsed = snapshot.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return privateJson({ error: "Check your title and story length." }, 400);
  const { data, error } = await auth.client
    .from("shared_recaps")
    .insert(parsed.data)
    .select("id")
    .single();
  return error ? unavailable() : privateJson(data, 201);
}

export async function DELETE(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site")
    return privateJson(null, 403);
  const auth = await signedIn();
  if (!auth) return unauthorized();
  const id = z.uuid().safeParse(new URL(request.url).searchParams.get("id"));
  if (!id.success) return privateJson(null, 400);
  const { error } = await auth.client
    .from("shared_recaps")
    .delete()
    .eq("owner_id", auth.user.id)
    .eq("id", id.data);
  return error ? unavailable() : privateJson({ ok: true });
}
