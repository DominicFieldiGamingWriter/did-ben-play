import assert from "node:assert/strict";
import test from "node:test";
import {
  BSD_USAGE_API_FLUSH_INTERVAL_MS,
  shouldFlushBsdApiUsage
} from "../lib/bsd-usage-window.ts";

test("API usage flush interval is a few minutes", () => {
  assert.equal(BSD_USAGE_API_FLUSH_INTERVAL_MS, 5 * 60 * 1000);
});

test("first API usage sample in an isolate flushes immediately", () => {
  assert.equal(shouldFlushBsdApiUsage(0, 1_000), true);
});

test("API usage samples inside the window are held", () => {
  const lastFlushAt = 10_000;
  assert.equal(shouldFlushBsdApiUsage(lastFlushAt, lastFlushAt + BSD_USAGE_API_FLUSH_INTERVAL_MS - 1), false);
});

test("API usage samples flush again after the window", () => {
  const lastFlushAt = 10_000;
  assert.equal(shouldFlushBsdApiUsage(lastFlushAt, lastFlushAt + BSD_USAGE_API_FLUSH_INTERVAL_MS), true);
});
