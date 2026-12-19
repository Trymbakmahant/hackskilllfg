import Link from "next/link";

export default function MissingStory() {
  return (
    <main className="reader">
      <h2>Story unavailable</h2>
      <p>This link may have been revoked or entered incorrectly.</p>
      <Link href="/">Go to Yearmark</Link>
    </main>
  );
}
