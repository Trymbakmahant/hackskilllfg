import { assertSameOrigin, failure, HttpError, privateJson } from "@/lib/http";
import { sessionClient, signedIn } from "@/lib/supabase";

export async function GET() {
  const session = await signedIn();
  return privateJson({
    account: session
      ? { id: session.user.id, email: session.user.email }
      : null,
  });
}

export async function DELETE(request: Request) {
  try {
    assertSameOrigin(request);
    const client = await sessionClient();
    const result = await client?.auth.signOut({ scope: "local" });
    if (result?.error)
      throw new HttpError(502, "Could not sign out. Please retry.");
    return privateJson(null);
  } catch (error) {
    return failure(error);
  }
}
