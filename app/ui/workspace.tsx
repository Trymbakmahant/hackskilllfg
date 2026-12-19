"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { ArrowUpRight, CircleHelp, LayoutDashboard, X } from "lucide-react";
import { type Entry, privateIds } from "@/lib/records";
import type { Draft, ReflectionRequest } from "@/lib/reflection";
import { api, postJson } from "./api";
import { Composer } from "./composer";
import { Reader } from "./reader";
import { useAccount } from "./use-account";
import { DashboardView } from "./dashboard";
import { MyLinks } from "./publish";

const requestReflection = (input: ReflectionRequest) =>
  api<Draft>(
    "/api/analyze",
    postJson(input),
    "The server didn't respond. Your entries are still here. Please retry.",
  );

export function Workspace({
  currentYear,
  view = "home",
}: {
  currentYear: number;
  view?: "home" | "dashboard";
}) {
  const auth = useAccount();
  const [year, setYear] = useState(currentYear);
  const [notes, setNotes] = useState("");
  const [imports, setImports] = useState<Entry[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [review, setReview] = useState<Draft>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [draftId, setDraftId] = useState(0);
  const [playing, setPlaying] = useState(false);
  const help = useRef<HTMLDialogElement>(null);
  const confirmExample = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  // Where to go once sign-in completes: "always" after the Dashboard button (the user already
  // agreed to leave any draft), "ifClean" after Sign in so an unsent draft is never discarded.
  const afterSignIn = useRef<"" | "ifClean" | "always">("");
  const hasDraft = !!(notes.trim() || imports.length || review);

  // Drafts live only in this tab, so leaving the page would discard them.
  function leave(e: MouseEvent, where: string) {
    if (
      hasDraft &&
      !window.confirm(`Go to ${where}? This draft will be cleared.`)
    )
      e.preventDefault();
  }
  // Checked once when the account appears; the server still checks the session on /dashboard.
  useEffect(() => {
    if (!auth.account || !afterSignIn.current) return;
    const go = afterSignIn.current === "always" || !hasDraft;
    afterSignIn.current = "";
    if (go) router.push("/dashboard");
  }, [auth.account, hasDraft, router]);

  function loadExample() {
    confirmExample.current?.close();
    setImports([]);
    setNotes(`February 2 — I decided to reserve Friday mornings for writing.
March 8 — Finished two essays after six weeks of Friday writing sessions.
May 16 — A new client moved our weekly check-in to Friday morning.
July 4 — No essays since May. I miss having a block of time without calls.
September 12 — Started a Tuesday writing circle with three friends.
November 21 — Published my fourth essay since joining the group. Having a deadline helped.`);
    setError("");
    setDraftId((id) => id + 1);
    requestAnimationFrame(() => document.getElementById("journal")?.focus());
  }

  async function run(
    task: ReflectionRequest["task"],
    records: Entry[],
    question?: string,
  ) {
    setError("");
    setBusy(true);
    try {
      const result = await requestReflection({
        task,
        year,
        entries: records.map((r) => r.text),
        private: privateIds(records),
        question,
      });
      if (task === "reflect") {
        setEntries(records);
        setReview(result);
        setPlaying(true);
        window.scrollTo(0, 0);
      }
      return result;
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Connection interrupted. Please retry.",
      );
    } finally {
      setBusy(false);
    }
  }

  const composer = (
    <Composer
      auth={auth}
      key={draftId}
      {...{
        year,
        currentYear,
        setYear,
        notes,
        setNotes,
        imports,
        setImports,
        busy,
      }}
      analyze={(rows) => {
        if (!auth.account) {
          afterSignIn.current = "";
          setError(
            "After signing in, select Reflect on my year again to submit.",
          );
          auth.connect();
          return;
        }
        void run("reflect", rows);
      }}
    />
  );

  const reader = review && (
    <Reader
      {...{ year, review, entries, busy, run, playing, setPlaying }}
      edit={() => {
        setImports((previous) => [
          ...previous,
          ...entries.filter(
            (row) => row.source === "Correction" && !previous.includes(row),
          ),
        ]);
        setReview(undefined);
        setError("");
        window.scrollTo(0, 0);
      }}
    />
  );
  const toast = (error || auth.authError) && (
    <p className="error toast" role="alert">
      {auth.authError || error}
      <button
        aria-label="Dismiss error"
        onClick={() => {
          setError("");
          auth.setAuthError("");
        }}
      >
        <X size={18} />
      </button>
    </p>
  );
  const exampleClick = () =>
    notes.trim() || imports.length
      ? confirmExample.current?.showModal()
      : loadExample();

  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      {view === "dashboard" ? (
        <DashboardView
          email={auth.account?.email}
          reviewing={!!review}
          busy={busy}
          onHelp={() => help.current?.showModal()}
          onExample={exampleClick}
          onLeave={(e) => leave(e, "the home page")}
          onSignOut={auth.signOut}
        >
          {reader || composer}
          {toast}
        </DashboardView>
      ) : (
        <>
          <header className="mast">
            <Link className="brand" href="/" aria-label="Yearmark home">
              <svg viewBox="0 0 48 40" width="41" aria-hidden="true">
                {Array.from({ length: 17 }, (_, i) => (
                  <path
                    key={i}
                    transform={`rotate(${i * 11.25 - 90} 24 26)`}
                    stroke="currentColor"
                    strokeWidth="2.8"
                    d="M24 4v17"
                  />
                ))}
                <path
                  d="M2 31h44M9 36h30"
                  stroke="currentColor"
                  strokeWidth="2.8"
                />
              </svg>
              Yearmark
            </Link>
            <button className="help" onClick={() => help.current?.showModal()}>
              <CircleHelp size={17} /> How it works
            </button>
            {!review && (
              <button
                className="example"
                disabled={busy}
                onClick={() =>
                  notes.trim() || imports.length
                    ? confirmExample.current?.showModal()
                    : loadExample()
                }
              >
                Try an example <ArrowUpRight size={17} />
              </button>
            )}
            {auth.account && <MyLinks />}
            <Link
              className="my-links"
              aria-label="Dashboard"
              href="/dashboard"
              onClick={(e) => {
                leave(e, "your dashboard");
                if (e.defaultPrevented || auth.account) return;
                e.preventDefault();
                afterSignIn.current = "always";
                auth.connect();
              }}
            >
              <LayoutDashboard size={16} />
              Dashboard
            </Link>
            {auth.account ? (
              <button
                className="login"
                title={auth.account.email}
                onClick={auth.signOut}
              >
                Sign out
              </button>
            ) : (
              <button
                className="login"
                onClick={() => {
                  setError("");
                  afterSignIn.current = "ifClean";
                  auth.connect();
                }}
              >
                <span aria-hidden="true">G</span> Sign in
                <span className="sr"> with Google</span>
              </button>
            )}
          </header>
          <main id="main" tabIndex={-1}>
            {reader || (
              <>
                <section className="hero">
                  <div>
                    <p className="hero-label">Year in review</p>
                    <h1>
                      <span>{year}</span>
                      Your year, in perspective.
                    </h1>
                    <p>
                      Turn notes, calendars and activity logs into a recap video
                      you can share, with every insight traced to its source.
                    </p>
                  </div>
                  <div className="deck-orbit" aria-hidden="true">
                    <i />
                    <b />
                  </div>
                </section>
                {composer}
              </>
            )}
            {toast}
          </main>
        </>
      )}
      <dialog ref={help}>
        <button
          className="close"
          aria-label="Close"
          onClick={() => help.current?.close()}
        >
          <X />
        </button>
        <h2>How it works</h2>
        <ol>
          <li>
            <b>Bring your year.</b> Paste your notes or add CSV, TXT or Markdown
            files, or choose Google Calendar events. Sign in with Google for
            analysis.
          </li>
          <li>
            <b>Check the interpretation.</b> Azure AI compares your entries.
            Open citations, ask questions, or add a correction to rethink the
            plan.
          </li>
          <li>
            <b>Share it as a video.</b> Tap the highlight buttons to include,
            preview the video, then create a link. Your entries and evidence are
            never published. Links stay live until you revoke them under My
            links.
          </li>
        </ol>
        <p>
          Your draft stays in this tab. Analysis sends the submitted text to
          Azure. Remove sensitive material before submitting. Refreshing clears
          your work.
        </p>
      </dialog>
      <dialog ref={confirmExample}>
        <h2>Replace your draft?</h2>
        <p>
          Loading the writing journal example replaces all current notes and
          files.
        </p>
        <div className="row">
          <button onClick={() => confirmExample.current?.close()}>
            Cancel
          </button>
          <button className="cta" onClick={loadExample}>
            Load example
          </button>
        </div>
      </dialog>
    </>
  );
}

export type Run = (
  task: ReflectionRequest["task"],
  records: Entry[],
  question?: string,
) => Promise<Draft | undefined>;
