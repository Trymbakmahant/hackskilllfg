"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Copy, Link2, Share2, Trash2, X } from "lucide-react";
import { api } from "./api";

export type Story = {
  id: string;
  year: number;
  title: string;
  created_at?: string;
};

const stories = <T,>(options?: RequestInit, id = "") =>
  api<T>(
    `/api/stories${id ? `?id=${encodeURIComponent(id)}` : ""}`,
    options,
    "Could not manage your link.",
  );

// Shared by every revoke button: confirm, delete on the server (owner-checked), then notify lists.
export async function revokeLink(id: string) {
  if (
    !window.confirm(
      "Revoke this public link? This won't remove copies that have already been saved.",
    )
  )
    return false;
  await stories({ method: "DELETE" }, id);
  window.dispatchEvent(new CustomEvent("yearmark-revoked", { detail: id }));
  return true;
}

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
    try {
      if (await revokeLink(id)) removed();
    } catch {
      setStatus("Could not revoke this link. Please retry.");
    }
  }
  return (
    <div className="share-actions">
      <a href={url} target="_blank" rel="noopener noreferrer">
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
          rel="noopener noreferrer"
        >
          LinkedIn
        </a>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          WhatsApp
        </a>
        <a
          href={`https://twitter.com/intent/tweet?url=${encoded}&text=${encodeURIComponent(title)}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          Post on X
        </a>
        <button className="danger" onClick={revoke}>
          <Trash2 size={16} />
          Revoke link
        </button>
      </div>
      <p role="status">{status}</p>
    </div>
  );
}

// Links change elsewhere on the page (publish, revoke), so the list refetches on these events.
const linkEvents = ["yearmark-published", "yearmark-revoked"];

export function useLinks() {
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
  const remove = (id: string) =>
    setList((previous) => previous.filter((s) => s.id !== id));
  return { list, status, loading: !!status, remove };
}
export type Links = ReturnType<typeof useLinks>;

export const publishedOn = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { dateStyle: "medium" });

export function LinksList({ links }: { links: Links }) {
  const { list, status, remove } = links;
  return (
    <>
      <p role="status" className={status ? "" : "sr"}>
        {status ||
          `${list.length} live ${list.length === 1 ? "link" : "links"}.`}
      </p>
      {!status && !list.length && (
        <p className="links-empty">
          No published recaps yet. Analyze a year, then choose{" "}
          <b>Create share link</b>.
        </p>
      )}
      <ul className="links-list">
        {list.map((story) => (
          <li className="link-card" key={story.id}>
            <div className="link-card-head">
              <span className="link-year">{story.year}</span>
              <h3>{story.title}</h3>
              {story.created_at && (
                <small>
                  Published{" "}
                  <time dateTime={story.created_at}>
                    {publishedOn(story.created_at)}
                  </time>
                </small>
              )}
            </div>
            <ShareActions {...story} removed={() => remove(story.id)} />
          </li>
        ))}
      </ul>
    </>
  );
}

function DialogLinks() {
  return <LinksList links={useLinks()} />;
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
        {opened > 0 && <DialogLinks key={opened} />}
      </dialog>
    </>
  );
}
