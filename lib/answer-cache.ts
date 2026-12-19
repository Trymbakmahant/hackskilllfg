import "server-only";
import { createHash } from "node:crypto";

// Bounded, time-limited memory of validated answers, keyed per account and exact request.
// Repeating an identical analysis (re-clicking, reopening an unchanged draft) skips Azure.
// Per server instance only; a miss simply calls the model again.
export class AnswerCache<T> {
  private readonly entries = new Map<string, { value: T; expires: number }>();

  constructor(
    private readonly limit = 200,
    private readonly ttlMs = 15 * 60 * 1000,
  ) {}

  key(userId: string, request: unknown) {
    return createHash("sha256")
      .update(userId)
      .update("\0")
      .update(JSON.stringify(request))
      .digest("hex");
  }

  get(key: string, now = Date.now()) {
    const hit = this.entries.get(key);
    if (!hit) return undefined;
    this.entries.delete(key);
    if (hit.expires <= now) return undefined;
    this.entries.set(key, hit);
    return hit.value;
  }

  set(key: string, value: T, now = Date.now()) {
    this.entries.delete(key);
    this.entries.set(key, { value, expires: now + this.ttlMs });
    while (this.entries.size > this.limit)
      this.entries.delete(this.entries.keys().next().value!);
  }
}
