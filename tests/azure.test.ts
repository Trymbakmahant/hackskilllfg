import assert from "node:assert/strict";
import test from "node:test";
import { generateText } from "../lib/ai/azure";

test("the Azure adapter separates instructions and input and rejects incomplete results", async (t) => {
  const env = process.env;
  t.after(() => {
    process.env = env;
  });
  process.env = {
    ...env,
    AZURE_OPENAI_BASE_URL: "https://fixture.services.ai.azure.com/openai/v1/",
    AZURE_API_KEY: "fixture-only",
    AZURE_CHAT_MODEL: "test-deployment",
  };
  let finish = "stop";
  const call = t.mock.method(
    globalThis,
    "fetch",
    async (url: string, init: RequestInit) => {
      assert.equal(
        url,
        "https://fixture.services.ai.azure.com/openai/v1/chat/completions",
      );
      const body = JSON.parse(String(init.body));
      assert.equal(body.model, "test-deployment");
      assert.deepEqual(body.messages, [
        { role: "system", content: "Summarize" },
        { role: "user", content: "A short text" },
      ]);
      return Response.json({
        choices: [{ finish_reason: finish, message: { content: " Summary " } }],
      });
    },
  );
  const run = () => generateText("Summarize", "A short text");
  assert.equal(await run(), "Summary");
  finish = "length";
  await assert.rejects(run(), /incomplete/);
  process.env.AZURE_OPENAI_BASE_URL = "https://example.org/openai/v1";
  await assert.rejects(run(), /AZURE_OPENAI_BASE_URL/);
  assert.equal(call.mock.callCount(), 2);
});
