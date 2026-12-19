"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Share2, X } from "lucide-react";
import type { Entry } from "@/lib/records";
import type { Reflection } from "@/lib/reflection";
import { monthNames, yearStats } from "@/lib/stats";

type Tone = "blue" | "white" | "black" | "grey";
type Slide = { tone: Tone; label: string; content: ReactNode; note?: string };
type Props = {
  year: number;
  review: Reflection;
  entries: Entry[];
  onClose: () => void;
  onShare: () => void;
};

const insightTones: Tone[] = ["white", "grey", "blue", "black"];

function Refs({ refs }: { refs: number[] }) {
  return (
    <p className="deck-refs" aria-label="Evidence">
      {refs.map((ref) => (
        <span key={ref}>#{ref}</span>
      ))}
    </p>
  );
}

export function RecapDeck({ year, review, entries, onClose, onShare }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const stats = useMemo(() => yearStats(entries, year), [entries, year]);
  const peak = stats.busiest.map((i) => monthNames[i]).join(" & ");

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const slides: Slide[] = [
    {
      tone: "blue",
      label: "Yearmark",
      content: (
        <>
          <div className="deck-text">
            <h2 className="deck-year">{year}</h2>
            <p className="deck-lead">{review.title}</p>
          </div>
          <div className="deck-art deck-orbit" aria-hidden="true">
            <i />
            <b />
          </div>
        </>
      ),
      note: `A look back at ${stats.total} entries you chose to share with Yearmark.`,
    },
    {
      tone: "blue",
      label: `Your ${year} in records`,
      content: (
        <>
          <div className="deck-text">
            <h2 className="deck-number">{stats.total}</h2>
            <p className="deck-lead">entries reviewed</p>
          </div>
          <div className="deck-art deck-bars">
            {stats.sources.map(([kind, count]) => (
              <div key={kind}>
                <span>
                  {kind} <b>{Math.round((count / stats.total) * 100)}%</b>
                </span>
                <i style={{ width: `${(count / stats.total) * 100}%` }} />
              </div>
            ))}
          </div>
        </>
      ),
      note: stats.undated
        ? `${stats.undated} entries had no recognisable date.`
        : "Every entry had a recognisable date.",
    },
  ];

  if (stats.documented) {
    slides.push(
      {
        tone: "black",
        label: `${year} · documented months`,
        content: (
          <>
            <div className="deck-text deck-pair">
              <div>
                <h2 className="deck-number">{stats.documented}</h2>
                <p className="deck-lead">with records</p>
              </div>
              <div className="deck-outline">
                <h2 className="deck-number">{12 - stats.documented}</h2>
                <p className="deck-lead">without</p>
              </div>
            </div>
            <div className="deck-art deck-calendar">
              {stats.months.map((count, i) => (
                <span
                  key={i}
                  data-filled={count > 0}
                  data-peak={stats.busiest.includes(i)}
                  title={`${monthNames[i]}: ${count}`}
                >
                  {monthNames[i]!.slice(0, 1)}
                </span>
              ))}
            </div>
          </>
        ),
        note: "A month without records isn't proof that nothing happened.",
      },
      {
        tone: "white",
        label: "Busiest documented month",
        content: (
          <>
            <div className="deck-text">
              <h2 className="deck-title">{peak}</h2>
              <p className="deck-lead">
                {stats.busiestCount}{" "}
                {stats.busiestCount === 1 ? "entry" : "entries"}
                {stats.busiest.length > 1 ? " each" : ""}
              </p>
            </div>
            <div className="deck-art deck-columns" aria-hidden="true">
              {stats.months.map((count, i) => (
                <div key={i} data-peak={stats.busiest.includes(i)}>
                  <i
                    style={{ height: `${(count / stats.busiestCount) * 100}%` }}
                  />
                  <span>{monthNames[i]!.slice(0, 1)}</span>
                </div>
              ))}
            </div>
          </>
        ),
        note: stats.longestGap
          ? `Longest stretch without records: ${stats.longestGap} ${stats.longestGap === 1 ? "month" : "months"}.`
          : "Records appear in every month between your first and last entry.",
      },
    );
  }

  review.sections.forEach((section, i) =>
    slides.push({
      tone: insightTones[i % insightTones.length]!,
      label: `Insight ${String(i + 1).padStart(2, "0")}`,
      content: (
        <>
          <div className="deck-text">
            <h2 className="deck-heading">{section.heading}</h2>
            <p className="deck-body">{section.body}</p>
            <Refs refs={section.refs} />
          </div>
          <div className="deck-art deck-index" aria-hidden="true">
            {String(i + 1).padStart(2, "0")}
          </div>
        </>
      ),
      note: "Interpreted by Azure AI from the cited entries.",
    }),
  );

  if (review.actions.length)
    slides.push({
      tone: "black",
      label: `Experiments for ${year + 1}`,
      content: (
        <>
          <div className="deck-text">
            <h2 className="deck-number">{review.actions.length}</h2>
            <p className="deck-lead">
              {review.actions.length === 1 ? "experiment" : "experiments"} to
              try
            </p>
          </div>
          <ol className="deck-art deck-plan">
            {review.actions.map((action, i) => (
              <li key={i}>
                <b>{action.heading}</b>
                <span>{action.body}</span>
              </li>
            ))}
          </ol>
        </>
      ),
      note: "Edit or challenge these in the full reflection.",
    });

  if (review.uncertainty)
    slides.push({
      tone: "grey",
      label: "What remains unclear",
      content: (
        <div className="deck-text deck-wide">
          <p className="deck-body deck-quiet">{review.uncertainty}</p>
        </div>
      ),
      note: "Yearmark shows its gaps instead of guessing.",
    });

  slides.push({
    tone: "blue",
    label: "Your recap",
    content: (
      <>
        <div className="deck-text">
          <h2 className="deck-heading deck-closing">
            Your {year},
            <br />
            in perspective.
          </h2>
          <div className="row deck-finish">
            <button className="deck-ghost" onClick={onClose}>
              Full reflection
            </button>
            <button className="deck-solid" onClick={onShare}>
              <Share2 size={16} /> Share your story
            </button>
          </div>
        </div>
        <div className="deck-art deck-summary" aria-label="Summary">
          <div className="deck-card">
            <header>
              <b>Year in review {year}</b>
              <span>Yearmark</span>
            </header>
            <p className="deck-card-title">{review.title}</p>
            <div className="deck-tiles">
              <div className="tile-blue">
                <b>{stats.total}</b>entries
              </div>
              <div className="tile-white">
                <b>{stats.documented}</b>months
              </div>
              <div className="tile-grey">
                <b>{review.actions.length}</b>experiments
              </div>
              <div className="tile-wide">
                <span>Busiest month</span>
                <b>{peak || "Undated"}</b>
              </div>
            </div>
          </div>
        </div>
      </>
    ),
    note: "Sharing lets you pick exactly which entries your story may use.",
  });

  const last = slides.length - 1;
  const slide = slides[Math.min(index, last)]!;
  function go(next: number) {
    if (next < 0 || next > last) return;
    setDirection(next > index ? 1 : -1);
    setIndex(next);
  }

  return (
    <dialog
      ref={dialog}
      className="deck"
      aria-label={`${year} year in review`}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") go(index + 1);
        if (e.key === "ArrowLeft") go(index - 1);
      }}
    >
      <section
        className={`deck-slide tone-${slide.tone}`}
        data-direction={direction}
        key={index}
      >
        <nav className="deck-progress" aria-label="Slides">
          {slides.map((s, i) => (
            <button
              key={i}
              aria-label={`Slide ${i + 1}: ${s.label}`}
              aria-current={i === index ? "step" : undefined}
              data-done={i <= index}
              onClick={() => go(i)}
            />
          ))}
        </nav>
        <header className="deck-top">
          <p className="deck-label">{slide.label}</p>
          <button
            className="deck-close"
            aria-label="Close recap"
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </header>
        <div className="deck-content" aria-live="polite">
          <span className="sr">
            Slide {index + 1} of {slides.length}.
          </span>
          {slide.content}
        </div>
        <footer className="deck-foot">
          <p>{slide.note}</p>
          {index < last && (
            <div className="row">
              <button
                className="deck-ghost"
                disabled={!index}
                onClick={() => go(index - 1)}
              >
                <ArrowLeft size={16} /> Back
              </button>
              <button
                className="deck-solid"
                autoFocus
                onClick={() => go(index + 1)}
              >
                Next <ArrowRight size={16} />
              </button>
            </div>
          )}
        </footer>
      </section>
    </dialog>
  );
}
