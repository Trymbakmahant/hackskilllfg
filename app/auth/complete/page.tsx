"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function Complete() {
  useEffect(() => {
    const failed = new URLSearchParams(location.search).has("error");
    const channel = new BroadcastChannel("yearmark-auth");
    channel.postMessage(failed ? "failed" : "connected");
    channel.close();
    if (!failed) window.close();
  }, []);
  return (
    <main className="reader">
      <h2>Return to Yearmark</h2>
      <p>
        Close this window and check your account in the original tab. If Google
        did not connect, try again.
      </p>
      <Link href="/">Open Yearmark</Link>
    </main>
  );
}
