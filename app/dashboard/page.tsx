import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { signedIn } from "@/lib/supabase";
import { Workspace } from "../ui/workspace";

export const metadata: Metadata = { title: "Dashboard — Yearmark" };

// The session is checked on the server; link data still comes from the authenticated API.
export default async function Dashboard() {
  if (!(await signedIn())) redirect("/");
  return <Workspace currentYear={new Date().getFullYear()} view="dashboard" />;
}
