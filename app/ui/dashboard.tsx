"use client";

import Link from "next/link";
import { useState, type MouseEvent, type ReactNode } from "react";
import {
  BookOpenText,
  CircleHelp,
  Copy,
  ExternalLink,
  House,
  LayoutDashboard,
  Link2,
  LogOut,
  PenLine,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { revokeLink, useLinks, type Story } from "./publish";

type Props = {
  email?: string;
  reviewing: boolean;
  busy: boolean;
  onHelp: () => void;
  onExample: () => void;
  onLeave: (e: MouseEvent) => void;
  onSignOut: () => void;
  children: ReactNode;
};

const ago = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
function publishedAgo(iso: string) {
  const days = Math.round((new Date(iso).getTime() - Date.now()) / 86_400_000);
  if (days > -1) return "Today";
  if (days > -30) return ago.format(days, "day");
  if (days > -365) return ago.format(Math.round(days / 30), "month");
  return ago.format(Math.round(days / 365), "year");
}

function focusJournal() {
  const journal = document.getElementById("journal");
  journal?.scrollIntoView({ behavior: "smooth", block: "center" });
  journal?.focus({ preventScroll: true });
}

// App-shell dashboard: navigation, a new analysis, and the account's published links.
// Links come only from the authenticated /api/stories list; nothing is stored client-side.
export function DashboardView(props: Props) {
  const { email, reviewing, busy, children } = props;
  const links = useLinks();
  const name = email?.split("@")[0];
  return (
    <div className={`dash-shell${reviewing ? " is-reviewing" : ""}`}>
      <aside className="dash-side" aria-label="Dashboard navigation">
        <Link
          className="brand dash-brand"
          href="/"
          aria-label="Yearmark home"
          onClick={props.onLeave}
        >
          <svg viewBox="0 0 48 40" width="34" aria-hidden="true">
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
        <nav className="dash-nav">
          <Link href="/" onClick={props.onLeave}>
            <House /> Home
          </Link>
          <a href="#main" aria-current="page">
            <LayoutDashboard /> Dashboard
          </a>
          <a href="#links-heading">
            <Link2 /> My links
            {!links.loading && (
              <span className="dash-count">{links.list.length}</span>
            )}
          </a>
          <button onClick={props.onHelp}>
            <CircleHelp /> How it works
          </button>
        </nav>
        <div className="dash-user">
          <span className="dash-avatar" aria-hidden="true">
            {name?.[0]?.toUpperCase() ?? "Y"}
          </span>
          <div>
            <b>{name ?? "Your account"}</b>
            {email && <small>{email}</small>}
          </div>
          <button
            aria-label="Sign out"
            title="Sign out"
            onClick={props.onSignOut}
          >
            <LogOut />
          </button>
        </div>
      </aside>

      <main id="main" tabIndex={-1} className="dash-main">
        {reviewing ? (
          children
        ) : (
          <>
            <div className="dash-welcome">
              <span className="dash-spark" aria-hidden="true" />
              <h1>Welcome{name ? `, ${name}` : ""}!</h1>
              <p>Which year would you like to reflect on today?</p>
            </div>
            <ul className="dash-cards">
              <li>
                <button onClick={focusJournal}>
                  <PenLine aria-hidden="true" />
                  <b>Write your year</b>
                  <span>
                    Paste notes, milestones or a journal, one per line
                  </span>
                </button>
              </li>
              <li>
                <button onClick={props.onExample} disabled={busy}>
                  <BookOpenText aria-hidden="true" />
                  <b>Try an example</b>
                  <span>Load a sample writing journal to see a recap</span>
                </button>
              </li>
              <li>
                <a href="#links-heading">
                  <Sparkles aria-hidden="true" />
                  <b>Manage links</b>
                  <span>
                    Copy, open or revoke the recaps you&apos;ve shared
                  </span>
                </a>
              </li>
            </ul>
            <div className="dash-composer">{children}</div>
          </>
        )}
      </main>

      {!reviewing && <LinksPanel links={links} />}
    </div>
  );
}

function LinksPanel({ links }: { links: ReturnType<typeof useLinks> }) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = links.list.filter(
    (s) => !q || `${s.year} ${s.title}`.toLowerCase().includes(q),
  );
  return (
    <section className="dash-links" aria-labelledby="links-heading">
      <h2 id="links-heading" tabIndex={-1}>
        Your links
      </h2>
      <label className="dash-search">
        <Search aria-hidden="true" />
        <span className="sr">Search your links</span>
        <input
          type="search"
          placeholder="Search..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <p role="status" className={links.status ? "" : "sr"}>
        {links.status ||
          `${shown.length} of ${links.list.length} ${links.list.length === 1 ? "link" : "links"} shown.`}
      </p>
      {!links.loading && !links.list.length && (
        <p className="links-empty">
          No published recaps yet. Analyze a year, then choose{" "}
          <b>Create share link</b>.
        </p>
      )}
      {!links.loading && !!links.list.length && !shown.length && (
        <p className="links-empty">No links match “{query}”.</p>
      )}
      <ul className="dash-link-list">
        {shown.map((story) => (
          <LinkRow
            key={story.id}
            story={story}
            removed={() => links.remove(story.id)}
          />
        ))}
      </ul>
      <button className="dash-new" onClick={focusJournal}>
        <Plus aria-hidden="true" /> New analysis
      </button>
    </section>
  );
}

function LinkRow({ story, removed }: { story: Story; removed: () => void }) {
  const [status, setStatus] = useState("");
  const url = `${window.location.origin}/s/${story.id}`;
  return (
    <li className="dash-link">
      <div className="dash-link-head">
        <b>{story.title}</b>
        <span className="link-year">{story.year}</span>
      </div>
      <div className="dash-link-foot">
        {story.created_at && (
          <time dateTime={story.created_at}>
            {publishedAgo(story.created_at)}
          </time>
        )}
        <div className="dash-link-actions">
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open ${story.title}`}
            title="Open"
          >
            <ExternalLink />
          </a>
          <button
            aria-label={`Copy link to ${story.title}`}
            title="Copy link"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url);
                setStatus("Link copied.");
              } catch {
                setStatus(url);
              }
            }}
          >
            <Copy />
          </button>
          <button
            className="danger"
            aria-label={`Revoke ${story.title}`}
            title="Revoke link"
            onClick={async () => {
              try {
                if (await revokeLink(story.id)) removed();
              } catch {
                setStatus("Could not revoke this link. Please retry.");
              }
            }}
          >
            <Trash2 />
          </button>
        </div>
      </div>
      <p role="status" className={status ? "dash-link-status" : "sr"}>
        {status}
      </p>
    </li>
  );
}
