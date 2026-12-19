import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { sessionClient } from "@/lib/supabase";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const client = await sessionClient();
  if (!code || !client) redirect("/auth/complete?error=failed");
  const { error } = await client.auth.exchangeCodeForSession(code);
  redirect(error ? "/auth/complete?error=failed" : "/auth/complete");
}
