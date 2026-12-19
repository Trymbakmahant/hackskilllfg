import { useMemo, useRef, useState } from "react";
import { CalendarImport } from "./calendar-import";
import type { Auth } from "./use-account";
import {
  ArrowRight,
  CalendarDays,
  ChevronDown,
  FilePlus2,
  LockKeyhole,
  LockKeyholeOpen,
  Paperclip,
  PenLine,
  Sparkles,
  X,
} from "lucide-react";
import {
  type Entry,
  inputProblem,
  readEntries,
  uniqueEntries,
} from "@/lib/records";

type Props = {
  auth: Auth;
  year: number;
  currentYear: number;
  setYear: (year: number) => void;
  notes: string;
  setNotes: (value: string) => void;
  imports: Entry[];
  setImports: (rows: Entry[]) => void;
  busy: boolean;
  analyze: (rows: Entry[]) => void;
};

export function Composer({
  auth,
  year,
  currentYear,
  setYear,
  notes,
  setNotes,
  imports,
  setImports,
  busy,
  analyze,
}: Props) {
  const [upload, setUpload] = useState(false);
  const [reading, setReading] = useState(false);
  const [warning, setWarning] = useState("");
  const file = useRef<HTMLInputElement>(null);
  // Parsing runs when the notes or imports change, not on every render.
  const raw = useMemo(
    () => [...readEntries(notes), ...imports],
    [notes, imports],
  );
  const rows = useMemo(() => uniqueEntries(raw), [raw]);
  const duplicates = raw.length - rows.length;
  const issue = inputProblem(rows);
  const privateCount = rows.filter((row) => row.private).length;
  async function addFiles(files: File[]) {
    if (!files.length || reading || busy) return;
    setReading(true);
    setWarning("");
    try {
      if (
        files.length > 5 ||
        files.some(
          (f) => f.size > 500000 || !/\.(csv|txt|md|ics)$/i.test(f.name),
        )
      )
        throw new Error(
          "Add up to five CSV, TXT, MD or ICS files at a time, 500 KB each.",
        );
      const items = (
        await Promise.all(
          files.map(async (f) => readEntries(await f.text(), f.name, year)),
        )
      ).flat();
      if (!items.length)
        throw new Error("These files have no readable entries.");
      const problem = inputProblem(uniqueEntries([...raw, ...items]));
      if (problem) throw new Error(problem);
      setImports([...imports, ...items]);
      setUpload(false);
    } catch (e) {
      setWarning(e instanceof Error ? e.message : "Unable to read that file.");
    } finally {
      setReading(false);
    }
  }

  return (
    <div className="composer-wrap">
      <fieldset
        className="composer"
        disabled={busy || reading}
        aria-busy={busy || reading}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void addFiles(Array.from(e.dataTransfer.files));
        }}
      >
        <legend className="sr">Your records</legend>
        <div className="bar">
          <button aria-pressed={!upload} onClick={() => setUpload(false)}>
            <PenLine />
            Write or paste
          </button>
          <button aria-pressed={upload} onClick={() => setUpload(true)}>
            <FilePlus2 />
            Upload files
          </button>
          <label className="year">
            <CalendarDays />
            {year}
            <ChevronDown />
            <select
              aria-label="Review year"
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
            >
              {Array.from({ length: currentYear - 1899 }, (_, i) => (
                <option key={i}>{currentYear - i}</option>
              ))}
            </select>
          </label>
        </div>
        <input
          type="file"
          multiple
          hidden
          accept=".txt,.md,.csv,.ics"
          ref={file}
          onChange={(e) => {
            void addFiles(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
        {upload ? (
          <button className="drop" onClick={() => file.current?.click()}>
            <FilePlus2 />
            Drop files here or browse
            <small>
              CSV with headers, TXT, Markdown or a calendar export (.ics) · 500
              KB per file
            </small>
          </button>
        ) : (
          <textarea
            id="journal"
            aria-label="Journal entries"
            value={notes}
            maxLength={24000}
            onChange={(e) => {
              setNotes(e.target.value);
              setWarning("");
            }}
            placeholder={
              "What happened this year? Paste notes, milestones, or reflections here...\nStart a line with private: to keep it out of anything you share."
            }
          />
        )}
        {!!imports.length && (
          <details className="imported">
            <summary>Review {imports.length} imported entries</summary>
            {imports.map((item, i) => (
              <div key={i} data-private={!!item.private}>
                <span>
                  <b>{item.source}</b> {item.text}
                </span>
                <button
                  aria-pressed={!!item.private}
                  aria-label={`Keep ${item.source} private`}
                  title="Private entries never appear in shared videos"
                  onClick={() =>
                    setImports(
                      imports.map((row, j) =>
                        j === i ? { ...row, private: !row.private } : row,
                      ),
                    )
                  }
                >
                  {item.private ? (
                    <>
                      <LockKeyhole size={16} /> Private
                    </>
                  ) : (
                    <LockKeyholeOpen size={16} />
                  )}
                </button>
                <button
                  aria-label={`Remove ${item.source}`}
                  onClick={() => setImports(imports.filter((_, j) => i !== j))}
                >
                  <X size={16} />
                </button>
              </div>
            ))}
          </details>
        )}
        {(warning || (rows.length > 0 && issue)) && (
          <p role="alert" className="error">
            {warning || issue}
          </p>
        )}
        <div className="composer-bottom">
          <button className="attach" onClick={() => file.current?.click()}>
            <Paperclip size={17} />
            {reading ? "Reading..." : "Attach files"}
          </button>
          <CalendarImport
            key={year}
            year={year}
            auth={auth}
            add={(items) => {
              const problem = inputProblem(uniqueEntries([...raw, ...items]));
              if (problem) return problem;
              setImports([...imports, ...items]);
              setWarning("");
              setUpload(false);
            }}
          />
          {rows.length > 0 && (
            <small>
              {rows.length} entries
              {privateCount > 0 && ` · ${privateCount} private`}
              {duplicates > 0 && ` · ${duplicates} duplicates skipped`}
            </small>
          )}
          <button
            className="cta"
            onClick={() => (issue ? setWarning(issue) : analyze(rows))}
          >
            <Sparkles size={18} />
            {busy ? "Reading your year..." : "Reflect on my year"}
            <ArrowRight size={18} />
          </button>
        </div>
      </fieldset>
      <p className="sr" role="status">
        {busy
          ? "Analyzing your entries with Azure AI. This can take up to a minute."
          : reading
            ? "Reading your files."
            : ""}
      </p>
      <p className="privacy">
        <LockKeyhole size={14} /> Analysis sends your entries to Azure AI.
        Nothing is published automatically.
      </p>
    </div>
  );
}
