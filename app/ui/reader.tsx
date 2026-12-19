import { useState } from "react";
import { ArrowLeft, ArrowRight, Download, Play } from "lucide-react";
import type { Entry } from "@/lib/records";
import type { Draft, Reflection } from "@/lib/reflection";
import type { Run } from "./workspace";
import { Publish } from "./publish";
import { RecapDeck } from "./recap-deck";

function Passages({
  items,
  entries,
}: {
  items: Reflection["sections"];
  entries: Entry[];
}) {
  return items.map((item, i) => (
    <article key={i}>
      <h3>{item.heading}</h3>
      <p>{item.body}</p>
      <details>
        <summary>
          View evidence · {item.refs.map((ref) => `#${ref}`).join(", ")}
        </summary>
        {item.refs.map((ref, index) => {
          const entry = entries[ref - 1];
          return (
            entry && (
              <blockquote key={index}>
                <b>
                  #{ref} / {entry.source}
                </b>
                {entry.text}
              </blockquote>
            )
          );
        })}
      </details>
    </article>
  ));
}

function Story({
  year,
  entries,
  run,
  busy,
}: {
  year: number;
  entries: Entry[];
  run: Run;
  busy: boolean;
}) {
  const [approved, setApproved] = useState<number[]>([]);
  const [draft, setDraft] = useState<Draft>();
  const chosen = entries.filter((_, i) => approved.includes(i));
  const text =
    draft && [draft.title, ...draft.sections.map((s) => s.body)].join("\n\n");
  return (
    <>
      <h2>What can your story include?</h2>
      <p>
        Every entry starts private. Only checked entries go into a new request.
        Review the draft before sharing.
      </p>
      <div className="choices">
        {entries.map((entry, i) => (
          <label key={i}>
            <input
              type="checkbox"
              checked={approved.includes(i)}
              onChange={(e) => {
                setDraft(undefined);
                setApproved(
                  e.target.checked
                    ? [...approved, i]
                    : approved.filter((id) => id !== i),
                );
              }}
            />
            <span>
              <b>{entry.source}</b>
              {entry.text}
            </span>
          </label>
        ))}
      </div>
      <button
        className="cta"
        disabled={!chosen.length}
        onClick={async () => setDraft(await run("publish", chosen))}
      >
        {busy ? "Drafting..." : `Write story from ${chosen.length} selected`}
      </button>
      {draft && (
        <div aria-live="polite">
          <h2>{draft.title}</h2>
          <Passages items={draft.sections} entries={chosen} />
          <p>{draft.uncertainty}</p>
          {!!draft.sections.length && (
            <>
              <a
                className="cta"
                download="yearmark.txt"
                href={`data:text/plain;charset=utf-8,${encodeURIComponent(text ?? "")}`}
              >
                <Download size={16} /> Download story
              </a>
              <Publish
                key={JSON.stringify(draft)}
                year={year}
                title={draft.title}
                body={draft.sections.map((s) => s.body).join("\n\n")}
                signature={draft.signature}
              />
            </>
          )}
        </div>
      )}
    </>
  );
}

const tabs = ["Reflection", "Next year", "Share story"] as const;
type ReaderProps = {
  year: number;
  review: Reflection;
  entries: Entry[];
  busy: boolean;
  run: Run;
  edit: () => void;
  playing: boolean;
  setPlaying: (playing: boolean) => void;
};

export function Reader({
  year,
  review,
  entries,
  busy,
  run,
  edit,
  playing,
  setPlaying,
}: ReaderProps) {
  const [tab, setTab] = useState<(typeof tabs)[number]>("Reflection");
  const [message, setMessage] = useState("");
  const [answer, setAnswer] = useState<Reflection>();
  async function revise() {
    const next = await run("reflect", [
      ...entries,
      { source: "Correction", text: `Correction: ${message.trim()}` },
    ]);
    if (next) {
      setMessage("");
      setAnswer(undefined);
    }
  }
  return (
    <fieldset className="reader" disabled={busy}>
      <button className="attach" onClick={edit}>
        <ArrowLeft size={17} /> Edit {entries.length} entries
      </button>
      <div className="reader-head">
        <h1>{review.title}</h1>
        <button className="cta" onClick={() => setPlaying(true)}>
          <Play size={16} /> Play recap
        </button>
      </div>
      {playing && (
        <RecapDeck
          year={year}
          review={review}
          entries={entries}
          onClose={() => setPlaying(false)}
          onShare={() => {
            setPlaying(false);
            setTab("Share story");
          }}
        />
      )}
      <div className="bar">
        {tabs.map((label) => (
          <button
            key={label}
            aria-pressed={tab === label}
            onClick={() => setTab(label)}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "Reflection" && (
        <>
          <Passages items={review.sections} entries={entries} />
          {review.uncertainty && (
            <p className="gaps">
              <b>What remains unclear</b> {review.uncertainty}
            </p>
          )}
          <div className="prompt">
            <h2>Does that ring true?</h2>
            <p>
              Ask about the evidence or add a correction to regenerate your
              reflection and plan.
            </p>
            <textarea
              aria-label="Question or correction"
              value={message}
              maxLength={700}
              placeholder="Which months drained me most, and why?"
              onChange={(e) => {
                setMessage(e.target.value);
                setAnswer(undefined);
              }}
            />
            <div className="row">
              <button
                className="cta"
                disabled={!message.trim()}
                onClick={async () =>
                  setAnswer(await run("question", entries, message))
                }
              >
                Ask a question <ArrowRight size={16} />
              </button>
              <button disabled={!message.trim()} onClick={revise}>
                Apply as correction
              </button>
            </div>
            <div aria-live="polite">
              {busy && <p>Reviewing the evidence...</p>}
              {answer && (
                <>
                  <Passages items={answer.sections} entries={entries} />
                  <p>{answer.uncertainty}</p>
                </>
              )}
            </div>
          </div>
        </>
      )}
      {tab === "Next year" && (
        <>
          <h2>Experiments for {year + 1}</h2>
          {review.actions.length ? (
            <Passages items={review.actions} entries={entries} />
          ) : (
            <p>
              Not enough evidence for a plan. Add a dated entry or a goal to
              your notes.
            </p>
          )}
        </>
      )}
      {tab === "Share story" && <Story {...{ year, entries, busy, run }} />}
    </fieldset>
  );
}
