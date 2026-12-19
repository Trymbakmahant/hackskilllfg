import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { HttpError } from "./http";

const lifetime = 24 * 60 * 60 * 1000;
type Story = { userId: string; year: number; title: string; body: string };

function secret() {
  const value = process.env.STORY_SIGNING_SECRET;
  if (!value || value.length < 32)
    throw new HttpError(503, "Publishing is not configured on this server.");
  return value;
}

function digest(issued: number, story: Story) {
  return createHmac("sha256", secret())
    .update(
      JSON.stringify([
        issued,
        story.userId,
        story.year,
        story.title,
        story.body,
      ]),
    )
    .digest("base64url");
}

// Binds a generated story to its author so the publish route accepts only Azure output.
export function signStory(story: Story, now = Date.now()) {
  return `${now}.${digest(now, story)}`;
}

export function verifyStory(signature: string, story: Story, now = Date.now()) {
  const [issuedText, mac] = signature.split(".");
  const issued = Number(issuedText);
  if (
    !mac ||
    !Number.isSafeInteger(issued) ||
    now - issued > lifetime ||
    issued > now + 60000
  )
    return false;
  const expected = Buffer.from(digest(issued, story));
  const actual = Buffer.from(mac);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
