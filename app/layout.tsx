import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

// Preloaded and size-matched to its fallback, so the hero text doesn't reflow when it loads.
// Other alphabets still come from the Fontsource faces in globals.css.
const grotesk = localFont({
  src: "../node_modules/@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2",
  weight: "300 700",
  variable: "--font-grotesk",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Yearmark — Your year, in perspective",
  description:
    "Turn notes and activity logs into an evidence-based reflection and a plan for next year.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={grotesk.variable}>
      <body>{children}</body>
    </html>
  );
}
