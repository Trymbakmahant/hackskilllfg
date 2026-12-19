import { useCallback, useEffect, useRef, useState } from "react";
import { CalendarPlus, X } from "lucide-react";
import type { Entry } from "@/lib/records";
import type { Auth } from "./use-account";

type Page = { entries: Entry[]; cursor?: string };

export function CalendarImport({
  year,
  auth,
  add,
}: {
  year: number;
  auth: Auth;
  add: (entries: Entry[]) => string | undefined;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [page, setPage] = useState<Page>();
  const [selected, setSelected] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [connect, setConnect] = useState(false);
  const [filter, setFilter] = useState("");
  const filtered =
    page?.entries.filter((e) =>
      e.text.toLowerCase().includes(filter.toLowerCase()),
    ) ?? [];
  const selectedSet = new Set(selected);
  const checkedCount = filtered.filter((entry) =>
    selectedSet.has(entry),
  ).length;

  function selectVisible(checked: boolean) {
    const next = new Set(selected);
    for (const entry of filtered) {
      if (checked) next.add(entry);
      else next.delete(entry);
    }
    setSelected(page?.entries.filter((entry) => next.has(entry)) ?? []);
  }

  const load = useCallback(
    async (cursor?: string) => {
      setLoading(true);
      setError("");
      setConnect(false);
      try {
        const res = await fetch("/api/calendar", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            year,
            cursor,
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setConnect(!!data?.reconnect);
          setError(data?.error ?? "Unable to import events.");
          return;
        }
        setPage((previous) => ({
          entries: [
            ...(cursor ? (previous?.entries ?? []) : []),
            ...data.entries,
          ],
          cursor: data.cursor,
        }));
      } catch {
        setError("Could not load your calendar. Please retry.");
      } finally {
        setLoading(false);
      }
    },
    [year],
  );
  useEffect(() => {
    if (!auth.connection || !dialog.current?.open) return;
    const timer = setTimeout(() => {
      setSelected([]);
      setPage(undefined);
      void load();
    }, 0);
    return () => clearTimeout(timer);
  }, [auth.connection, load]);

  function open() {
    setSelected([]);
    setPage(undefined);
    setError("");
    setFilter("");
    dialog.current?.showModal();
    if (auth.account) void load();
    else setConnect(true);
  }

  return (
    <>
      <button className="attach calendar-trigger" onClick={open}>
        <CalendarPlus size={17} />
        Google Calendar
      </button>
      <dialog
        ref={dialog}
        className="calendar-dialog"
        aria-label="Import calendar"
      >
        <button
          className="close"
          aria-label="Close calendar"
          onClick={() => dialog.current?.close()}
        >
          <X />
        </button>
        <h2>Calendar · {year}</h2>
        <p>
          Read-only access to your primary calendar. Choose which titles and
          dates to add. No descriptions, locations or guest lists.
        </p>
        {auth.authError && <p role="alert">{auth.authError}</p>}
        {error && <p role="alert">{error}</p>}
        {connect && (
          <button className="cta" onClick={() => auth.connect(true)}>
            Connect Google Calendar
          </button>
        )}
        {page && (
          <>
            <input
              type="search"
              placeholder="Filter loaded events"
              aria-label="Filter events"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
            <div className="row calendar-actions">
              <button
                disabled={loading || checkedCount === filtered.length}
                onClick={() => selectVisible(true)}
              >
                Select all
              </button>
              <button
                disabled={loading || !checkedCount}
                onClick={() => selectVisible(false)}
              >
                Deselect all
              </button>
              <small aria-live="polite">
                {checkedCount} of {filtered.length}{" "}
                {filter ? "matches" : "loaded events"} selected
              </small>
            </div>
            <div className="choices">
              {filtered.map((entry, i) => (
                <label key={i}>
                  <input
                    type="checkbox"
                    checked={selectedSet.has(entry)}
                    onChange={(e) =>
                      setSelected(
                        e.target.checked
                          ? [...selected, entry]
                          : selected.filter((row) => row !== entry),
                      )
                    }
                  />
                  {entry.text}
                </label>
              ))}
              {!filtered.length && (
                <p>No matching events in the loaded dates.</p>
              )}
            </div>
            {page.cursor && (
              <button disabled={loading} onClick={() => load(page.cursor)}>
                Load more events
              </button>
            )}
            <button
              className="cta"
              disabled={!selected.length || loading}
              onClick={() => {
                const problem = add(selected);
                if (problem) setError(problem);
                else dialog.current?.close();
              }}
            >
              Add {selected.length} selected
            </button>
          </>
        )}
        {loading && <p role="status">Reading events...</p>}
      </dialog>
    </>
  );
}
