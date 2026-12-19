import { z } from "zod";

// The public, versioned shape of a shared recap video. No entries or citations.
const text = (max: number) => z.string().trim().min(1).max(max);
export const deckSchema = z.strictObject({
  version: z.literal(1),
  year: z.number().int().min(1900).max(2100),
  title: text(120),
  numbers: z
    .strictObject({
      total: z.number().int().min(0).max(100000),
      months: z.array(z.number().int().min(0).max(100000)).length(12),
    })
    .nullable(),
  busiest: z.array(z.number().int().min(0).max(100000)).length(12).nullable(),
  cards: z
    .array(
      z.strictObject({ label: text(40), title: text(120), detail: text(400) }),
    )
    .max(12),
  plan: z
    .array(z.strictObject({ title: text(100), detail: text(1200) }))
    .max(3),
});
export type Deck = z.infer<typeof deckSchema>;

export const choiceSchema = z.strictObject({
  numbers: z.boolean(),
  busiest: z.boolean(),
  plan: z.boolean(),
  highlights: z.array(z.number().int().min(0).max(11)).max(12),
});
export type ShareChoice = z.infer<typeof choiceSchema>;

type Source = {
  year: number;
  title: string;
  total: number;
  months: number[];
  highlights: { label: string; title: string; detail: string }[];
  actions: { heading: string; body: string }[];
};

export function buildDeck(source: Source, choice: ShareChoice): Deck {
  const picked = [...new Set(choice.highlights)].sort((a, b) => a - b);
  return deckSchema.parse({
    version: 1,
    year: source.year,
    title: source.title,
    // Store only what the chosen slides display.
    numbers: choice.numbers
      ? { total: source.total, months: source.months }
      : null,
    busiest:
      choice.busiest && source.months.some(Boolean) ? source.months : null,
    cards: picked.flatMap((i) => {
      const h = source.highlights[i];
      return h ? [{ label: h.label, title: h.title, detail: h.detail }] : [];
    }),
    plan: choice.plan
      ? source.actions.map((a) => ({ title: a.heading, detail: a.body }))
      : [],
  });
}

export function isEmptyChoice(choice: ShareChoice) {
  return (
    !choice.numbers &&
    !choice.busiest &&
    !choice.plan &&
    !choice.highlights.length
  );
}

// Seconds a slide stays up when the recap plays on its own: longer text, longer slide.
export const readingTime = (...texts: string[]) =>
  Math.min(14000, 4500 + texts.join(" ").length * 40);
