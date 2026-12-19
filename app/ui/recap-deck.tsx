"use client";

import { useMemo } from "react";
import { Share2 } from "lucide-react";
import type { Entry } from "@/lib/records";
import type { Reflection } from "@/lib/reflection";
import { yearStats } from "@/lib/stats";
import {
  busiestSlide,
  cardSlide,
  coverSlide,
  monthsSlide,
  peakLabel,
  planSlide,
  summarySlide,
  textSlide,
  totalSlide,
} from "./slides";
import { StoryPlayer } from "./story-player";

type Props = {
  year: number;
  review: Reflection;
  entries: Entry[];
  onClose: () => void;
  onShare: () => void;
};

// The owner's private recap: includes citations and gaps that public links leave out.
export function RecapDeck({ year, review, entries, onClose, onShare }: Props) {
  const slides = useMemo(() => {
    const stats = yearStats(entries, year);
    const list = [
      coverSlide(
        year,
        review.title,
        `A look back at ${stats.total} entries you chose to share with Yearmark.`,
      ),
      totalSlide(
        year,
        stats.total,
        stats.sources,
        stats.undated
          ? `${stats.undated} entries had no recognisable date.`
          : "Every entry had a recognisable date.",
      ),
    ];
    if (stats.documented)
      list.push(
        monthsSlide(year, stats.months),
        busiestSlide(stats.months, stats.longestGap),
      );
    review.sections.forEach((section, i) =>
      list.push(
        cardSlide(
          i,
          `Insight ${String(i + 1).padStart(2, "0")}`,
          section.heading,
          section.body,
          {
            refs: section.refs,
            note: "Interpreted by Azure AI from the cited entries.",
          },
        ),
      ),
    );
    if (review.actions.length)
      list.push(
        planSlide(
          year,
          review.actions.map((a) => ({ title: a.heading, detail: a.body })),
          "Edit or challenge these in the full reflection.",
        ),
      );
    if (review.uncertainty)
      list.push(
        textSlide(
          "What remains unclear",
          review.uncertainty,
          "Yearmark shows its gaps instead of guessing.",
        ),
      );
    list.push(
      summarySlide({
        year,
        title: review.title,
        tiles: [
          { value: stats.total, label: "entries" },
          { value: stats.documented, label: "months" },
          { value: review.actions.length, label: "experiments" },
        ],
        wide: {
          label: "Busiest month",
          value: peakLabel(stats.months) || "Undated",
        },
        note: "Your share video only includes the highlights you pick.",
        actions: (
          <>
            <button className="deck-ghost" onClick={onClose}>
              Full reflection
            </button>
            <button className="deck-solid" onClick={onShare}>
              <Share2 size={16} /> Share as video
            </button>
          </>
        ),
      }),
    );
    return list;
  }, [year, review, entries, onClose, onShare]);

  return (
    <StoryPlayer
      slides={slides}
      label={`${year} year in review`}
      variant="dialog"
      onClose={onClose}
    />
  );
}
