import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { HttpError } from "./http";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

// Only route handlers use the session client. No Google tokens enter React props.
export async function sessionClient() {
  if (!url || !key) return null;
  const jar = await cookies();
  return createServerClient(url, key, {
    cookieOptions: {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: process.env.NODE_ENV === "production",
    },
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (changes) => {
        try {
          for (const { name, value, options } of changes)
            jar.set(name, value, options);
        } catch {
          // Called from a Server Component, where cookies are read-only. proxy.ts has
          // already refreshed the session for page requests, so this write isn't needed.
        }
      },
    },
  });
}

export async function signedIn() {
  const client = await sessionClient();
  if (!client) return null;
  const {
    data: { user },
    error,
  } = await client.auth.getUser();
  if (error || !user || user.is_anonymous) return null;
  return { client, user };
}

export function publicClient() {
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

type Session = NonNullable<Awaited<ReturnType<typeof signedIn>>>;

export async function requireUser(
  message = "Sign in with Google to continue.",
) {
  const session = await signedIn();
  if (!session) throw new HttpError(401, message);
  return session;
}

// Fails closed: if the quota function is missing, nothing reaches paid or public services.
export async function consumeQuota(
  { client }: Session,
  kind: "analyze" | "calendar" | "publish",
) {
  const { data, error } = await client.rpc("consume_quota", { kind });
  if (error) {
    console.error("Quota check failed", error.code);
    throw new HttpError(
      503,
      "Usage limits are not configured. Apply the Supabase migrations.",
    );
  }
  if (data !== true)
    throw new HttpError(
      429,
      "You've reached the usage limit. Try again later.",
    );
}
