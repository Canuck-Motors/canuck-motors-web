// Run with Node 24: node --test tests/warranty.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  deliveryDay,
  installationError,
  openWindow,
  week,
  actions,
} from "../lib/warranty-model.ts";
import { screenScore } from "../lib/warranty-screen.ts";

test("registration is open for exactly 168 hours, including across DST", () => {
  const start = Date.parse("2026-03-07T11:30:00-05:00");
  assert.equal(week, 604800000);
  assert.equal(openWindow(start, start - 1), false);
  assert.equal(openWindow(start, start), true);
  assert.equal(openWindow(start, start + week - 1), true);
  assert.equal(openWindow(start, start + week), false);
  assert.equal(openWindow(NaN, start), false);
});
test("fail closed on missing scores, errors and flagged frames", () => {
  const frame = (n) => ({ type: { ai_generated: n } });
  const response = (...scores) => ({
    status: "success",
    data: { frames: scores.map(frame) },
  });
  assert.equal(screenScore({ status: "success", ...frame(0.05) }, false), 0.05);
  assert.equal(screenScore(response(0.1, 0.2), true), 0.2);
  for (const bad of [
    response(),
    response(0.1, 0.5),
    response(0.1, null),
    response(-1),
    response(0.2, NaN),
    response("0.2"),
    { status: "failure" },
  ])
    assert.throws(() => screenScore(bad, true));
  assert.throws(() =>
    screenScore({ status: "success", ...frame(0.85) }, false),
  );
});
test("inspection never rejects or skips receiving the part", () => {
  assert.deepEqual(Object.keys(actions.submitted), ["approved", "inspection"]);
  assert.deepEqual(Object.keys(actions.inspection), ["received"]);
  assert.deepEqual(Object.keys(actions.received), ["approved"]);
  assert.deepEqual(Object.keys(actions.approved), ["shipped"]);
});

test("only a scored AI detection asks for an original recording", () => {
  assert.throws(
    () =>
      screenScore(
        {
          status: "success",
          data: { frames: [{ type: { ai_generated: 0.95 } }] },
        },
        true,
      ),
    /video may be AI-generated/,
  );
  assert.throws(
    () => screenScore({ status: "success", data: { frames: [] } }, true),
    /couldn’t check your video/,
  );
  assert.throws(
    () =>
      screenScore({ status: "success", type: { ai_generated: 0.9 } }, false),
    /photo may be AI-generated/,
  );
});
test("provider failures do not accuse a customer of using AI", async (t) => {
  const { screen } = await import("../lib/warranty-screen.ts");
  const file = new File(["mock"], "camera.mp4", { type: "video/mp4" });
  t.mock.method(
    globalThis,
    "fetch",
    async () => new Response("Unavailable", { status: 503 }),
  );
  await assert.rejects(screen(file, true), /couldn’t check your video/);
});

test("installation is allowed from the Vancouver delivery day through today", (t) => {
  t.mock.method(Date, "now", () => Date.parse("2026-12-31T01:00:00Z"));
  const delivered = Date.parse("2026-12-29T01:02:06Z");
  assert.equal(deliveryDay(delivered), "2026-12-28");
  assert.match(installationError("2026-12-27", delivered), /earlier/);
  assert.equal(installationError("2026-12-28", delivered), "");
  assert.equal(installationError("2026-12-30", delivered), "");
  assert.match(installationError("2026-12-31", delivered), /future/);
  assert.ok(installationError("2026-12-28", NaN));
});
test("a flagged frame is reported even when another frame lacks a score", () => {
  assert.throws(
    () =>
      screenScore(
        {
          status: "success",
          data: { frames: [{}, { type: { ai_generated: 0.8 } }] },
        },
        true,
      ),
    /AI-generated/,
  );
});
test("provider 3701 is actionable without a false AI verdict", async (t) => {
  const { screen } = await import("../lib/warranty-screen.ts");
  t.mock.method(globalThis, "fetch", async () =>
    Response.json(
      { status: "failure", error: { code: 3701 } },
      { status: 400 },
    ),
  );
  await assert.rejects(
    screen(new File(["clip"], "sample.mp4", { type: "video/mp4" }), true),
    (err) =>
      err.message.includes("6 MB") && !err.message.includes("AI-generated"),
  );
});

test("a 6 MB upload is reconstructed exactly, oversized tails are rejected", async () => {
  const { sealTail, joinVideo } = await import("../lib/warranty-parts.ts");
  const head = new File([Buffer.alloc(4000000, 42)], "part.mov", {
    type: "video/quicktime",
  });
  const tail = Buffer.alloc(2000000, 99);
  const sealed = sealTail(tail);
  const video = joinVideo(head, sealed.bytes, sealed.key);
  assert.equal(video.size, 6000000);
  assert.equal(video.type, head.type);
  assert.deepEqual(
    Buffer.from(await video.arrayBuffer()),
    Buffer.concat([Buffer.alloc(4000000, 42), tail]),
  );
  assert.throws(() => sealTail(Buffer.alloc(2000001)));
});

test("3701 retry needs a verdict and still blocks AI video", async (t) => {
  const { screen } = await import("../lib/warranty-screen.ts");
  const intervals = [];
  t.mock.method(globalThis, "fetch", async (url, { body }) => {
    intervals.push(body.get("interval"));
    if (intervals.length === 1)
      return Response.json({ error: { code: 3701 } }, { status: 400 });
    return Response.json({
      status: "success",
      data: { frames: [{ type: { ai_generated: 0.93 } }] },
    });
  });
  await assert.rejects(
    screen(new File(["video"], "clip.mp4", { type: "video/mp4" }), true),
    /AI-generated/,
  );
  assert.deepEqual(intervals, ["0.5", null]);
});
