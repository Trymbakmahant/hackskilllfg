import "server-only";
import { z } from "zod";

const settings = z.object({
  AZURE_OPENAI_BASE_URL: z
    .string()
    .regex(
      /^https:\/\/[a-z0-9-]+\.(services\.ai\.azure\.com|openai\.azure\.com)\/openai\/v1\/?$/i,
    ),
  AZURE_CHAT_MODEL: z.string().trim().min(1),
  AZURE_API_KEY: z.string().trim().min(1),
});

const completion = z.object({
  choices: z
    .array(
      z.object({
        finish_reason: z.literal("stop"),
        message: z.object({ content: z.string().trim().min(1) }),
      }),
    )
    .nonempty(),
});

// Thin server-only adapter: settings are validated per call and only a complete ("stop") answer is accepted.
export async function generateText(instructions: string, input: string) {
  const config = settings.safeParse(process.env);
  if (!config.success) {
    throw new Error(
      `Missing or invalid Azure settings: ${config.error.issues.map((issue) => issue.path.join(".")).join(", ")}`,
    );
  }
  const { AZURE_OPENAI_BASE_URL, AZURE_API_KEY, AZURE_CHAT_MODEL } =
    config.data;
  const endpoint = `${AZURE_OPENAI_BASE_URL.replace(/\/$/, "")}/chat/completions`;
  const response = await fetch(endpoint, {
    method: "POST",
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(40000),
    headers: {
      Authorization: `Bearer ${AZURE_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: AZURE_CHAT_MODEL,
      messages: [
        { role: "system", content: instructions },
        { role: "user", content: input },
      ],
      // Reasoning deployments spend part of this budget before answering.
      max_completion_tokens: 8000,
    }),
  });
  if (!response.ok)
    throw new Error(`Azure request failed (HTTP ${response.status}).`);
  const result = completion.safeParse(await response.json().catch(() => null));
  const text = result.success && result.data.choices[0]?.message.content;
  if (!text) throw new Error("Azure returned an invalid or incomplete answer.");
  return text;
}
