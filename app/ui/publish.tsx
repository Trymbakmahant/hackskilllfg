"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Copy, Link2, Share2, X } from "lucide-react";
import { api } from "./api";

type Story = { id: string; year: number; title: string; created_at?: string };

const stories = <T,>(options?: RequestInit, id = "") =>
  api<T>(
    `/api/stories${id ? `?id=${encodeURIComponent(id)}` : ""}`,
    options,
    "Could not manage your link.",
  );

export function ShareActions({
  id,
  title,
  removed,
}: {
  id: string;
  title: string;
  removed: () => void;
}) {
  const [status, setStatus] = useState("");
  const url = `${window.location.origin}/s/${id}`;
  const encoded = encodeURIComponent(url);
  async function revoke() {
    if (
      !window.confirm(
        "Revoke this public link? This won't remove copies that have already been saved.",
      )
    )
      return;
    try {
      await stories({ method: "DELETE" }, id);
      window.dispatchEvent(new CustomEvent("yearmark-revoked", { detail: id }));
      removed();
    } catch {
      setStatus("Could not revoke this link. Please retry.");
    }
  }
  return (
    <div className="share-actions">
      <a href={url} target="_blank" rel="noreferrer">
        {url}
      </a>
      <div className="row">
        <button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              setStatus("Link copied.");
            } catch {
              setStatus("Copy the link above manually.");
            }
          }}
        >
          <Copy size={16} />
          Copy link
        </button>
        {typeof navigator.share === "function" && (
          <button
            onClick={async () => {
              try {
                await navigator.share({ title, url });
              } catch (e) {
                if (!(e instanceof Error && e.name === "AbortError"))
                  setStatus("Use Copy link instead.");
              }
            }}
          >
            <Share2 size={16} />
            Share
          </button>
        )}
        <a
          href={`https://www.linkedin.com/sharing/share-offsite/?url=${encoded}`}
          target="_blank"
          rel="noreferrer"
        >
          LinkedIn
        </a>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}`}
          target="_blank"
          rel="noreferrer"
        >
          WhatsApp
        </a>
        <a
          href={`https://twitter.com/intent/tweet?url=${encoded}&text=${encodeURIComponent(title)}`}
          target="_blank"
          rel="noreferrer"
        >
          Post on X
        </a>
        <button onClick={revoke}>Revoke link</button>
      </div>
      <p role="status">{status}</p>
    </div>
  );
}

// Links change elsewhere on the page (publish, revoke), so the list refetches on these events.
const linkEvents = ["yearmark-published", "yearmark-revoked"];

export function LinksList() {
  const [list, setList] = useState<Story[]>([]);
  const [status, setStatus] = useState("Loading your links...");
  const refresh = useCallback(async () => {
    try {
      setList(await stories<Story[]>());
      setStatus("");
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Could not fetch links.");
    }
  }, []);
  useEffect(() => {
    const timer = setTimeout(refresh, 0);
    for (const name of linkEvents) window.addEventListener(name, refresh);
    return () => {
      clearTimeout(timer);
      for (const name of linkEvents) window.removeEventListener(name, refresh);
    };
  }, [refresh]);
  return (
    <>
      <p role="status" className={status ? "" : "sr"}>
        {status ||
          `${list.length} live ${list.length === 1 ? "link" : "links"}.`}
      </p>
      {!status && !list.length && (
        <p>No published recaps yet. Analyze your year, then create a link.</p>
      )}
      <ul className="links-list">
        {list.map((story) => (
          <li className="saved" key={story.id}>
            <b>
              {story.year} · {story.title}
            </b>
            {story.created_at && (
              <small>
                Published{" "}
                <time dateTime={story.created_at}>
                  {new Date(story.created_at).toLocaleDateString()}
                </time>
              </small>
            )}
            <ShareActions
              {...story}
              removed={() =>
                setList((previous) => previous.filter((s) => s.id !== story.id))
              }
            />
          </li>
        ))}
      </ul>
    </>
  );
}

export function MyLinks() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [opened, setOpened] = useState(0);
  return (
    <>
      <button
        className="my-links"
        aria-label="My links"
        onClick={() => {
          setOpened((n) => n + 1);
          dialog.current?.showModal();
        }}
      >
        <Link2 size={16} />
        My links
      </button>
      <dialog ref={dialog} aria-label="My links">
        <button
          className="close"
          aria-label="Close links"
          onClick={() => dialog.current?.close()}
        >
          <X />
        </button>
        <h2>My links</h2>
        {opened > 0 && <LinksList key={opened} />}
      </dialog>
    </>
  );
}
