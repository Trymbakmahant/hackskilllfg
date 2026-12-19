"use client";

import Link from "next/link";
import { useMemo } from "react";
import type { Deck } from "@/lib/deck";
import {
  busiestSlide,
  cardSlide,
  coverSlide,
  monthsSlide,
  peakLabel,
  planSlide,
  summarySlide,
  totalSlide,
} from "./slides";
import { DownloadVideo } from "./download-video";
import { StoryPlayer } from "./story-player";

export function deckSlides(deck: Deck, actions: React.ReactNode) {
  const list = [
    coverSlide(deck.year, deck.title, "A year in review, made with Yearmark."),
  ];
  if (deck.numbers) {
    list.push(
      totalSlide(
        deck.year,
        deck.numbers.total,
        [],
        "Counted from their dated records.",
      ),
    );
    if (deck.numbers.months.some(Boolean))
      list.push(monthsSlide(deck.year, deck.numbers.months));
  }
  if (deck.busiest) list.push(busiestSlide(deck.busiest));
  deck.cards.forEach((card, i) =>
    list.push(cardSlide(i, card.label, card.title, card.detail)),
  );
  if (deck.plan.length)
    list.push(
      planSlide(deck.year, deck.plan, "Their experiments for the year ahead."),
    );
  const tiles = [
    ...(deck.numbers ? [{ value: deck.numbers.total, label: "entries" }] : []),
    ...(deck.numbers
      ? [{ value: deck.numbers.months.filter(Boolean).length, label: "months" }]
      : []),
    { value: deck.cards.length, label: "highlights" },
    ...(deck.plan.length ? [{ value: deck.plan.length, label: "plans" }] : []),
  ];
  const months = deck.busiest ?? deck.numbers?.months;
  list.push(
    summarySlide({
      year: deck.year,
      title: deck.title,
      tiles,
      wide: months?.some(Boolean)
        ? { label: "Busiest month", value: peakLabel(months) }
        : deck.cards[0] && { label: "Highlight", value: deck.cards[0].label },
      note: "Highlights chosen by the author. AI-assisted with Yearmark.",
      actions,
    }),
  );
  return list;
}

export function SharedRecap({ deck }: { deck: Deck }) {
  const slides = useMemo(
    () =>
      deckSlides(
        deck,
        <>
          <Link className="deck-solid" href="/">
            Make your own recap
          </Link>
          <DownloadVideo deck={deck} compact />
        </>,
      ),
    [deck],
  );
  return (
    <StoryPlayer
      slides={slides}
      label={`${deck.year} year in review`}
      variant="page"
    />
  );
}
