"use client";

import { useMemo, useState } from "react";
import {
  BarChart3,
  CalendarDays,
  Check,
  Link2,
  Play,
  Sparkles,
  Target,
} from "lucide-react";
import { buildDeck, isEmptyChoice, type ShareChoice } from "@/lib/deck";
import type { Draft } from "@/lib/reflection";
import { api, postJson } from "./api";
import { DownloadVideo } from "./download-video";
import { ShareActions } from "./publish";
import { deckSlides } from "./shared-recap";
import { peakLabel } from "./slides";
import { StoryPlayer } from "./story-player";

const none: ShareChoice = {
  numbers: false,
  busiest: false,
  plan: false,
  highlights: [],
};

// Pick highlight buttons, preview the video, then create a public link.
export function ShareVideo({
  year,
  review,
  privateCount = 0,
}: {
  year: number;
  review: Draft;
  privateCount?: number;
}) {
  const [choice, setChoice] = useState<ShareChoice>(none);
  const [previewing, setPreviewing] = useState(false);
  const [link, setLink] = useState("");
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState(false);
  const share = review.share;

  const source = useMemo(
    () =>
      share && {
        year,
        title: review.title,
        total: share.total,
        months: share.months,
        highlights: review.highlights.map(({ label, title, detail }) => ({
          label,
          title,
          detail,
        })),
        actions: review.actions.map(({ heading, body }) => ({ heading, body })),
      },
    [share, year, review],
  );
  const deck = useMemo(
    () => source && buildDeck(source, choice),
    [source, choice],
  );

  if (!share || !source)
    return (
      <p className="share-empty">
        Analyze your entries again to make a shareable video.
      </p>
    );

  const peak = peakLabel(share.months);
  const options = [
    ...(share.total
      ? [
          {
            key: "numbers",
            label: "Year in numbers",
            icon: <BarChart3 size={16} />,
          },
        ]
      : []),
    ...(peak
      ? [
          {
            key: "busiest",
            label: `Busiest: ${peak}`,
            icon: <CalendarDays size={16} />,
          },
        ]
      : []),
    ...review.highlights.map((h, i) => ({
      key: i,
      label: h.label,
      icon: <Sparkles size={16} />,
    })),
    ...(review.actions.length
      ? [
          {
            key: "plan",
            label: `Plans for ${year + 1}`,
            icon: <Target size={16} />,
          },
        ]
      : []),
  ] as {
    key: "numbers" | "busiest" | "plan" | number;
    label: string;
    icon: React.ReactNode;
  }[];

  const isOn = (key: (typeof options)[number]["key"]) =>
    typeof key === "number" ? choice.highlights.includes(key) : choice[key];
  function update(next: ShareChoice) {
    setChoice(next);
    setLink("");
    setStatus("");
  }
  function toggle(key: (typeof options)[number]["key"]) {
    if (typeof key !== "number")
      return update({ ...choice, [key]: !choice[key] });
    const on = choice.highlights.includes(key);
    update({
      ...choice,
      highlights: on
        ? choice.highlights.filter((i) => i !== key)
        : [...choice.highlights, key],
    });
  }
  const all: ShareChoice = {
    numbers: !!share.total,
    busiest: !!peak,
    plan: review.actions.length > 0,
    highlights: review.highlights.map((_, i) => i),
  };

  async function publish() {
    setPending(true);
    setStatus("");
    try {
      const result = await api<{ id: string }>(
        "/api/stories",
        postJson({ ...source, signature: share!.signature, choice }),
        "Could not create the link.",
      );
      setLink(result.id);
      window.dispatchEvent(new Event("yearmark-published"));
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Could not create the link.");
    } finally {
      setPending(false);
    }
  }

  const empty = isEmptyChoice(choice);
  const picked = review.highlights.filter((_, i) =>
    choice.highlights.includes(i),
  );
  return (
    <div className="share-video">
      <h2>Make your recap video</h2>
      <p>
        Tap what to include. Highlights come from your entries; your notes and
        evidence stay private. Nothing is public until you create the link.
        {privateCount > 0 &&
          ` ${privateCount} ${privateCount === 1 ? "entry is" : "entries are"} marked private and never used for highlights.`}
      </p>
      <div className="row share-bulk">
        <button onClick={() => update(all)}>Select all</button>
        <button disabled={empty} onClick={() => update(none)}>
          Clear
        </button>
      </div>
      <div className="share-chips" role="group" aria-label="Video highlights">
        {options.map((option) => (
          <button
            key={String(option.key)}
            aria-pressed={isOn(option.key)}
            onClick={() => toggle(option.key)}
          >
            {isOn(option.key) ? <Check size={16} /> : option.icon}
            {option.label}
          </button>
        ))}
      </div>
      {picked.length > 0 && (
        <ul className="share-picked">
          {picked.map((h) => (
            <li key={h.label}>
              <b>{h.title}</b> {h.detail}
            </li>
          ))}
        </ul>
      )}
      <div className="row">
        <button
          className="deck-ghost share-preview"
          disabled={empty}
          onClick={() => setPreviewing(true)}
        >
          <Play size={16} /> Preview video
        </button>
        <DownloadVideo deck={deck} disabled={empty} />
        {!link && (
          <button className="cta" disabled={empty || pending} onClick={publish}>
            <Link2 size={16} />{" "}
            {pending ? "Creating link..." : "Create share link"}
          </button>
        )}
      </div>
      {status && <p role="alert">{status}</p>}
      {link && (
        <ShareActions
          id={link}
          title={review.title}
          removed={() => setLink("")}
        />
      )}
      {previewing && deck && (
        <StoryPlayer
          slides={deckSlides(
            deck,
            <button className="deck-solid" onClick={() => setPreviewing(false)}>
              Back to sharing
            </button>,
          )}
          label="Preview of your shared video"
          variant="dialog"
          onClose={() => setPreviewing(false)}
        />
      )}
    </div>
  );
}
