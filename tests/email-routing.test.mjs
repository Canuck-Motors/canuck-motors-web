import assert from "node:assert/strict";
import test from "node:test";
import nodemailer from "nodemailer";
import { emailDepartment, isEmailConfigured, sendAppEmail } from "../lib/email.ts";

test("routes order, delivery, payment and return events", () => {
  for (const [event, status, expected] of [
    ["order_status_changed", "processing", "orders"],
    ["order_status_changed", "ready_to_ship", "shipping"],
    ["order_status_changed", "shipped", "shipping"],
    ["order_status_changed", "out_for_delivery", "delivery"],
    ["order_status_changed", "delivered", "delivery"],
    ["order_status_changed", "delivery_failed", "delivery"],
    ["order_status_changed", "paid", "payment"],
    ["order_status_changed", "partially_refunded", "payment"],
    ["return_instructions", undefined, "returns"],
    ["return_update", "in_transit", "returns"],
    ["return_update", "refund_pending", "payment"],
    ["exchange_payment_required", undefined, "payment"],
    ["refund_failed", undefined, "payment"],
    ["unknown", undefined, "orders"],
  ]) assert.equal(emailDepartment(event, status), expected, event + " " + status);
});

test("uses shared SMTP, independent logins and safe defaults without sending mail", async (t) => {
  const original = process.env;
  t.after(() => { process.env = original; });
  process.env = {
    SMTP_HOST: "smtp.example.com", SMTP_USER: "shared", SMTP_PASS: "test",
    EMAIL_FROM: "default@example.com", EMAIL_REPLY_TO: "support@example.com",
    EMAIL_SHIPPING_FROM: "shipped@example.com",
    EMAIL_RETURNS_FROM: "returns@example.com",
    SMTP_RETURNS_USER: "returns", SMTP_RETURNS_PASS: "separate",
    SMTP_PAYMENT_USER: "incomplete",
  };
  const sent = [];
  t.mock.method(nodemailer, "createTransport", ({ auth }) => ({
    sendMail: async (mail) => {
      sent.push([auth.user, auth.pass, mail.from, mail.replyTo]);
      return { messageId: "mock" };
    },
  }));
  const send = (department) => sendAppEmail({
    department, to: "test@example.com", subject: "Test", text: "Test",
  });
  for (const dept of ["orders", "shipping", "returns"]) await send(dept);
  assert.equal(isEmailConfigured("payment"), false);
  await assert.rejects(send("payment"), /SMTP_PAYMENT_PASS/);
  assert.deepEqual(sent, [
    ["shared", "test", "default@example.com", "support@example.com"],
    ["shared", "test", "shipped@example.com", "support@example.com"],
    ["returns", "separate", "returns@example.com", "support@example.com"],
  ]);
});

test("Exchange Online uses scoped senders, TLS and OAuth without a password fallback", async (t) => {
  const original = process.env;
  t.after(() => { process.env = original; });
  process.env = { M365_EMAIL_ENABLED: "true", M365_TENANT_ID: "tenant",
    M365_CLIENT_ID: "client", M365_CLIENT_SECRET: "mock-secret" };
  const token = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://login.microsoftonline.com/tenant/oauth2/v2.0/token");
    assert.equal(options.body.get("scope"), "https://outlook.office365.com/.default");
    return Response.json({ access_token: "test-token" });
  });
  const sent = [];
  t.mock.method(nodemailer, "createTransport", ({ host, requireTLS, auth }) => ({
    sendMail: async (mail) => {
      assert.equal(host, "smtp.office365.com");
      assert.equal(requireTLS, true);
      assert.deepEqual(auth, { type: "OAuth2", user: auth.user, accessToken: "test-token" });
      assert.ok(mail.from.endsWith("<" + auth.user + ">"));
      sent.push(auth.user);
      return { messageId: "mock" };
    },
  }));
  const send = (department) => sendAppEmail({
    department, to: "test@example.com", subject: "Test", text: "Test",
  });
  assert.equal(isEmailConfigured("orders"), false);
  for (const dept of ["shipping", "delivery", "payment", "returns"]) await send(dept);
  process.env.M365_ORDERS_ENABLED = "true";
  await send("orders");
  token.mock.mockImplementation(async () => new Response(null, { status: 401 }));
  await assert.rejects(send("payment"), /authorization failed/);
  delete process.env.M365_CLIENT_SECRET;
  assert.equal(isEmailConfigured("shipping"), false);
  assert.deepEqual(sent, ["shipped", "delivery", "payment", "returns", "orders"].map(x => x + "@canuckmotors.ca"));
});
