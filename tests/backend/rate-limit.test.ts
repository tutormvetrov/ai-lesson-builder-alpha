import test from "node:test";
import assert from "node:assert/strict";
import {
  checkRateLimit,
  clearRateLimits
} from "../../backend/src/services/rate-limit.ts";

test("checkRateLimit blocks requests after the configured threshold", () => {
  clearRateLimits();
  const now = Date.now();

  const first = checkRateLimit("teacher:1", 2, 60_000, now);
  const second = checkRateLimit("teacher:1", 2, 60_000, now + 1);
  const third = checkRateLimit("teacher:1", 2, 60_000, now + 2);

  assert.equal(first.allowed, true);
  assert.equal(second.allowed, true);
  assert.equal(third.allowed, false);
  assert.equal(third.remaining, 0);
});
