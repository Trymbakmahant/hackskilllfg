"use client";

import { useEffect, useRef, useState } from "react";
import { Copy, Link2, Share2, X } from "lucide-react";

type Story = { id: string; year: number; title: string };

async function stories<T>(options?: RequestInit, id = ""): Promise<T> {
  const response = await fetch(
    `/api/stories${id ? `?id=${encodeURIComponent(id)}` : ""}`,
    options,
  );
  const result = await response.json();
  if (!response.ok)
    throw new Error(result?.error ?? "Could not manage your link.");
  return result;
}

function ShareActions({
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

export function Publish({
  year,
  title,
  body,
  signature,
}: {
  year: number;
  title: string;
  body: string;
  signature?: string;
}) {
  const [id, setId] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const preview = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    function revoked(event: Event) {
      if (event instanceof CustomEvent && event.detail === id) setId("");
    }
    window.addEventListener("yearmark-revoked", revoked);
    return () => window.removeEventListener("yearmark-revoked", revoked);
  }, [id]);
  async function publish() {
    setPending(true);
    try {
      const result = await stories<{ id: string }>({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ year, title, body, signature }),
      });
      setId(result.id);
      setMessage("");
      preview.current?.close();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Could not publish.");
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="publish">
      {id ? (
        <ShareActions id={id} title={title} removed={() => setId("")} />
      ) : (
        <button onClick={() => preview.current?.showModal()}>
          <Link2 size={18} />
          Publish a link
        </button>
      )}
      <dialog ref={preview} aria-label="Public preview">
        <button
          className="close"
          aria-label="Cancel"
          onClick={() => preview.current?.close()}
        >
          <X />
        </button>
        <small>PUBLIC PREVIEW / {year}</small>
        <h2>{title}</h2>
        <div className="published-body">{body}</div>
        <p>
          Anyone with the link can read this snapshot without signing in. Later
          edits do not change it. Revoke it under My links.
        </p>
        {message && <p role="alert">{message}</p>}
        <button className="cta" disabled={pending} onClick={publish}>
          {pending ? "Publishing..." : "Create public link"}
        </button>
      </dialog>
    </div>
  );
}

export function MyLinks() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [list, setList] = useState<Story[]>([]);
  const [status, setStatus] = useState("");
  async function open() {
    dialog.current?.showModal();
    setList([]);
    setStatus("Loading...");
    try {
      const data = await stories<Story[]>();
      setList(data);
      setStatus("");
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Could not fetch links.");
    }
  }
  return (
    <>
      <button className="my-links" aria-label="My links" onClick={open}>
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
        {status ? (
          <p role="status">{status}</p>
        ) : (
          !list.length && <p>No published stories.</p>
        )}
        {list.map((story) => (
          <div className="saved" key={story.id}>
            <b>
              {story.year} · {story.title}
            </b>
            <ShareActions
              {...story}
              removed={() =>
                setList((previous) => previous.filter((s) => s.id !== story.id))
              }
            />
          </div>
        ))}
      </dialog>
    </>
  );
}
