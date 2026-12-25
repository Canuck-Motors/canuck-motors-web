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

test("MyMailCheap isolates all five logins and requires STARTTLS", async (t) => {
  const original = process.env;
  t.after(() => { process.env = original; });
  process.env = {
    SMTP_HOST: "smtp.example.com", SMTP_USER: "shared", SMTP_PASS: "mock",
    EMAIL_FROM: "default@example.com",
  };
  const send = (department) => sendAppEmail({
    department, to: "test@example.com", subject: "Test", text: "Test",
  });
  const create = t.mock.method(nodemailer, "createTransport", (options) => ({
    sendMail: async (mail) => {
      if (options.host === "smtp.example.com") return { messageId: "default" };
      assert.equal(options.host, "mail21.mymailcheap.com");
      assert.equal(options.port, 587);
      assert.equal(options.secure, false);
      assert.equal(options.requireTLS, true);
      assert.ok(mail.from.endsWith("<" + options.auth.user + ">"));
      if (options.auth.pass === "invalid") throw new Error("auth failed");
      return { messageId: options.auth.user + "/" + options.auth.pass };
    },
  }));
  for (const dept of ["orders", "shipping", "delivery", "payment", "returns"]) {
    assert.equal(await send(dept), "default");
    process.env["MYMAILCHEAP_" + dept.toUpperCase() + "_PASS"] = "mock-" + dept;
    const local = dept === "shipping" ? "shipped" : dept;
    assert.equal(await send(dept), local + "@canuckmotors.ca/mock-" + dept);
  }
  process.env.MYMAILCHEAP_PAYMENT_PASS = "invalid";
  await assert.rejects(send("payment"), /auth failed/);
  assert.equal(create.mock.callCount(), 11);
});
