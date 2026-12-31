import test from "node:test";
import assert from "node:assert/strict";
import { formatGst, gstError, normalizeGst, readLookup } from "../lib/gst.ts";

test("GST numbers are optional, tidied and checked for typos", () => {
  assert.equal(gstError("  "), null);
  assert.equal(normalizeGst("123456782 rt 0001"), "123456782RT0001");
  assert.equal(normalizeGst("123456782"), "123456782RT0001");
  assert.equal(formatGst("123456782RT0001"), "123456782 RT0001");
  assert.equal(gstError("123456782"), null);
  assert.match(gstError("123456783"), /typo/);
  for (const bad of ["12345", "123456782RP0001", "abc"]) assert.match(gstError(bad), /look like/);
});

test("only a clear registry answer verifies or rejects a number", () => {
  const read = (status, reason) => readLookup({ result: { status, reason } });
  assert.equal(read("VALID"), "verified");
  assert.equal(read("INVALID", "NOT_REGISTERED"), "invalid");
  assert.equal(read("INVALID", "NOT_IN_SCOPE"), "unverified");
  assert.equal(read("UNVERIFIED", "NOT_CONFIRMED_WITH_NAME"), "unverified");
  assert.equal(read("INDETERMINATE", "SOURCE_UNAVAILABLE"), "unverified");
  assert.equal(readLookup(null), "unverified");
});
