import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright-core";

test("review a CSV, challenge it, verify evidence and exclude private records", async (t) => {
  const browser = await chromium.launch({ channel: "chrome" });
  t.after(() => browser.close());
  const page = await browser.newPage({
    reducedMotion: "reduce",
    viewport: { width: 390, height: 844 },
  });
  page.setDefaultTimeout(6000);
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
  await choice.uncheck();
  assert.equal(await page.getByText("Download story").count(), 0);
});
