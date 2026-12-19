import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PromptWars | Main challenge",
  description: "Development workspace for the PromptWars main challenge.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
