import { readingTime, type Deck } from "../deck";
import { monthNames } from "../stats";

export type Format = "vertical" | "landscape";
export const sizes: Record<Format, [number, number]> = {
  vertical: [1080, 1920],
  landscape: [1920, 1080],
};

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type Tone = "blue" | "white" | "black" | "grey";
type Box = { x: number; y: number; w: number; h: number };
type Frame = {
  ctx: Ctx;
  W: number;
  H: number;
  unit: number;
  text: Box;
  art: Box;
  t: number;
  c: Colors;
};
type Scene = {
  tone: Tone;
  label: string;
  note: string;
  seconds: number;
  draw: (f: Frame) => void;
};
type Colors = { bg: string; fg: string; muted: string; line: string };

const font = '"Space Grotesk Variable", "Helvetica Neue", Arial, sans-serif';
const blue = "#1268f3";
const orange = "#f08a3c";
const palette: Record<Tone, Colors> = {
  blue: {
    bg: blue,
    fg: "#fff",
    muted: "rgba(255,255,255,0.75)",
    line: "rgba(255,255,255,0.35)",
  },
  black: {
    bg: "#1c1c1d",
    fg: "#fff",
    muted: "rgba(255,255,255,0.7)",
    line: "rgba(255,255,255,0.3)",
  },
  white: {
    bg: "#ffffff",
    fg: "#1c1c1d",
    muted: "rgba(28,28,29,0.68)",
    line: "rgba(28,28,29,0.22)",
  },
  grey: {
    bg: "#e8e8e6",
    fg: "#1c1c1d",
    muted: "rgba(28,28,29,0.68)",
    line: "rgba(28,28,29,0.22)",
  },
};
const cardTones: Tone[] = ["white", "grey", "blue", "black"];

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const ease = (n: number) => 1 - (1 - clamp(n)) ** 3;

function setFont(ctx: Ctx, size: number, weight = 700) {
  ctx.font = `${weight} ${size}px ${font}`;
}

function wrap(ctx: Ctx, text: string, width: number) {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width <= width || !line) line = next;
      else {
        lines.push(line);
        line = word;
      }
    }
    lines.push(line);
  }
  return lines;
}

// Largest size at which the text fits the line budget; truncates only at the minimum size.
function fit(
  ctx: Ctx,
  text: string,
  weight: number,
  max: number,
  min: number,
  width: number,
  maxLines: number,
) {
  for (let size = max; size >= min; size -= 2) {
    setFont(ctx, size, weight);
    const lines = wrap(ctx, text, width);
    if (lines.length <= maxLines) return { size, lines };
  }
  setFont(ctx, min, weight);
  const lines = wrap(ctx, text, width).slice(0, maxLines);
  lines[maxLines - 1] = `${lines[maxLines - 1]!.replace(/\s+\S*$/, "")}…`;
  return { size: min, lines };
}

function lines(
  ctx: Ctx,
  rows: string[],
  x: number,
  y: number,
  size: number,
  leading: number,
  color: string,
  weight = 700,
) {
  setFont(ctx, size, weight);
  ctx.fillStyle = color;
  ctx.textBaseline = "alphabetic";
  rows.forEach((row, i) => ctx.fillText(row, x, y + size + i * size * leading));
  return y + size + (rows.length - 1) * size * leading;
}

function roundRect(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

const peakOf = (months: number[]) => {
  const top = Math.max(...months);
  return top ? months.flatMap((n, i) => (n === top ? [i] : [])) : [];
};
const peakLabel = (months: number[]) =>
  peakOf(months)
    .map((i) => monthNames[i])
    .join(" & ");

function bigNumber(f: Frame, value: string, caption: string, y = f.text.y) {
  const { ctx, text, c, unit } = f;
  const size = Math.min(unit * 2.2, text.w * 0.55);
  setFont(ctx, size);
  ctx.fillStyle = c.fg;
  ctx.fillText(value, text.x, y + size * 0.85);
  const fitted = fit(ctx, caption, 700, unit * 0.42, unit * 0.3, text.w, 2);
  return lines(
    ctx,
    fitted.lines,
    text.x,
    y + size * 0.9 + unit * 0.15,
    fitted.size,
    1.15,
    c.fg,
  );
}

function orbit({ ctx, art, t }: Frame) {
  const r = Math.min(art.w, art.h) * 0.3;
  const cx = art.x + art.w * 0.55;
  const cy = art.y + art.h * 0.38;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((-120 * (1 - ease(t / 1.4)) * Math.PI) / 180);
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = r * 0.3;
  ctx.beginPath();
  ctx.arc(0, 0, r, -0.75 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.translate(cx - r * 1.55, cy - r * 0.95);
  ctx.rotate((-8 * Math.PI) / 180);
  ctx.fillStyle = orange;
  ctx.fillRect(0, 0, r * 0.95 * ease(t / 0.9), r * 0.3);
  ctx.restore();
  ctx.beginPath();
  ctx.arc(
    cx + r * 0.35,
    cy + r * 1.05,
    r * 1.15 * (0.6 + 0.4 * ease(t / 1)),
    0,
    Math.PI * 2,
  );
  ctx.fillStyle = "#121314";
  ctx.fill();
}

function buildScenes(deck: Deck, site: string): Scene[] {
  const scenes: Scene[] = [
    {
      tone: "blue",
      label: "Yearmark",
      note: "A year in review, made with Yearmark.",
      seconds: 4.5,
      draw: (f) => {
        const { ctx, text, unit, c } = f;
        const size = Math.min(unit * 2.4, text.w * 0.42);
        setFont(ctx, size);
        ctx.fillStyle = c.fg;
        ctx.fillText(String(deck.year), text.x, text.y + size * 0.85);
        const title = fit(
          ctx,
          deck.title,
          700,
          unit * 0.55,
          unit * 0.34,
          text.w,
          4,
        );
        lines(
          ctx,
          title.lines,
          text.x,
          text.y + size + unit * 0.25,
          title.size,
          1.15,
          c.fg,
        );
        orbit(f);
      },
    },
  ];
  if (deck.numbers) {
    const { total, months } = deck.numbers;
    scenes.push({
      tone: "blue",
      label: `Your ${deck.year} in records`,
      note: "Counted from their dated records.",
      seconds: 5,
      draw: (f) => {
        const shown = Math.round(total * ease(f.t / 1.2));
        bigNumber(
          f,
          String(shown),
          total === 1 ? "entry reviewed" : "entries reviewed",
          f.text.y + f.text.h * 0.15,
        );
      },
    });
    if (months.some(Boolean))
      scenes.push({
        tone: "black",
        label: `${deck.year} · documented months`,
        note: "A month without records isn't proof that nothing happened.",
        seconds: 5.5,
        draw: (f) => {
          const { ctx, art, c, unit } = f;
          const documented = months.filter(Boolean).length;
          bigNumber(f, String(documented), "months with records");
          const peak = peakOf(months);
          const cols = 4;
          const cell = Math.min(art.w / cols, art.h / 3);
          const r = cell * 0.38;
          months.forEach((count, i) => {
            const x =
              art.x + (art.w - cell * cols) / 2 + (i % cols) * cell + cell / 2;
            const y =
              art.y +
              (art.h - cell * 3) / 2 +
              Math.floor(i / cols) * cell +
              cell / 2;
            const s = ease((f.t - 0.2 - i * 0.07) / 0.35);
            if (!s) return;
            ctx.beginPath();
            ctx.arc(x, y, r * s, 0, Math.PI * 2);
            if (count) {
              ctx.fillStyle = peak.includes(i) ? orange : "#fff";
              ctx.fill();
            } else {
              ctx.strokeStyle = c.line;
              ctx.lineWidth = unit * 0.04;
              ctx.stroke();
            }
            setFont(ctx, r * 0.7 * s);
            ctx.fillStyle = count ? "#1c1c1d" : c.muted;
            ctx.textAlign = "center";
            ctx.fillText(monthNames[i]!.slice(0, 1), x, y + r * 0.25 * s);
            ctx.textAlign = "left";
          });
        },
      });
  }
  if (deck.busiest) {
    const months = deck.busiest;
    const top = Math.max(...months);
    scenes.push({
      tone: "white",
      label: "Busiest documented month",
      note: "Based on dated records from the year.",
      seconds: 5.5,
      draw: (f) => {
        const { ctx, text, art, unit, c } = f;
        const name = fit(
          ctx,
          peakLabel(months),
          700,
          unit * 1.5,
          unit * 0.6,
          text.w,
          2,
        );
        const end = lines(
          ctx,
          name.lines,
          text.x,
          text.y,
          name.size,
          0.98,
          c.fg,
        );
        lines(
          ctx,
          [`${top} ${top === 1 ? "entry" : "entries"}`],
          text.x,
          end + unit * 0.2,
          unit * 0.42,
          1,
          c.fg,
        );
        const peak = peakOf(months);
        const gap = art.w * 0.02;
        const barW = (art.w - gap * 11) / 12;
        const base = art.y + art.h * 0.85;
        const maxH = art.h * 0.75;
        months.forEach((count, i) => {
          const x = art.x + i * (barW + gap);
          const h = Math.max(
            4,
            (count / top) * maxH * ease((f.t - 0.2 - i * 0.04) / 0.7),
          );
          roundRect(
            ctx,
            x,
            base - h,
            barW,
            h,
            4,
            peak.includes(i) ? blue : "#d9d9d6",
          );
          setFont(ctx, unit * 0.22);
          ctx.fillStyle = c.fg;
          ctx.textAlign = "center";
          ctx.fillText(
            monthNames[i]!.slice(0, 1),
            x + barW / 2,
            base + unit * 0.32,
          );
          ctx.textAlign = "left";
        });
      },
    });
  }
  deck.cards.forEach((card, i) =>
    scenes.push({
      tone: cardTones[i % cardTones.length]!,
      label: card.label,
      note: "Highlights chosen by the author.",
      seconds: readingTime(card.title, card.detail) / 1000,
      draw: (f) => {
        const { ctx, text, art, unit, c } = f;
        const index = String(i + 1).padStart(2, "0");
        setFont(ctx, Math.min(art.h * 0.75, art.w * 0.55));
        ctx.strokeStyle = c.line;
        ctx.lineWidth = unit * 0.035;
        ctx.strokeText(index, art.x + art.w * 0.08, art.y + art.h * 0.7);
        const title = fit(
          ctx,
          card.title,
          700,
          unit * 0.78,
          unit * 0.45,
          text.w,
          4,
        );
        const end = lines(
          ctx,
          title.lines,
          text.x,
          text.y,
          title.size,
          1.05,
          c.fg,
        );
        const body = fit(
          ctx,
          card.detail,
          450,
          unit * 0.36,
          unit * 0.27,
          text.w,
          8,
        );
        lines(
          ctx,
          body.lines,
          text.x,
          end + unit * 0.35,
          body.size,
          1.45,
          c.fg,
          450,
        );
      },
    }),
  );
  if (deck.plan.length)
    scenes.push({
      tone: "black",
      label: `Plans for ${deck.year + 1}`,
      note: "Their experiments for the year ahead.",
      seconds: readingTime(...deck.plan.map((p) => p.title + p.detail)) / 1000,
      draw: (f) => {
        const { ctx, art, unit } = f;
        bigNumber(
          f,
          String(deck.plan.length),
          deck.plan.length === 1 ? "experiment to try" : "experiments to try",
        );
        const gap = unit * 0.25;
        const itemH = (art.h - gap * (deck.plan.length - 1)) / deck.plan.length;
        deck.plan.forEach((item, i) => {
          const appear = ease((f.t - 0.3 - i * 0.25) / 0.5);
          if (!appear) return;
          ctx.globalAlpha = appear;
          const y = art.y + i * (itemH + gap);
          roundRect(
            ctx,
            art.x,
            y,
            art.w,
            itemH,
            unit * 0.15,
            "rgba(255,255,255,0.08)",
          );
          ctx.beginPath();
          ctx.arc(
            art.x + unit * 0.45,
            y + unit * 0.5,
            unit * 0.2,
            0,
            Math.PI * 2,
          );
          ctx.fillStyle = orange;
          ctx.fill();
          setFont(ctx, unit * 0.22);
          ctx.fillStyle = "#1c1c1d";
          ctx.textAlign = "center";
          ctx.fillText(String(i + 1), art.x + unit * 0.45, y + unit * 0.58);
          ctx.textAlign = "left";
          const inner = art.w - unit * 1.1;
          const title = fit(
            ctx,
            item.title,
            700,
            unit * 0.3,
            unit * 0.24,
            inner,
            2,
          );
          const end = lines(
            ctx,
            title.lines,
            art.x + unit * 0.85,
            y + unit * 0.22,
            title.size,
            1.2,
            "#fff",
          );
          const room = Math.max(
            1,
            Math.floor((y + itemH - end - unit * 0.3) / (unit * 0.3)),
          );
          const body = fit(
            ctx,
            item.detail,
            450,
            unit * 0.23,
            unit * 0.2,
            inner,
            room,
          );
          lines(
            ctx,
            body.lines,
            art.x + unit * 0.85,
            end + unit * 0.12,
            body.size,
            1.35,
            "rgba(255,255,255,0.72)",
            450,
          );
          ctx.globalAlpha = 1;
        });
      },
    });
  scenes.push({
    tone: "blue",
    label: "Your recap",
    note: `Make yours at ${site}`,
    seconds: 5,
    draw: (f) => {
      const { ctx, text, art, unit, c } = f;
      const end = lines(
        ctx,
        [`${deck.year},`, "in perspective."],
        text.x,
        text.y,
        unit * 0.95,
        1.02,
        c.fg,
      );
      lines(
        ctx,
        ["Made with Yearmark"],
        text.x,
        end + unit * 0.4,
        unit * 0.32,
        1,
        c.muted,
        500,
      );
      const months = deck.busiest ?? deck.numbers?.months;
      const tiles = [
        ...(deck.numbers ? [[deck.numbers.total, "entries"]] : []),
        ...(deck.numbers
          ? [[deck.numbers.months.filter(Boolean).length, "months"]]
          : []),
        [deck.cards.length, "highlights"],
        ...(deck.plan.length ? [[deck.plan.length, "plans"]] : []),
      ].slice(0, 3) as [number, string][];
      const w = Math.min(art.w * 0.9, unit * 7);
      const h = w * 0.82;
      const x = art.x + (art.w - w) / 2;
      const y = art.y + (art.h - h) / 2;
      const drop = (1 - ease(f.t / 0.7)) * unit;
      ctx.save();
      ctx.translate(x + w / 2, y + h / 2 + drop);
      ctx.rotate((-4 * Math.PI) / 180);
      roundRect(
        ctx,
        -w / 2 - unit * 0.2,
        -h / 2 - unit * 0.2,
        w,
        h,
        unit * 0.15,
        "rgba(255,255,255,0.85)",
      );
      ctx.rotate((7 * Math.PI) / 180);
      ctx.translate(-w / 2, -h / 2);
      roundRect(ctx, 0, 0, w, h, unit * 0.15, "#1c1c1d");
      const p = w * 0.05;
      lines(
        ctx,
        [`Year in review ${deck.year}`],
        p,
        p * 0.6,
        w * 0.045,
        1,
        "#fff",
      );
      setFont(ctx, w * 0.05, 800);
      ctx.textAlign = "right";
      ctx.fillText("Yearmark", w - p, p * 0.6 + w * 0.05);
      ctx.textAlign = "left";
      roundRect(ctx, p, p * 2.6, w - p * 2, h * 0.24, unit * 0.06, "#fff");
      const title = fit(
        ctx,
        deck.title,
        700,
        w * 0.055,
        w * 0.035,
        w - p * 4,
        2,
      );
      lines(ctx, title.lines, p * 2, p * 3.1, title.size, 1.15, "#1c1c1d");
      const tileY = p * 2.6 + h * 0.24 + p * 0.6;
      const tileW = (w - p * 2 - p * 0.5 * (tiles.length - 1)) / tiles.length;
      const tileH = h * 0.24;
      const fills = [blue, "#fff", "#4a4a4c"];
      tiles.forEach(([value, label], i) => {
        const tx = p + i * (tileW + p * 0.5);
        roundRect(ctx, tx, tileY, tileW, tileH, unit * 0.06, fills[i]!);
        const fg = fills[i] === "#fff" ? "#1c1c1d" : "#fff";
        lines(
          ctx,
          [String(value)],
          tx + p * 0.6,
          tileY + p * 0.3,
          w * 0.08,
          1,
          fg,
        );
        lines(
          ctx,
          [label],
          tx + p * 0.6,
          tileY + tileH - p * 1.3,
          w * 0.035,
          1,
          fg,
          500,
        );
      });
      const wideY = tileY + tileH + p * 0.6;
      roundRect(ctx, p, wideY, w - p * 2, h - wideY - p, unit * 0.06, blue);
      const wide = months?.some(Boolean)
        ? ["Busiest month", peakLabel(months)]
        : ["Highlight", deck.cards[0]?.label ?? ""];
      lines(
        ctx,
        [wide[0]!],
        p * 1.6,
        wideY + p * 0.35,
        w * 0.035,
        1,
        "#fff",
        500,
      );
      const value = fit(ctx, wide[1]!, 700, w * 0.065, w * 0.04, w - p * 4, 1);
      lines(ctx, value.lines, p * 1.6, wideY + p * 1.1, value.size, 1, "#fff");
      ctx.restore();
    },
  });
  return scenes;
}

export type Timeline = {
  seconds: number;
  draw: (ctx: Ctx, time: number) => void;
};

// Lays out the deck as a timed sequence and draws any moment of it onto a canvas.
export function timeline(deck: Deck, format: Format, site: string): Timeline {
  const [W, H] = sizes[format];
  const portrait = H > W;
  const scenes = buildScenes(deck, site);
  const starts = scenes.reduce<number[]>(
    (acc, s, i) => [...acc, (acc[i] ?? 0) + s.seconds],
    [0],
  );
  const seconds = starts.at(-1)!;
  // Portrait frames have room for larger type.
  const unit = portrait ? W / 8.6 : H / 10.8;
  const pad = unit * 0.75;
  const top = pad * 2.6;
  const bottom = H - pad * 2.4;
  const text: Box = portrait
    ? { x: pad, y: top + unit * 0.4, w: W - pad * 2, h: (bottom - top) * 0.5 }
    : { x: pad, y: top, w: W * 0.5, h: bottom - top };
  const art: Box = portrait
    ? {
        x: pad,
        y: top + (bottom - top) * 0.55,
        w: W - pad * 2,
        h: (bottom - top) * 0.45,
      }
    : { x: W * 0.58, y: top, w: W * 0.42 - pad, h: bottom - top };

  return {
    seconds,
    draw(ctx, time) {
      const index = Math.min(
        scenes.length - 1,
        starts.findIndex(
          (s, i) => time < (starts[i + 1] ?? Infinity) && time >= s,
        ),
      );
      const scene = scenes[Math.max(0, index)]!;
      const t = time - starts[Math.max(0, index)]!;
      const c = palette[scene.tone];
      ctx.fillStyle = c.bg;
      ctx.fillRect(0, 0, W, H);
      const gap = unit * 0.08;
      const segment = (W - pad * 2 - gap * (scenes.length - 1)) / scenes.length;
      scenes.forEach((_, i) => {
        const x = pad + i * (segment + gap);
        roundRect(ctx, x, pad * 0.8, segment, unit * 0.06, 3, c.line);
        const done = i < index ? 1 : i === index ? clamp(t / scene.seconds) : 0;
        if (done)
          roundRect(ctx, x, pad * 0.8, segment * done, unit * 0.06, 3, c.fg);
      });
      lines(ctx, [scene.label], pad, pad * 1.25, unit * 0.3, 1, c.fg);
      setFont(ctx, unit * 0.3, 800);
      ctx.textAlign = "right";
      ctx.fillText("Yearmark", W - pad, pad * 1.25 + unit * 0.3);
      ctx.textAlign = "left";
      const note = fit(
        ctx,
        scene.note,
        450,
        unit * 0.24,
        unit * 0.2,
        W - pad * 2,
        2,
      );
      lines(ctx, note.lines, pad, H - pad * 1.6, note.size, 1.3, c.muted, 450);
      const enter = ease(t / 0.45);
      ctx.save();
      ctx.globalAlpha = enter;
      ctx.translate((1 - enter) * W * 0.05, 0);
      scene.draw({ ctx, W, H, unit, text, art, t, c });
      ctx.restore();
    },
  };
}
