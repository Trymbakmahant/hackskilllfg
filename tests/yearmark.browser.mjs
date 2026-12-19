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
        uncertainty: "Only two entries.",
        ...(input.task === "publish" && { signature: "fixture-signature" }),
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
  await button("Share story").click();
  const choice = page.getByRole("checkbox", { name: /work\.csv/ });
  await choice.check();
  await button("Write story from 1 selected").click();
  await page.getByText("Download story").waitFor();
  assert.deepEqual(requests.at(-1).entries, ["Month: May | Event: Release"]);
  await button("Publish a link").click();
  assert.equal(snapshot, undefined);
  await button("Create public link").click();
  await page.getByText("Copy link").waitFor();
  assert.deepEqual(snapshot, {
    year: requests[0].year,
    title: "publish",
    body: "Review the release.",
    signature: "fixture-signature",
  });
  await choice.uncheck();
  assert.equal(await page.getByText("Download story").count(), 0);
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
        uncertainty: "",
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
  await page.getByRole("button", { name: "Share your story" }).click();
  await deck.waitFor({ state: "detached" });
  await page.getByText("What can your story include?").waitFor();
});
