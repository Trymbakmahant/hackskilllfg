import assert from "node:assert/strict";
import test from "node:test";
import { assertSameOrigin, readJson } from "../lib/http";
import { signStory, verifyStory } from "../lib/story-signature";

test("story signatures reject edits, other accounts and expired drafts", (t) => {
  const prior = process.env.STORY_SIGNING_SECRET;
  process.env.STORY_SIGNING_SECRET = "fixture-secret-that-is-long-enough-123";
  t.after(() => {
    if (prior === undefined) delete process.env.STORY_SIGNING_SECRET;
    else process.env.STORY_SIGNING_SECRET = prior;
  });
  const story = {
    userId: "a",
    year: 2026,
    title: "My year",
    body: "Wrote essays.",
  };
  const signature = signStory(story, 1_000_000);
  assert.equal(verifyStory(signature, story, 1_000_000), true);
  assert.equal(
    verifyStory(
      signature,
      { ...story, body: "Buy crypto at evil.example" },
      1_000_000,
    ),
    false,
  );
  assert.equal(
    verifyStory(signature, { ...story, userId: "b" }, 1_000_000),
    false,
  );
  assert.equal(verifyStory(signature, story, 1_000_000 + 25 * 3600_000), false);
  assert.equal(verifyStory("garbage", story), false);
});

test("JSON bodies stop at the limit even without Content-Length", async () => {
  const stream = new ReadableStream({
    start(controller) {
      for (let i = 0; i < 20; i++)
        controller.enqueue(new TextEncoder().encode("x".repeat(1000)));
      controller.close();
    },
  });
  const request = new Request("http://app.test/api", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: stream,
    duplex: "half",
  } as RequestInit);
  await assert.rejects(readJson(request, 5000), { status: 413 });
  const ok = new Request("http://app.test/api", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: '{"a":1}',
  });
  assert.deepEqual(await readJson(ok, 5000), { a: 1 });
});

test("cross-site and foreign-origin requests are rejected", () => {
  const make = (headers: Record<string, string>) =>
    new Request("http://app.test/api", { method: "POST", headers });
  assert.throws(
    () => assertSameOrigin(make({ "sec-fetch-site": "same-site" })),
    { status: 403 },
  );
  assert.throws(
    () => assertSameOrigin(make({ "sec-fetch-site": "cross-site" })),
    { status: 403 },
  );
  assert.throws(
    () =>
      assertSameOrigin(
        make({ origin: "https://evil.example", host: "app.test" }),
      ),
    {
      status: 403,
    },
  );
  assert.doesNotThrow(() =>
    assertSameOrigin(make({ "sec-fetch-site": "same-origin" })),
  );
  assert.doesNotThrow(() =>
    assertSameOrigin(make({ origin: "http://app.test", host: "app.test" })),
  );
});
