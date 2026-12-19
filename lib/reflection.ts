import { z } from "zod";

export const requestSchema = z
  .object({
    year: z.number().int().min(1900).max(2100),
    entries: z
      .array(z.string().trim().min(1).max(4000))
      .min(1)
      .max(200)
      .refine((rows) => rows.join("").length <= 24000),
    task: z.enum(["reflect", "question", "publish"]),
    question: z.string().trim().max(700).optional(),
  })
  .refine((input) => input.task !== "question" || !!input.question);
export type ReflectionRequest = z.infer<typeof requestSchema>;

const passage = z.object({
  heading: z.string().trim().min(1).max(100),
  body: z.string().trim().min(1).max(1200),
  refs: z.array(z.number().int().positive()).min(1).max(10),
});
const result = z.object({
  title: z.string().trim().min(1).max(120),
  sections: z.array(passage).max(6),
  actions: z.array(passage).max(3),
  uncertainty: z.string().trim().max(800),
});
export type Reflection = z.infer<typeof result>;
// Story responses carry a server signature that the publish route verifies.
export type Draft = Reflection & { signature?: string };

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
  for (const item of [...value.sections, ...value.actions]) {
    if (item.refs.some((n) => n > input.entries.length))
      throw new Error("Unknown source");
  }
  return value;
}
