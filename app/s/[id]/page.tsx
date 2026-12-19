import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { publicClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "A year in review | Yearmark",
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const,
};

export default async function PublicStory({ params }: PageProps<"/s/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const client = publicClient();
  if (!client) throw new Error("Supabase is not configured");
  const { data, error } = await client
    .rpc("read_shared_recap", { link_id: id })
    .maybeSingle<{ year: number; title: string; body: string }>();
  if (error) throw new Error("Could not load the shared story.");
  if (!data) notFound();
  return (
    <main className="shared-page">
      <div className="landscape" aria-hidden="true" />
      <article>
        <Link href="/" className="brand">
          Yearmark
        </Link>
        <p className="eyebrow">{data.year} / Year in review</p>
        <h1>{data.title}</h1>
        <div className="published-body">{data.body}</div>
        <Link className="cta" href="/">
          Reflect on your year
        </Link>
      </article>
    </main>
  );
}
