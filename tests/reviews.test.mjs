import test from "node:test";
import assert from "node:assert/strict";
import { cleanReview, publicName, purchaseState, summarize } from "../lib/review-rules.ts";

const item = (over = {}, cancelled_on = null) => ({ cancelled_on, orders: { id: "o1", status: "delivered", payment_status: "paid", fulfillment_status: "delivered", ...over } });

test("only a customer who received the part may review it", () => {
  assert.equal(purchaseState([]).state, "none");
  assert.deepEqual(purchaseState([item()]), { state: "delivered", orderId: "o1" });
  assert.equal(purchaseState([item({ status: "shipped", fulfillment_status: "shipped" })]).state, "waiting");
  assert.equal(purchaseState([item({ payment_status: "unpaid" })]).state, "none");
  assert.equal(purchaseState([item({ payment_status: "refunded" })]).state, "none");
  assert.equal(purchaseState([item({ status: "cancelled" })]).state, "none");
  assert.equal(purchaseState([item({}, "2026-12-01")]).state, "none");
  assert.equal(purchaseState([item({ payment_status: "unpaid" }), item({ id: "o2" })]).orderId, "o2");
});

test("the last name is shortened in public", () => {
  assert.equal(publicName("Ansaf", "khan"), "Ansaf K.");
  assert.equal(publicName("Ansaf", null), "Ansaf");
  assert.equal(publicName(" ", "Khan"), "Customer");
});

test("a review is checked before it is saved", () => {
  assert.equal(cleanReview({ rating: 6, title: "", text: "Fits very well" }).ok, false);
  assert.equal(cleanReview({ rating: 4.5, title: "", text: "Fits very well" }).ok, false);
  assert.equal(cleanReview({ rating: 5, title: "", text: "Good" }).ok, false);
  assert.equal(cleanReview({ rating: 5, title: "x".repeat(81), text: "Fits very well" }).ok, false);
  assert.equal(cleanReview({ rating: 5, title: "", text: "x".repeat(1001) }).ok, false);
  assert.deepEqual(cleanReview({ rating: 5, title: "  Great   part ", text: " Fits  very well " }), { ok: true, rating: 5, title: "Great part", text: "Fits very well" });
});

test("the score is the average of every review", () => {
  assert.deepEqual(summarize([]).average, 0);
  const s = summarize([{ rating: 5 }, { rating: 4 }, { rating: 4 }]);
  assert.deepEqual([s.average, s.count, s.counts[1].count], [4.3, 3, 2]);
});
