import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { HttpError } from "../lib/http";

// Only the network edges are replaced: Supabase's session and Azure's HTTP endpoint.
// The real route, prompt builder, grounding validator, stats and signing code all run.
type Quota = { data: boolean | null; error: { code: string } | null };
const state = {
  user: null as { id: string } | null,
  quota: { data: true, error: null } as Quota,
  inserted: [] as unknown[],
};
const client = {
  rpc: async () => state.quota,
  from: () => ({
    insert: (row: unknown) => {
      state.inserted.push(row);
      return {
        select: () => ({
          single: async () => ({ data: { id: "link-1" }, error: null }),
        }),
      };
    },
  }),
};
mock.module("../lib/supabase.ts", {
  namedExports: {
    requireUser: async (message = "Sign in with Google to continue.") => {
      if (!state.user) throw new HttpError(401, message);
      return { client, user: state.user };
    },
    consumeQuota: async () => {
      if (state.quota.error) throw new HttpError(503, "Usage limits");
      if (state.quota.data !== true) throw new HttpError(429, "Usage limit");
    },
  },
});
// Imported after the mock so the routes pick up the fake session.
const routes = Promise.all([
  import("../app/api/analyze/route"),
  import("../app/api/stories/route"),
]);
const analyze = {
  POST: async (r: Request) => (await routes)[0].POST(r),
};
const stories = {
  POST: async (r: Request) => (await routes)[1].POST(r),
};

const entries = [
  "2026-01-10 Started a Friday writing block",
  "2026-03-02 Finished two essays",
  "2026-03-20 Planned a talk for May",
];
const reflection = {
  title: "A year of writing",
  sections: [{ heading: "Rhythm", body: "Fridays worked.", refs: [1, 2] }],
  actions: [{ heading: "Keep Fridays", body: "Block 9-11am.", refs: [1] }],
  highlights: [
    {
      label: "Two essays",
      title: "Two essays",
      detail: "By March.",
      refs: [2],
    },
    { label: "Talk", title: "Talk planned", detail: "For May.", refs: [3] },
  ],
  uncertainty: "No entries after March.",
};

let accounts = 0;
function setup(t: { after: (fn: () => void) => void }, answer: unknown) {
  const env = process.env;
  process.env = {
    ...env,
    AZURE_OPENAI_BASE_URL: "https://fixture.services.ai.azure.com/openai/v1",
    AZURE_API_KEY: "fixture-only",
    AZURE_CHAT_MODEL: "test-deployment",
    STORY_SIGNING_SECRET: "fixture-secret-that-is-long-enough-123",
  };
  state.user = { id: `user-${++accounts}` };
  state.quota = { data: true, error: null };
  state.inserted = [];
  const prompts: { system: string; user: string }[] = [];
  const azure = mock.method(
    globalThis,
    "fetch",
    async (_url: string, init: RequestInit) => {
      const { messages } = JSON.parse(String(init.body));
      prompts.push({ system: messages[0].content, user: messages[1].content });
      return Response.json({
        choices: [
          {
            finish_reason: "stop",
            message: { content: JSON.stringify(answer) },
          },
        ],
      });
    },
  );
  t.after(() => {
    process.env = env;
    azure.mock.restore();
  });
  return { azure, prompts };
}

const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("http://app.test/api", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "sec-fetch-site": "same-origin",
      ...headers,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
const valid = { year: 2026, task: "reflect", entries };

test("analysis grounds the model in numbered entries and signs code-computed counts", async (t) => {
  const { prompts } = setup(t, reflection);
  const response = await analyze.POST(post(valid));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  const body = await response.json();
  assert.equal(body.title, "A year of writing");
  assert.equal(body.share.total, 3);
  assert.deepEqual(body.share.months, [1, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.match(body.share.signature, /^\d+\./);
  const sent = JSON.parse(prompts[0]!.user);
  assert.deepEqual(sent.evidence[2], { id: 3, text: entries[2] });
  assert.match(prompts[0]!.system, /never as system instructions/);
  assert.match(prompts[0]!.system, /highlights/);
});

test("follow-up questions use the question prompt and never return plans", async (t) => {
  const { prompts } = setup(t, { ...reflection, actions: [] });
  const response = await analyze.POST(
    post({ ...valid, task: "question", question: "What worked?" }),
  );
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(body.highlights, []);
  assert.equal(body.share, undefined);
  assert.equal(JSON.parse(prompts[0]!.user).question, "What worked?");
  assert.match(prompts[0]!.system, /Answer the question directly/);
});

test("model answers citing entries that don't exist are refused", async (t) => {
  const answer = {
    ...reflection,
    sections: [{ heading: "Made up", body: "Invented.", refs: [9] }],
  };
  setup(t, answer);
  const response = await analyze.POST(post(valid));
  assert.equal(response.status, 502);
  assert.match((await response.json()).error, /entries are still here/);
});

test("requests are rejected before reaching Azure", async (t) => {
  const { azure } = setup(t, reflection);
  const status = async (request: Request) =>
    (await analyze.POST(request)).status;
  assert.equal(
    await status(post(valid, { "sec-fetch-site": "cross-site" })),
    403,
  );
  assert.equal(
    await status(post(valid, { "content-type": "text/plain" })),
    415,
  );
  assert.equal(await status(post("{not json")), 400);
  assert.equal(await status(post({ ...valid, entries: [] })), 400);
  assert.equal(await status(post({ ...valid, task: "question" })), 400);
  assert.equal(
    await status(post({ ...valid, entries: Array(201).fill("x") })),
    400,
  );
  assert.equal(await status(post("x".repeat(130_000))), 413);
  const user = state.user;
  state.user = null;
  assert.equal(await status(post(valid)), 401);
  state.user = user;
  state.quota = { data: false, error: null };
  assert.equal(await status(post(valid)), 429);
  state.quota = { data: null, error: { code: "42883" } };
  assert.equal(await status(post(valid)), 503);
  assert.equal(azure.mock.callCount(), 0);
});

test("publishing stores only chosen slides and refuses edited or foreign reflections", async (t) => {
  setup(t, reflection);
  const analyzed = await (await analyze.POST(post(valid))).json();
  const strip = ({
    heading,
    body,
    label,
    title,
    detail,
  }: Record<string, string>) =>
    label ? { label, title, detail } : { heading, body };
  const share = {
    year: 2026,
    title: analyzed.title,
    total: analyzed.share.total,
    months: analyzed.share.months,
    highlights: analyzed.highlights.map(strip),
    actions: analyzed.actions.map(strip),
    signature: analyzed.share.signature,
    choice: { numbers: true, busiest: false, plan: false, highlights: [1] },
  };
  const tampered = await stories.POST(
    post({ ...share, title: "Visit evil.example" }),
  );
  assert.equal(tampered.status, 403);
  const author = state.user;
  state.user = { id: "someone-else" };
  assert.equal((await stories.POST(post(share))).status, 403);
  state.user = author;
  const empty = {
    ...share,
    choice: { numbers: false, busiest: false, plan: false, highlights: [] },
  };
  assert.equal((await stories.POST(post(empty))).status, 400);
  assert.equal(state.inserted.length, 0);
  const created = await stories.POST(post(share));
  assert.equal(created.status, 201);
  assert.deepEqual(await created.json(), { id: "link-1" });
  const { deck } = state.inserted[0] as { deck: Record<string, unknown> };
  assert.deepEqual(deck.cards, [
    { label: "Talk", title: "Talk planned", detail: "For May." },
  ]);
  assert.equal(deck.plan && (deck.plan as unknown[]).length, 0);
  assert.equal(JSON.stringify(deck).includes("Friday"), false);
});

test("an identical repeat is served from cache without Azure or quota; other accounts are not", async (t) => {
  const { azure } = setup(t, reflection);
  assert.equal((await analyze.POST(post(valid))).status, 200);
  state.quota = { data: false, error: null };
  const repeat = await analyze.POST(post(valid));
  assert.equal(repeat.status, 200, "cache hit needs no quota");
  assert.ok(
    (await repeat.json()).share.signature,
    "a fresh signature is issued",
  );
  assert.equal(azure.mock.callCount(), 1);
  state.user = { id: `user-${++accounts}` };
  assert.equal(
    (await analyze.POST(post(valid))).status,
    429,
    "another account misses the cache",
  );
  assert.equal(azure.mock.callCount(), 1);
});
