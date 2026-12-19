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
  })
  .refine((input) => input.task !== "question" || !!input.question);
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
