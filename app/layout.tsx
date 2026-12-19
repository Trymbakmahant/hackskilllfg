import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Yearmark — Your year, in perspective",
  description:
    "Turn notes and activity logs into an evidence-based reflection and a plan for next year.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
