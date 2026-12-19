import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { HttpError } from "./http";
import type { Highlight, Reflection } from "./reflection";

const lifetime = 24 * 60 * 60 * 1000;

// Everything a public link may show, bound to the account that generated it.
export type SignedShare = {
  userId: string;
  year: number;
  title: string;
  total: number;
  months: number[];
  highlights: Pick<Highlight, "label" | "title" | "detail">[];
  actions: Pick<Reflection["actions"][number], "heading" | "body">[];
};

function secret() {
  const value = process.env.STORY_SIGNING_SECRET;
  if (!value || value.length < 32)
    throw new HttpError(503, "Publishing is not configured on this server.");
  return value;
}

function digest(issued: number, share: SignedShare) {
  const canonical = [
    issued,
    share.userId,
    share.year,
    share.title,
    share.total,
    share.months,
    share.highlights.map((h) => [h.label, h.title, h.detail]),
    share.actions.map((a) => [a.heading, a.body]),
  ];
  return createHmac("sha256", secret())
    .update(JSON.stringify(canonical))
    .digest("base64url");
}

export function signShare(share: SignedShare, now = Date.now()) {
  return `${now}.${digest(now, share)}`;
}

// Constant-time HMAC check; signatures expire after 24 hours and are bound to one account.
export function verifyShare(
  signature: string,
  share: SignedShare,
  now = Date.now(),
) {
  const [issuedText, mac] = signature.split(".");
  const issued = Number(issuedText);
  if (
    !mac ||
    !Number.isSafeInteger(issued) ||
    now - issued > lifetime ||
    issued > now + 60000
  )
    return false;
  const expected = Buffer.from(digest(issued, share));
  const actual = Buffer.from(mac);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
