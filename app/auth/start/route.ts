import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { sessionClient } from "@/lib/supabase";

export async function GET(request: NextRequest) {
  const client = await sessionClient();
  if (!client) redirect("/auth/complete?error=configuration");
  const calendar = request.nextUrl.searchParams.get("calendar") === "1";
  const { data, error } = await client.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: new URL("/auth/callback", request.url).href,
      skipBrowserRedirect: true,
      ...(calendar && {
        scopes: "https://www.googleapis.com/auth/calendar.events.readonly",
        queryParams: { prompt: "consent" },
      }),
    },
  });
  if (error || !data.url) redirect("/auth/complete?error=failed");
  redirect(data.url);
}
