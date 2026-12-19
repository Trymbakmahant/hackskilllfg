import dynamic from "next/dynamic";
import { useState } from "react";
import { ArrowLeft, ArrowRight, Play } from "lucide-react";
import type { Entry } from "@/lib/records";
import type { Draft, Reflection } from "@/lib/reflection";
import type { Run } from "./workspace";

// The recap player and the sharing tools (slides, video export) load on first use,
// keeping them out of the home page bundle.
const RecapDeck = dynamic(() =>
  import("./recap-deck").then((m) => m.RecapDeck),
);
const ShareVideo = dynamic(
  () => import("./share-video").then((m) => m.ShareVideo),
  {
    loading: () => <p role="status">Loading sharing tools...</p>,
  },
);

function Passages({
  items,
  entries,
  level = 3,
}: {
  items: Reflection["sections"];
  entries: Entry[];
  level?: 2 | 3;
}) {
  const Heading = level === 2 ? "h2" : "h3";
  return items.map((item, i) => (
    <article key={i}>
      <Heading>{item.heading}</Heading>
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
                  {entry.private && (
                    <span className="private-tag">Private</span>
                  )}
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

const tabs = ["Reflection", "Next year", "Share video"] as const;
type ReaderProps = {
  year: number;
  review: Draft;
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
            setTab("Share video");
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
          <Passages items={review.sections} entries={entries} level={2} />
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
      {tab === "Share video" && (
        <ShareVideo
          year={year}
          review={review}
          privateCount={entries.filter((e) => e.private).length}
        />
      )}
    </fieldset>
  );
}
