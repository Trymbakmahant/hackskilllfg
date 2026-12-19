import type { ReactNode } from "react";
import { monthNames } from "@/lib/stats";

export type Tone = "blue" | "white" | "black" | "grey";
export type Slide = {
  tone: Tone;
  label: string;
  content: ReactNode;
  note?: string;
  duration: number;
};

// Give readers time for longer text when the recap plays on its own.
const readingTime = (...texts: string[]) =>
  Math.min(14000, 4500 + texts.join(" ").length * 40);
const tones: Tone[] = ["white", "grey", "blue", "black"];
export const toneAt = (i: number) => tones[i % tones.length]!;
const peakOf = (months: number[]) => {
  const top = Math.max(...months);
  return top ? months.flatMap((n, i) => (n === top ? [i] : [])) : [];
};
export const peakLabel = (months: number[]) =>
  peakOf(months)
    .map((i) => monthNames[i])
    .join(" & ");

export function coverSlide(year: number, title: string, note: string): Slide {
  return {
    tone: "blue",
    label: "Yearmark",
    duration: 4500,
    note,
    content: (
      <>
        <div className="deck-text">
          <h2 className="deck-year">{year}</h2>
          <p className="deck-lead">{title}</p>
        </div>
        <div className="deck-art deck-orbit" aria-hidden="true">
          <i />
          <b />
        </div>
      </>
    ),
  };
}

export function totalSlide(
  year: number,
  total: number,
  sources: [string, number][],
  note: string,
): Slide {
  return {
    tone: "blue",
    label: `Your ${year} in records`,
    duration: 5000,
    note,
    content: (
      <>
        <div className="deck-text">
          <h2 className="deck-number">{total}</h2>
          <p className="deck-lead">
            {total === 1 ? "entry" : "entries"} reviewed
          </p>
        </div>
        {sources.length > 0 && (
          <div className="deck-art deck-bars">
            {sources.map(([kind, count]) => (
              <div key={kind}>
                <span>
                  {kind} <b>{Math.round((count / total) * 100)}%</b>
                </span>
                <i style={{ width: `${(count / total) * 100}%` }} />
              </div>
            ))}
          </div>
        )}
      </>
    ),
  };
}

export function monthsSlide(year: number, months: number[]): Slide {
  const documented = months.filter(Boolean).length;
  const peak = peakOf(months);
  return {
    tone: "black",
    label: `${year} · documented months`,
    duration: 5500,
    note: "A month without records isn't proof that nothing happened.",
    content: (
      <>
        <div className="deck-text deck-pair">
          <div>
            <h2 className="deck-number">{documented}</h2>
            <p className="deck-lead">with records</p>
          </div>
          <div className="deck-outline">
            <h2 className="deck-number">{12 - documented}</h2>
            <p className="deck-lead">without</p>
          </div>
        </div>
        <div className="deck-art deck-calendar">
          {months.map((count, i) => (
            <span
              key={i}
              data-filled={count > 0}
              data-peak={peak.includes(i)}
              title={`${monthNames[i]}: ${count}`}
            >
              {monthNames[i]!.slice(0, 1)}
            </span>
          ))}
        </div>
      </>
    ),
  };
}

export function busiestSlide(months: number[], gap?: number): Slide {
  const peak = peakOf(months);
  const top = Math.max(...months);
  return {
    tone: "white",
    label: "Busiest documented month",
    duration: 5500,
    note:
      gap === undefined
        ? "Based on dated records from the year."
        : gap
          ? `Longest stretch without records: ${gap} ${gap === 1 ? "month" : "months"}.`
          : "Records appear in every month between your first and last entry.",
    content: (
      <>
        <div className="deck-text">
          <h2 className="deck-title">{peakLabel(months)}</h2>
          <p className="deck-lead">
            {top} {top === 1 ? "entry" : "entries"}
            {peak.length > 1 ? " each" : ""}
          </p>
        </div>
        <div className="deck-art deck-columns" aria-hidden="true">
          {months.map((count, i) => (
            <div key={i} data-peak={peak.includes(i)}>
              <i style={{ height: `${(count / top) * 100}%` }} />
              <span>{monthNames[i]!.slice(0, 1)}</span>
            </div>
          ))}
        </div>
      </>
    ),
  };
}

export function cardSlide(
  i: number,
  label: string,
  title: string,
  body: string,
  extra?: { refs?: number[]; note?: string },
): Slide {
  return {
    tone: toneAt(i),
    label,
    duration: readingTime(title, body),
    note: extra?.note,
    content: (
      <>
        <div className="deck-text">
          <h2 className="deck-heading">{title}</h2>
          <p className="deck-body">{body}</p>
          {extra?.refs && (
            <p className="deck-refs" aria-label="Evidence">
              {extra.refs.map((ref) => (
                <span key={ref}>#{ref}</span>
              ))}
            </p>
          )}
        </div>
        <div className="deck-art deck-index" aria-hidden="true">
          {String(i + 1).padStart(2, "0")}
        </div>
      </>
    ),
  };
}

export function planSlide(
  year: number,
  items: { title: string; detail: string }[],
  note: string,
): Slide {
  return {
    tone: "black",
    label: `Plans for ${year + 1}`,
    duration: readingTime(...items.map((item) => item.title + item.detail)),
    note,
    content: (
      <>
        <div className="deck-text">
          <h2 className="deck-number">{items.length}</h2>
          <p className="deck-lead">
            {items.length === 1 ? "experiment" : "experiments"} to try
          </p>
        </div>
        <ol className="deck-art deck-plan">
          {items.map((item, i) => (
            <li key={i}>
              <b>{item.title}</b>
              <span>{item.detail}</span>
            </li>
          ))}
        </ol>
      </>
    ),
  };
}

export function textSlide(label: string, text: string, note: string): Slide {
  return {
    tone: "grey",
    label,
    duration: readingTime(text),
    note,
    content: (
      <div className="deck-text deck-wide">
        <p className="deck-body deck-quiet">{text}</p>
      </div>
    ),
  };
}

export function summarySlide(props: {
  year: number;
  title: string;
  tiles: { value: string | number; label: string }[];
  wide?: { label: string; value: string };
  actions: ReactNode;
  note: string;
}): Slide {
  const tileTones = ["tile-blue", "tile-white", "tile-grey"];
  return {
    tone: "blue",
    label: "Your recap",
    duration: 8000,
    note: props.note,
    content: (
      <>
        <div className="deck-text">
          <h2 className="deck-heading deck-closing">
            {props.year},
            <br />
            in perspective.
          </h2>
          <div className="row deck-finish">{props.actions}</div>
        </div>
        <div className="deck-art deck-summary" aria-label="Summary">
          <div className="deck-card">
            <header>
              <b>Year in review {props.year}</b>
              <span>Yearmark</span>
            </header>
            <p className="deck-card-title">{props.title}</p>
            <div className="deck-tiles">
              {props.tiles.slice(0, 3).map((tile, i) => (
                <div key={tile.label} className={tileTones[i]}>
                  <b>{tile.value}</b>
                  {tile.label}
                </div>
              ))}
              {props.wide && (
                <div className="tile-wide">
                  <span>{props.wide.label}</span>
                  <b>{props.wide.value}</b>
                </div>
              )}
            </div>
          </div>
        </div>
      </>
    ),
  };
}
