import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SharedRecap } from "@/app/ui/shared-recap";
import { loadShared } from "./load";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: PageProps<"/s/[id]">): Promise<Metadata> {
  const recap = await loadShared((await params).id);
  const title = recap ? `${recap.title} · ${recap.year} in review` : "Yearmark";
  const description = "A year-in-review video made with Yearmark.";
  return {
    title,
    description,
    robots: { index: false, follow: false },
    referrer: "no-referrer",
    openGraph: { title, description, type: "video.other" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function PublicStory({ params }: PageProps<"/s/[id]">) {
  const recap = await loadShared((await params).id);
  if (!recap) notFound();
  if (recap.deck) return <SharedRecap deck={recap.deck} />;
  return (
    <main className="shared-page">
      <article>
        <Link href="/" className="brand">
          Yearmark
        </Link>
        <p className="eyebrow">{recap.year} / Year in review</p>
        <h1>{recap.title}</h1>
        <div className="published-body">{recap.body}</div>
        <Link className="cta" href="/">
          Make your own recap
        </Link>
      </article>
    </main>
  );
}
