"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { ArrowLeft, ArrowRight, Pause, Play, X } from "lucide-react";
import type { Slide } from "./slides";

type Props = {
  slides: Slide[];
  label: string;
  variant: "dialog" | "page";
  onClose?: () => void;
};

// Plays like a short video: each slide's progress bar fills, then the next slide starts.
export function StoryPlayer({ slides, label, variant, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [paused, setPaused] = useState(false);
  const last = slides.length - 1;
  const current = Math.min(index, last);
  const slide = slides[current]!;

  function go(next: number) {
    if (next < 0 || next > last) return;
    setDirection(next > current ? 1 : -1);
    setIndex(next);
  }
  function replay() {
    setDirection(-1);
    setIndex(0);
    setPaused(false);
  }
  // Space pauses, except on a focused control, where it activates that control.
  function handleKey(e: KeyboardEvent | ReactKeyboardEvent) {
    const onControl =
      e.target instanceof HTMLElement && !!e.target.closest("button,a,input");
    if (e.key === "ArrowRight") go(current + 1);
    else if (e.key === "ArrowLeft") go(current - 1);
    else if (e.key === " " && !onControl) setPaused((p) => !p);
    else return;
    e.preventDefault();
  }

  useEffect(() => {
    if (variant === "dialog") dialog.current?.showModal();
  }, [variant]);
  useEffect(() => {
    if (variant !== "page") return;
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  });

  const section = (
    <section
      className={`deck-slide tone-${slide.tone}`}
      data-direction={direction}
      data-paused={paused}
      key={current}
      style={{ "--slide-ms": `${slide.duration}ms` } as CSSProperties}
    >
      <nav className="deck-progress" aria-label="Slides">
        {slides.map((s, i) => (
          <button
            key={i}
            aria-label={`Slide ${i + 1}: ${s.label}`}
            aria-current={i === current ? "step" : undefined}
            data-state={
              i < current ? "done" : i === current ? "current" : "todo"
            }
            onClick={() => go(i)}
          >
            <i
              onAnimationEnd={
                i === current
                  ? () => (current < last ? go(current + 1) : setPaused(true))
                  : undefined
              }
            />
          </button>
        ))}
      </nav>
      <header className="deck-top">
        <p className="deck-label">{slide.label}</p>
        {onClose && (
          <button
            className="deck-close"
            aria-label="Close recap"
            onClick={onClose}
          >
            <X size={20} />
          </button>
        )}
      </header>
      <div className="deck-content" aria-live={paused ? "polite" : "off"}>
        <span className="sr">
          Slide {current + 1} of {slides.length}.
        </span>
        {slide.content}
      </div>
      <footer className="deck-foot">
        <p>{slide.note}</p>
        <div className="row">
          <button
            className="deck-ghost"
            disabled={!current}
            onClick={() => go(current - 1)}
          >
            <ArrowLeft size={16} /> Back
          </button>
          <button
            className="deck-ghost deck-pause"
            aria-label={paused ? "Play" : "Pause"}
            onClick={() =>
              current === last && paused ? replay() : setPaused(!paused)
            }
          >
            {paused ? <Play size={16} /> : <Pause size={16} />}
          </button>
          {current < last && (
            <button
              className="deck-solid"
              autoFocus
              onClick={() => go(current + 1)}
            >
              Next <ArrowRight size={16} />
            </button>
          )}
        </div>
      </footer>
    </section>
  );

  if (variant === "page")
    return (
      <main className="story-page" aria-label={label}>
        <h1 className="sr">{label}</h1>
        <div className="deck">{section}</div>
      </main>
    );
  return (
    <dialog
      ref={dialog}
      className="deck"
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault();
        onClose?.();
      }}
      onKeyDown={handleKey}
    >
      {section}
    </dialog>
  );
}
