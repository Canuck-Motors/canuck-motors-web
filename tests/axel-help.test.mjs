import assert from "node:assert/strict";
import test from "node:test";
import { HELP, helpIntent, orderNumberIn, orderReply, ownLinks } from "../lib/axel-help.ts";

const order = (over) => ({ number: "CMO-1", url: "/account/orders/1", placed: "Dec 1", status: "On its way", stage: "moving", sameDay: false, carrier: "Canada Post", tracking: "123", trackingUrl: "https://track.test/123", expected: "Jan 3", delivered: null, canCancel: false, returnUntil: null, ...over });
const topics = Object.keys(HELP).filter((id) => HELP[id].orders);

test("every button leads somewhere and no answer is a dead end", () => {
  for (const [id, h] of Object.entries(HELP)) {
    assert.ok(h.orders || h.reply, id);
    assert.ok(h.next.length && h.next.every((n) => HELP[n] && n !== id), id);
    if (h.reply) assert.ok(h.reply.length < 1000, id);
  }
  for (const id of topics) for (const orders of [null, [], [order()], [order({ stage: "unpaid" })]]) {
    const r = orderReply(id, orders);
    assert.ok(r.reply && r.next.length, id);
    for (const [, href] of r.reply.matchAll(/\]\(([^)]*)\)/g)) assert.match(href, /^(\/|https:|tel:|mailto:)\S+$/);
  }
});

test("order answers follow the order's real state", () => {
  assert.match(orderReply("track", null).reply, /\/login/);
  assert.match(orderReply("track", [order()]).reply, /On its way.*track\.test[\s\S]*Expected Jan 3/);
  assert.match(orderReply("cancel", [order({ stage: "preparing", canCancel: true })]).reply, /can still be cancelled/);
  assert.match(orderReply("cancel", [order()]).reply, /can't be cancelled online/);
  assert.match(orderReply("cancel", [order({ sameDay: true })]).reply, /final sale/);
  assert.doesNotMatch(orderReply("cancel", [order({ sameDay: true })]).reply, /return it within 30/);
  const done = order({ stage: "delivered", status: "Delivered", delivered: "Dec 20", returnUntil: "Jan 19" });
  assert.match(orderReply("return", [done]).reply, /Return by Jan 19/);
  assert.match(orderReply("return", [order()]).reply, /once it's delivered/);
  assert.match(orderReply("invoice", [done]).reply, /\/account\/orders\/1\/invoice/);
});

test("typed questions reach the right answer, part questions do not", () => {
  const asks = {
    track: ["where is my order?", "Where's my parcel", "when will my order arrive", "has my order shipped", "order status", "I need my tracking number"],
    cancel: ["can i cancel my last order", "I want to change my address"],
    return: ["how do I return a part", "when do i get my refund", "can I exchange it"],
    problem: ["you sent me the wrong brake pads", "my package arrived damaged", "I never received my order", "my order is missing a part"],
    invoice: ["I need a receipt"], warranty: ["do you have a warranty?"],
    forgot: ["I forgot my password", "my password is not working"],
    noemail: ["i am not getting the password reset email", "I didn\u2019t receive the confirmation link", "reset email never came"],
    whichemail: ["I don't remember which email I used", "I forgot my username"],
    signup: ["how do I create an account"], login: ["I can't log in", "login problem"],
    team: ["i want to talk to a real person", "what is your phone number", "what are your phone hours"],
    order: ["I need help with my order"],
  };
  for (const [id, list] of Object.entries(asks)) for (const q of list) assert.equal(helpIntent(q), id, q);
  for (const q of ["i need a water pump", "2015 honda civic brake pads", "my water pump is broken", "I want to order brake pads", "Engine: 2.4L", "CM1253270", "Not sure", "what fits my vehicle?", "do you ship to Alberta?", "where are the brake pads", "show me other options", "wrong engine", "how much is shipping", "I can't find my part, can I email you a photo?"]) assert.equal(helpIntent(q), null, q);
  assert.equal(orderNumberIn("order cm-43108d0b7c86 please"), "43108D0B7C86");
  assert.equal(orderNumberIn("CM1253270"), null);
  assert.equal(ownLinks("[a](https://www.canuckmotors.ca/account/orders/1) [b](url:/login) [c](https://ups.com/x)"), "[a](/account/orders/1) [b](/login) [c](https://ups.com/x)");
});
