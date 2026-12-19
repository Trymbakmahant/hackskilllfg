import { generateText } from "../lib/ai/azure";

async function check() {
  const result = await generateText(
    "Return just the English name of the weekday, without punctuation.",
    "Which day follows Monday?",
  );
  if (result.toLowerCase() !== "tuesday") {
    throw new Error(
      "The deployment responded, but its answer did not match the smoke check.",
    );
  }
  console.log("Azure deployment returned the expected answer.");
}

check().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : "Azure smoke check failed.",
  );
  process.exitCode = 1;
});
