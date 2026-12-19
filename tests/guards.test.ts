import assert from "node:assert/strict";
import test from "node:test";
import { assertSameOrigin, readJson } from "../lib/http";
import { signShare, verifyShare } from "../lib/share-signature";

test("share signatures reject edits, added highlights, other accounts and expiry", (t) => {
  const prior = process.env.STORY_SIGNING_SECRET;
  process.env.STORY_SIGNING_SECRET = "fixture-secret-that-is-long-enough-123";
  t.after(() => {
    if (prior === undefined) delete process.env.STORY_SIGNING_SECRET;
    else process.env.STORY_SIGNING_SECRET = prior;
  });
  const share = {
    userId: "a",
    year: 2026,
    title: "My year",
    total: 3,
    months: [1, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    highlights: [
      { label: "Hackathons", title: "Three hackathons", detail: "Planned." },
    ],
    actions: [{ heading: "Ship one", body: "Pick a project." }],
  };
  const signature = signShare(share, 1_000_000);
  const at = (s: typeof share, now = 1_000_000) =>
    verifyShare(signature, s, now);
  assert.equal(at(share), true);
  assert.equal(at({ ...share, title: "Buy crypto at evil.example" }), false);
  assert.equal(
    at({
      ...share,
      highlights: [
        ...share.highlights,
        { label: "x", title: "spam", detail: "spam" },
      ],
    }),
    false,
  );
  assert.equal(
    at({ ...share, months: share.months.map((n) => n * 10) }),
    false,
  );
  assert.equal(at({ ...share, userId: "b" }), false);
  assert.equal(at(share, 1_000_000 + 25 * 3600_000), false);
  assert.equal(verifyShare("garbage", share), false);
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
    () => assertSameOrigin(make({ origin: "null", host: "app.test" })),
    {
      status: 403,
    },
  );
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

test("answer cache reuses identical requests per account, expires and stays bounded", async () => {
  const { AnswerCache } = await import("../lib/answer-cache");
  const cache = new AnswerCache<string>(2, 1000);
  const a = cache.key("alice", { entries: ["x"] });
  assert.notEqual(a, cache.key("bob", { entries: ["x"] }));
  assert.notEqual(a, cache.key("alice", { entries: ["y"] }));
  cache.set(a, "answer", 0);
  assert.equal(cache.get(a, 500), "answer");
  assert.equal(cache.get(a, 1500), undefined);
  cache.set("1", "one", 0);
  cache.set("2", "two", 0);
  cache.get("1", 0);
  cache.set("3", "three", 0);
  assert.equal(cache.get("2", 0), undefined, "least recently used is evicted");
  assert.equal(cache.get("1", 0), "one");
});
