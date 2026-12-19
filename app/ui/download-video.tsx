"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import type { Deck } from "@/lib/deck";
import type { Format } from "@/lib/video/render";

type Props = { deck: Deck | undefined; disabled?: boolean; compact?: boolean };

// Saves the recap as a video file; the encoder is loaded only when someone asks for it.
export function DownloadVideo({ deck, disabled, compact }: Props) {
  const [format, setFormat] = useState<Format>("vertical");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");

  async function download() {
    if (!deck) return;
    setError("");
    setProgress(0);
    try {
      const { exportDeckVideo } = await import("@/lib/video/export");
      const video = await exportDeckVideo(deck, format, setProgress);
      const url = URL.createObjectURL(video.blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `yearmark-${deck.year}-${format}.${video.extension}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "The video could not be created.",
      );
    } finally {
      setProgress(null);
    }
  }

  const busy = progress !== null;
  return (
    <div className="download-video">
      {!compact && (
        <div
          className="row download-format"
          role="group"
          aria-label="Video format"
        >
          {(["vertical", "landscape"] as const).map((option) => (
            <button
              key={option}
              aria-pressed={format === option}
              disabled={busy}
              onClick={() => setFormat(option)}
            >
              {option === "vertical" ? "Vertical 9:16" : "Landscape 16:9"}
            </button>
          ))}
        </div>
      )}
      <button
        className={compact ? "deck-ghost" : "deck-ghost share-preview"}
        disabled={disabled || busy || !deck}
        onClick={download}
      >
        <Download size={16} />
        {busy ? `Rendering ${Math.round(progress * 100)}%` : "Download video"}
      </button>
      {busy && (
        <span className="sr" role="status">
          Rendering video, {Math.round(progress * 100)} percent
        </span>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
