import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright-core";

const origin = process.env.BASE_URL ?? "http://localhost:3000";

test("signed-out clients cannot analyze, import events or manage public links", async () => {
  for (const [path, method] of [
    ["calendar", "POST"],
    ["analyze", "POST"],
    ["stories", "GET"],
    ["stories", "POST"],
    ["stories", "DELETE"],
  ]) {
    const response = await fetch(`${origin}/api/${path}`, {
      method,
      headers: { "Content-Type": "application/json" },
    });
    assert.equal(response.status, 401, path);
  }
});

test("calendar bulk selection respects filters and imports only checked events", async (t) => {
  const browser = await chromium.launch({ channel: "chrome" });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(6000);
  await page.route("**/api/account", (route) =>
    route.fulfill({
      json: { account: { id: "fixture", email: "example@example.org" } },
    }),
  );
  await page.route("**/api/calendar", (route) =>
    route.fulfill({
      json: {
        entries: [
          { source: "Google Calendar", text: "Conference" },
          { source: "Google Calendar", text: "Personal appointment" },
        ],
      },
    }),
  );
  await page.goto(origin, { waitUntil: "networkidle" });
  await page.getByText("Google Calendar", { exact: true }).click();
  const select = page.getByRole("button", { name: "Select all", exact: true });
  const deselect = page.getByRole("button", { name: "Deselect all" });
  const filter = page.getByRole("searchbox");
  await select.click();
  assert.equal(await page.getByRole("checkbox", { checked: true }).count(), 2);
  await deselect.click();
  assert.equal(await page.getByRole("checkbox", { checked: true }).count(), 0);
  await select.click();
  await filter.fill("Personal");
  await deselect.click();
  await filter.clear();
  assert.equal(
    await page.getByRole("checkbox", { name: "Conference" }).isChecked(),
    true,
  );
  await page.getByText("Add 1 selected").click();
  await page.getByText("Review 1 imported entries").click();
  const entries = await page.locator(".imported").innerText();
  assert.match(entries, /Conference/);
  assert.doesNotMatch(entries, /Personal appointment/);
});

test("review a CSV, challenge it, verify evidence and exclude private records", async (t) => {
  const browser = await chromium.launch({ channel: "chrome" });
  t.after(() => browser.close());
  const page = await browser.newPage({
    reducedMotion: "reduce",
    viewport: { width: 390, height: 844 },
  });
  page.setDefaultTimeout(6000);
  await page.route("**/api/account", (route) =>
    route.fulfill({
      json: { account: { id: "fixture", email: "example@example.org" } },
    }),
  );
  let snapshot;
  await page.route("**/api/stories", (route) => {
    snapshot = route.request().postDataJSON();
    return route.fulfill({
      json: { id: "4b71a22e-9dca-4003-8747-c9294a2f4707" },
    });
  });
  const requests = [];
  await page.route("**/api/analyze", async (route) => {
    const input = route.request().postDataJSON();
    requests.push(input);
    const section = {
      heading: "Timeline",
      body: "Review the release.",
      refs: [1],
    };
    await route.fulfill({
      json: {
        title: input.task,
        sections: [section],
        actions: input.task === "reflect" ? [section] : [],
        highlights:
          input.task === "reflect"
            ? [
                {
                  label: "Release season",
                  title: "Shipped in May",
                  detail: "A May release.",
                  refs: [2],
                },
                {
                  label: "Writing",
                  title: "Kept writing",
                  detail: "Notes all year.",
                  refs: [1],
                },
              ]
            : [],
        uncertainty: "Only two entries.",
        ...(input.task === "reflect" && {
          share: {
            total: 2,
            months: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
            signature: "fixture-signature",
          },
        }),
      },
    });
  });
  await page.goto(process.env.BASE_URL ?? "http://localhost:3000", {
    waitUntil: "networkidle",
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  await button("Upload files").click();
  await button("Try an example").click();
  assert.match(await page.getByRole("textbox").inputValue(), /writing/);
  await page.getByRole("textbox").fill("private data");
  await page.locator("input[type=file]").setInputFiles({
    name: "work.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Month,Event\nMay,Release"),
  });
  await page.getByText("Review 1 imported entries").waitFor();
  await button("Reflect on my year").click();
  // The recap deck opens over the reflection; walk it, then return to the details.
  const deck = page.locator("dialog.deck");
  await deck.waitFor();
  assert.match(await deck.innerText(), /entries reviewed|2026/);
  await page.keyboard.press("ArrowRight");
  await page.getByText("entries reviewed").waitFor();
  await button("Back").click();
  await page.keyboard.press("Escape");
  await deck.waitFor({ state: "detached" });
  await page.locator("summary").first().click();
  assert.match(
    await page.locator("blockquote").first().innerText(),
    /private data/,
  );
  await page.getByRole("textbox").fill("When was the release?");
  await button("Ask a question").click();
  await page.locator(".prompt article").waitFor();
  assert.equal(requests[1].question, "When was the release?");
  await page.getByRole("textbox").fill("It was a beta.");
  await button("Apply as correction").click();
  await deck.waitFor();
  await button("Close recap").click();
  await button("Edit 3 entries").waitFor();
  assert.equal(requests[2].entries.at(-1), "Correction: It was a beta.");
  await button("Next year").click();
  await page.getByText("Experiments for", { exact: false }).waitFor();
  // Sharing uses highlight buttons; entries are never re-selected or sent.
  await button("Share video").click();
  const create = button("Create share link");
  assert.equal(await create.isDisabled(), true);
  await page.getByRole("button", { name: "Release season" }).click();
  await page.getByRole("button", { name: /^Busiest: May$/ }).click();
  await button("Preview video").click();
  // Cover, busiest month, then the chosen highlight, then the summary.
  assert.equal(await deck.locator(".deck-progress button").count(), 4);
  await page.keyboard.press("ArrowRight");
  await deck.getByText("Busiest documented month").waitFor();
  await page.keyboard.press("ArrowRight");
  await deck.getByText("Shipped in May").waitFor();
  await page.keyboard.press("Escape");
  await deck.waitFor({ state: "detached" });
  assert.equal(snapshot, undefined);
  await create.click();
  await page.getByText("Copy link").waitFor();
  assert.deepEqual(snapshot.choice, {
    numbers: false,
    busiest: true,
    plan: false,
    highlights: [0],
  });
  assert.equal(snapshot.signature, "fixture-signature");
  assert.doesNotMatch(JSON.stringify(snapshot), /private data|Month: May/);
  await page.getByRole("button", { name: "Writing" }).click();
  assert.equal(await page.getByText("Copy link").count(), 0);
});

test("the recap deck counts months from the records and hands off to sharing", async (t) => {
  const browser = await chromium.launch({ channel: "chrome" });
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: "reduce" });
  page.setDefaultTimeout(6000);
  await page.route("**/api/account", (route) =>
    route.fulfill({
      json: { account: { id: "fixture", email: "example@example.org" } },
    }),
  );
  const section = {
    heading: "Steady spring",
    body: "Work clustered in spring.",
    refs: [1, 2],
  };
  await page.route("**/api/analyze", (route) =>
    route.fulfill({
      json: {
        title: "A spring year",
        sections: [section],
        actions: [],
        highlights: [],
        uncertainty: "",
        share: {
          total: 4,
          months: [0, 0, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0],
          signature: "s",
        },
      },
    }),
  );
  await page.goto(origin, { waitUntil: "networkidle" });
  await page
    .getByRole("combobox", { name: "Review year" })
    .selectOption("2026");
  await page
    .getByRole("textbox")
    .fill(
      "2026-03-02 · Kickoff\n2026-03-20 · Review\nApril 9 — shipped\nUndated idea",
    );
  await page.getByRole("button", { name: /Reflect on my year/ }).click();
  const deck = page.locator("dialog.deck");
  const next = () => page.keyboard.press("ArrowRight");
  await deck.getByText("A spring year").waitFor();
  await next();
  assert.match(await deck.innerText(), /4\s*entries reviewed/);
  assert.match(await deck.innerText(), /1 entries had no recognisable date/);
  await next();
  assert.match(await deck.innerText(), /2\s*with records\s*10\s*without/);
  await next();
  assert.match(await deck.innerText(), /March\s*2 entries/);
  await next();
  assert.match(await deck.innerText(), /Steady spring/);
  await next();
  await page.getByRole("button", { name: "Share as video" }).click();
  await deck.waitFor({ state: "detached" });
  await page.getByText("Make your recap video").waitFor();
});

test("the recap plays like a video: slides advance on their own and pause", async (t) => {
  const browser = await chromium.launch({ channel: "chrome" });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(8000);
  await page.route("**/api/account", (route) =>
    route.fulfill({
      json: { account: { id: "fixture", email: "example@example.org" } },
    }),
  );
  await page.route("**/api/analyze", (route) =>
    route.fulfill({
      json: {
        title: "Auto year",
        sections: [],
        actions: [],
        highlights: [],
        uncertainty: "Sparse.",
      },
    }),
  );
  await page.goto(origin, { waitUntil: "networkidle" });
  await page.getByRole("textbox").fill("2026-03-02 · Kickoff");
  await page.getByRole("button", { name: /Reflect on my year/ }).click();
  const label = page.locator("dialog.deck .deck-label");
  await label.filter({ hasText: "Yearmark" }).waitFor();
  await label.filter({ hasText: "in records" }).waitFor({ timeout: 8000 });
  await page.getByRole("button", { name: "Pause" }).click();
  const paused = await label.innerText();
  await page.waitForTimeout(6000);
  assert.equal(await label.innerText(), paused);
});

test("Download video saves a real MP4 of the chosen highlights", async (t) => {
  const browser = await chromium.launch({ channel: "chrome" });
  t.after(() => browser.close());
  const context = await browser.newContext({ acceptDownloads: true });
  const page = await context.newPage({ reducedMotion: "reduce" });
  page.setDefaultTimeout(8000);
  await page.route("**/api/account", (route) =>
    route.fulfill({
      json: { account: { id: "fixture", email: "example@example.org" } },
    }),
  );
  await page.route("**/api/analyze", (route) =>
    route.fulfill({
      json: {
        title: "Short year",
        sections: [],
        actions: [],
        highlights: [
          {
            label: "Launch",
            title: "Shipped in March",
            detail: "One release.",
            refs: [1],
          },
        ],
        uncertainty: "Sparse.",
        share: {
          total: 1,
          months: [0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
          signature: "s",
        },
      },
    }),
  );
  await page.goto(origin, { waitUntil: "networkidle" });
  await page.getByRole("textbox").fill("2026-03-02 · Kickoff");
  await page.getByRole("button", { name: /Reflect on my year/ }).click();
  await page.getByRole("button", { name: "Close recap" }).click();
  await page.getByRole("button", { name: "Share video", exact: true }).click();
  const download = page.getByRole("button", { name: "Download video" });
  assert.equal(await download.isDisabled(), true);
  await page.getByRole("button", { name: "Launch" }).click();
  await page.getByRole("button", { name: "Landscape 16:9" }).click();
  const [file] = await Promise.all([
    page.waitForEvent("download", { timeout: 120000 }),
    download.click(),
  ]);
  assert.equal(file.suggestedFilename(), "yearmark-2026-landscape.mp4");
  const bytes = await new Promise((resolve, reject) => {
    file.createReadStream().then((stream) => {
      const chunks = [];
      stream
        .on("data", (c) => chunks.push(c))
        .on("end", () => resolve(Buffer.concat(chunks)))
        .on("error", reject);
    }, reject);
  });
  assert.equal(bytes.subarray(4, 8).toString(), "ftyp");
  assert.ok(bytes.length > 50_000, `video is ${bytes.length} bytes`);
});

test("the dashboard is only served to signed-in users", async () => {
  const response = await fetch(`${origin}/dashboard`, { redirect: "manual" });
  assert.equal(response.status, 307);
  assert.equal(new URL(response.headers.get("location"), origin).pathname, "/");
});

test("My links lists published recaps and revokes one after confirmation", async (t) => {
  const browser = await chromium.launch({ channel: "chrome" });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(6000);
  await page.route("**/api/account", (route) =>
    route.fulfill({
      json: { account: { id: "fixture", email: "example@example.org" } },
    }),
  );
  let links = [
    {
      id: "11111111-1111-4111-8111-111111111111",
      year: 2026,
      title: "Writing year",
      created_at: "2026-12-01T10:00:00Z",
    },
    {
      id: "22222222-2222-4222-8222-222222222222",
      year: 2025,
      title: "Running year",
      created_at: "2025-12-20T10:00:00Z",
    },
  ];
  const deleted = [];
  await page.route("**/api/stories**", (route) => {
    const request = route.request();
    if (request.method() === "DELETE") {
      const id = new URL(request.url()).searchParams.get("id");
      deleted.push(id);
      links = links.filter((l) => l.id !== id);
      return route.fulfill({ json: { ok: true } });
    }
    return route.fulfill({ json: links });
  });
  page.on("dialog", (dialog) => dialog.accept());
  await page.goto(origin, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "My links" }).click();
  const list = page.locator("dialog .links-list");
  await list.getByRole("heading", { name: "Writing year" }).waitFor();
  assert.equal(await list.locator("li").count(), 2);
  await list
    .locator("li", { hasText: "Running year" })
    .getByRole("button", { name: "Revoke link" })
    .click();
  await page.getByText("1 live link.").waitFor({ state: "attached" });
  assert.deepEqual(deleted, ["22222222-2222-4222-8222-222222222222"]);
  assert.equal(await list.locator("li").count(), 1);
  assert.equal(
    await page.getByRole("link", { name: "Dashboard" }).getAttribute("href"),
    "/dashboard",
  );
});

test("axe finds no WCAG 2.2 AA violations on the main screens", async (t) => {
  const { createRequire } = await import("node:module");
  const axe = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
  const browser = await chromium.launch({ channel: "chrome" });
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: "reduce" });
  page.setDefaultTimeout(8000);
  await page.route("**/api/account", (route) =>
    route.fulfill({
      json: { account: { id: "fixture", email: "example@example.org" } },
    }),
  );
  await page.route("**/api/stories**", (route) => route.fulfill({ json: [] }));
  await page.route("**/api/analyze", (route) =>
    route.fulfill({
      json: {
        title: "Builder year",
        sections: [
          { heading: "A rhythm", body: "Programs repeat.", refs: [1] },
        ],
        actions: [
          {
            heading: "Log outcomes",
            body: "Two lines after each finale.",
            refs: [1],
          },
        ],
        highlights: [
          {
            label: "Hackathons",
            title: "Three programs",
            detail: "Planned.",
            refs: [1],
          },
        ],
        uncertainty: "Scheduled only.",
        share: {
          total: 2,
          months: [1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
          signature: "s",
        },
      },
    }),
  );
  const audit = async (screen) => {
    await page.addScriptTag({ path: axe });
    const violations = await page.evaluate(async () =>
      (
        await window.axe.run(document, {
          runOnly: {
            type: "tag",
            values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"],
          },
        })
      ).violations.map(
        (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`,
      ),
    );
    assert.deepEqual(violations, [], screen);
  };
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.goto(origin, { waitUntil: "networkidle" });
  await audit("home");
  await page
    .getByRole("textbox")
    .fill("2026-01-02 · Kickoff\n2026-03-04 · Review");
  await page.getByRole("button", { name: /Reflect on my year/ }).click();
  await page.locator("dialog.deck").waitFor();
  await audit("recap");
  await button("Close recap").click();
  await audit("reflection");
  await button("Share video").click();
  await button("Hackathons").click();
  await audit("share");
});

test("calendar exports import, and private entries are flagged to the analysis", async (t) => {
  const browser = await chromium.launch({ channel: "chrome" });
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: "reduce" });
  page.setDefaultTimeout(6000);
  await page.route("**/api/account", (route) =>
    route.fulfill({
      json: { account: { id: "fixture", email: "example@example.org" } },
    }),
  );
  let sent;
  await page.route("**/api/analyze", (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({
      json: {
        title: "Year",
        sections: [{ heading: "Mix", body: "Work and life.", refs: [1, 2, 3] }],
        actions: [],
        highlights: [],
        uncertainty: "",
        share: {
          total: 3,
          months: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0],
          signature: "s",
        },
      },
    });
  });
  await page.goto(origin, { waitUntil: "networkidle" });
  await page
    .getByRole("combobox", { name: "Review year" })
    .selectOption("2026");
  await page
    .getByRole("textbox")
    .fill("Ran a 10K\nprivate: Doctor visit in March");
  const calendar = [
    "BEGIN:VCALENDAR",
    "BEGIN:VEVENT",
    "DTSTART:20260105T062000Z",
    "SUMMARY:Train to Danapur",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "DTSTART;VALUE=DATE:20261103",
    "SUMMARY:Devcon India",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  await page.locator("input[type=file]").setInputFiles({
    name: "work.ics",
    mimeType: "text/calendar",
    buffer: Buffer.from(calendar),
  });
  await page.getByText("Review 2 imported entries").click();
  await page
    .getByRole("button", { name: /Keep work\.ics · event 1 private/ })
    .click();
  await page.getByText(/4 entries · 2 private/).waitFor();
  await page.getByRole("button", { name: /Reflect on my year/ }).click();
  await page.locator("dialog.deck").waitFor();
  assert.deepEqual(sent.entries, [
    "Ran a 10K",
    "Doctor visit in March",
    "2026-01-05 06:20 UTC · Scheduled: Train to Danapur",
    "2026-11-03 · Scheduled: Devcon India",
  ]);
  assert.deepEqual(sent.private, [2, 3]);
  await page.getByRole("button", { name: "Close recap" }).click();
  await page.getByRole("button", { name: "Share video", exact: true }).click();
  await page
    .getByText(/2 entries are marked private and never used for highlights/)
    .waitFor();
});

test("the logo goes home and Dashboard asks signed-out visitors to sign in first", async (t) => {
  const browser = await chromium.launch({ channel: "chrome" });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(6000);
  await page.route("**/api/account", (route) =>
    route.fulfill({ json: { account: null } }),
  );
  // Stop the sign-in popup before it reaches Google.
  await page
    .context()
    .route("**/auth/start", (route) => route.fulfill({ body: "sign in" }));
  await page.goto(origin, { waitUntil: "networkidle" });
  assert.equal(
    await page
      .getByRole("link", { name: "Yearmark home" })
      .getAttribute("href"),
    "/",
  );
  const popup = page.waitForEvent("popup");
  await page.getByRole("link", { name: "Dashboard" }).click();
  assert.match((await popup).url(), /\/auth\/start$/);
  assert.equal(new URL(page.url()).pathname, "/");
});

test("signing in opens the dashboard, unless that would discard an unsent draft", async (t) => {
  const browser = await chromium.launch({ channel: "chrome" });
  t.after(() => browser.close());
  for (const draft of [false, true]) {
    const page = await browser.newPage();
    page.setDefaultTimeout(6000);
    let signedIn = false;
    await page.route("**/api/account", (route) =>
      route.fulfill({
        json: {
          account: signedIn ? { id: "fixture", email: "a@example.org" } : null,
        },
      }),
    );
    await page
      .context()
      .route("**/auth/start", (route) => route.fulfill({ body: "sign in" }));
    await page.goto(origin, { waitUntil: "networkidle" });
    if (draft)
      await page.locator("#journal").fill("2026-03-01 Started a draft");
    const popup = page.waitForEvent("popup");
    await page.getByRole("button", { name: "Sign in with Google" }).click();
    await (await popup).close();
    signedIn = true;
    const visited = [];
    page.on("request", (r) => visited.push(new URL(r.url()).pathname));
    // What /auth/complete broadcasts once Google sign-in finishes.
    await page.evaluate(() => {
      const channel = new BroadcastChannel("yearmark-auth");
      channel.postMessage("connected");
      channel.close();
    });
    await page.getByRole("button", { name: "Sign out" }).waitFor();
    await page.waitForTimeout(800);
    assert.equal(visited.includes("/dashboard"), !draft);
    if (draft)
      assert.equal(
        await page.locator("#journal").inputValue(),
        "2026-03-01 Started a draft",
      );
    await page.close();
  }
});
