import test from "node:test";
import assert from "node:assert/strict";
import { checkoutOrigin } from "../lib/checkout-origin.ts";

test("preview stays on the initiating Vercel host even when the public URL points to production", () => {
  const env = { VERCEL_ENV: "preview", VERCEL_URL: "build.vercel.app",
    VERCEL_BRANCH_URL: "dev.vercel.app", NEXT_PUBLIC_SITE_URL: "https://shop.example" };
  for (const host of [env.VERCEL_BRANCH_URL, env.VERCEL_URL]) {
    assert.equal(checkoutOrigin("https://" + host, env), "https://" + host);
  }
  for (const origin of [null, "https://shop.example", "https://untrusted.example"]) {
    assert.equal(checkoutOrigin(origin, env), "https://dev.vercel.app");
  }
  assert.equal(checkoutOrigin("https://dev.vercel.app", { ...env, VERCEL_ENV: "production" }), env.NEXT_PUBLIC_SITE_URL);
  assert.equal(checkoutOrigin("http://localhost:3000", {}), "http://localhost:3000");
});
