import { z } from "zod";

export const requestSchema = z
  .object({
    year: z.number().int().min(1900).max(2100),
    entries: z
      .array(z.string().trim().min(1).max(4000))
      .min(1)
      .max(200)
      .refine((rows) => rows.join("").length <= 24000),
    task: z.enum(["reflect", "question"]),
    question: z.string().trim().max(700).optional(),
    private: z.array(z.number().int().positive()).max(200).default([]),
  })
  .refine((input) => input.task !== "question" || !!input.question)
  .refine((input) => input.private.every((id) => id <= input.entries.length));
export type ReflectionRequest = z.infer<typeof requestSchema>;

const passage = z.object({
  heading: z.string().trim().min(1).max(100),
  body: z.string().trim().min(1).max(1200),
  refs: z.array(z.number().int().positive()).min(1).max(10),
});
// Shareable moments proposed by the model; the user picks which ones go public.
const highlight = z.object({
  label: z.string().trim().min(1).max(40),
  title: z.string().trim().min(1).max(120),
  detail: z.string().trim().min(1).max(400),
  refs: z.array(z.number().int().positive()).min(1).max(10),
});
const result = z.object({
  title: z.string().trim().min(1).max(120),
  sections: z.array(passage).max(6),
  actions: z.array(passage).max(3),
  highlights: z.array(highlight).max(12).default([]),
  uncertainty: z.string().trim().max(800),
});
export type Highlight = z.infer<typeof highlight>;
export type Reflection = z.infer<typeof result>;
// Reflections carry server-computed record counts and a signature for publishing.
export type Share = { total: number; months: number[]; signature: string };
export type Draft = Reflection & { share?: Share };

// Four-word runs shared with a private entry count as quoting it.
const runs = (text: string) => {
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return new Set(words.slice(3).map((_, i) => words.slice(i, i + 4).join(" ")));
};

// A shareable highlight may not cite a private entry or repeat its wording.
export function revealsPrivate(
  highlight: Pick<Highlight, "title" | "detail" | "refs">,
  input: Pick<ReflectionRequest, "entries" | "private">,
) {
  if (highlight.refs.some((ref) => input.private.includes(ref))) return true;
  const shared = runs(`${highlight.title} ${highlight.detail}`);
  return input.private.some((id) =>
    [...runs(input.entries[id - 1] ?? "")].some((run) => shared.has(run)),
  );
}

// Grounding check on model output: strict shape, no plans or highlights outside their task,
// and every citation must point at an entry that was actually submitted.
export function validateReflection(
  raw: string,
  input: ReflectionRequest,
): Reflection {
  const value = result.parse(
    JSON.parse(
      raw
        .trim()
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/, ""),
    ),
  );
  if (!value.sections.length && (!value.uncertainty || value.actions.length))
    throw new Error("Missing evidence");
  if (input.task !== "reflect" && value.actions.length)
    throw new Error("Unexpected actions");
  if (input.task !== "reflect") value.highlights = [];
  value.highlights = value.highlights.filter((h) => !revealsPrivate(h, input));
  for (const item of [
    ...value.sections,
    ...value.actions,
    ...value.highlights,
  ]) {
    if (item.refs.some((n) => n > input.entries.length))
      throw new Error("Unknown source");
  }
  return value;
}
