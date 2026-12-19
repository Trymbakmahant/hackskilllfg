import { privateJson, sessionClient, signedIn } from "@/lib/supabase";

export async function GET() {
  const session = await signedIn();
  return privateJson({
    account: session
      ? { id: session.user.id, email: session.user.email }
      : null,
  });
}

export async function DELETE(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site")
    return privateJson(null, 403);
  const client = await sessionClient();
  const result = await client?.auth.signOut({ scope: "local" });
  return privateJson(null, result?.error ? 502 : 200);
}
