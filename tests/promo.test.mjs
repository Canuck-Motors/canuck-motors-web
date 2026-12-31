import test from "node:test";
import assert from "node:assert/strict";
import { liveClash, THEMES, dressOptions, eventLook, shortTime, bannerPercents, discountedCents, inventedNumbers, tidyBanner, parseContent, safeLink } from "../lib/promo.ts";

const base = { badge: "Boxing Day", headline: "20% off brake pads", subline: "", cta: "Shop now", sign_top: "Boxing Day", sign_big: "20% off", theme: "boxing" };

test("banner text is checked before it is saved", () => {
  assert.equal(parseContent(base).theme, "boxing");
  assert.equal(parseContent({ ...base, theme: "nope" }).theme, "brand");
  assert.equal(parseContent({ ...base, headline: "" }), null);
  assert.equal(parseContent({ ...base, sign_big: "far too long for it" }), null);
  assert.equal(parseContent(null), null);
});

test("numbers the admin did not give are caught", () => {
  assert.deepEqual(inventedNumbers("Boxing Day 20% off brake pads", "20% off"), []);
  assert.deepEqual(inventedNumbers("Boxing Day sale on brake pads", "20% off"), ["20"]);
  assert.deepEqual(inventedNumbers("20% off, over $1,000", "On orders over $1000"), []);
  assert.deepEqual(inventedNumbers("twenty five percent off", "25% off"), []);
  assert.deepEqual(inventedNumbers("twenty percent off", "25% off"), ["25"]);
});

test("small AI slips are fixed, wrong offers are refused", () => {
  const offer = "20% off";
  for (const name of ["Valentine's Day", "St. Patrick's Day", "Remembrance Day"]) assert.equal(tidyBanner(offer, { ...base, sign_top: name }).content.sign_top, name);
  assert.equal(tidyBanner(offer, { ...base, sign_top: "Truth and Reconciliation Day" }).content.sign_top, "Truth and");
  assert.equal(tidyBanner(offer, { ...base, subline: "Ends 3 Jan" }).content.subline, "");
  assert.match(tidyBanner("a sale", base).problem, /20/);
  assert.match(tidyBanner(offer, { ...base, sign_big: "Save 20% today" }).problem, /maximum/);
  assert.ok(tidyBanner(offer, null).problem);
});

test("links stay on this site", () => {
  assert.equal(safeLink("/categories/brake-pads"), "/categories/brake-pads");
  for (const bad of ["https://x.com", "//x.com", "/\\x.com", "javascript:alert(1)", "", null]) assert.equal(safeLink(bad), null);
});

test("discounts round to the cent and banners are read correctly", () => {
  assert.equal(discountedCents(10000, 30), 7000);
  assert.equal(discountedCents(6999, 30), 4899);
  assert.equal(discountedCents(1050, 5), 998); // 997.5 rounds up, like the database
  assert.deepEqual(bannerPercents({ ...base, subline: "Save 20 % or 15% more" }), [20, 15]);
  assert.deepEqual(bannerPercents({ ...base, headline: "Big sale", sign_big: "Sale" }), []);
});

test("each set of banners gets five different looks in the event's own colours", () => {
  const five = Array(5).fill(base).map(parseContent);
  const halloween = Array(5).fill({ ...base, badge: "Halloween offer", sign_top: "Halloween" }).map(parseContent);
  const plain = Array(5).fill({ ...base, badge: "Clearance", sign_top: "Clearance" }).map(parseContent);
  const suited = ["steel", "winter", "brand", "midnight", "rose"];
  for (let run = 0; run < 200; run++) {
    for (const set of [five, halloween, plain]) {
      const out = dressOptions(set, suited, []);
      for (const key of ["theme", "layout", "pattern"]) assert.equal(new Set(out.map((o) => o[key])).size, 5);
    }
    const spooky = ["pumpkin", "witch", "slime", "crimson", "candy"];
    assert.ok(dressOptions(halloween, suited, []).every((o) => spooky.includes(o.theme)));
    const seen = dressOptions(plain, suited, []).map((o) => o.theme);
    assert.ok(dressOptions(plain, suited, seen).every((o, i) => i > 2 || !seen.includes(o.theme)));
  }
  assert.deepEqual(dressOptions([], suited, []), []);
  assert.equal(parseContent(base).layout, "sign");
});

test("every event has at least five readable colour sets", () => {
  const light = (hex) => {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const contrast = (a, b) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);
  for (const [key, t] of Object.entries(THEMES)) {
    assert.ok(contrast(t.board, t.ink) >= 4.5, `${key} bar ${contrast(t.board, t.ink)}`);
    assert.ok(contrast(t.bg, t.text) >= 4.5, `${key} text`);
    assert.ok(contrast(t.bg, t.accent) >= 4.5, `${key} accent ${contrast(t.bg, t.accent)}`);
  }
  for (const name of ["Diwali", "Halloween", "New Year", "Boxing Day", "Christmas", "Winter", "Black Friday", "Canada Day", "BC Day", "B.C. Day", "Thanksgiving", "Valentine", "Mother's Day", "St. Patrick", "Easter", "Summer"]) {
    assert.ok(new Set(eventLook({ sign_top: name }).themes).size >= 5, name);
  }
});

test("the event decides the drawing and what falls", () => {
  const look = (sign_top) => eventLook({ sign_top });
  assert.equal(look("New Year sale").motif, "star");
  assert.equal(look("Boxing Day").fall, "snow");
  assert.equal(look("Easter sale").fall, "eggs");
  assert.equal(look("Spring sale").fall, "none");
  assert.deepEqual(look("Christmas sale").themes, ["holly", "santa", "evergreen", "candycane", "noel", "wrapping"]);
  assert.equal(look("Diwali").motif, "diya");
  assert.deepEqual(look("Clearance"), { fall: "none", motif: "tag", themes: [] });
  assert.equal(eventLook({ sign_top: "Boxing Day", headline: "Start the new year ready" }).motif, "gift");
  assert.equal(parseContent({ ...base, fall: "none" }).fall, "none");
  assert.equal(parseContent({ ...base, sign_top: "Easter", fall: "none" }).fall, "eggs");
  assert.equal(shortTime(((2 * 24 + 23) * 60 + 51) * 60000), "2d 23h 51m");
  assert.equal(shortTime(65000), "1m 5s");
});

test("only one offer can be live at a time", () => {
  const now = Date.UTC(2026, 11, 30);
  const day = (n) => new Date(now + n * 86400000).toISOString();
  const offer = (id, from, to) => ({ id, starts_at: day(from), ends_at: day(to) });
  const running = offer(1, -2, 5);
  const upcoming = offer(2, 6, 9);
  // starting now replaces the running one and leaves the later one alone
  let r = liveClash(offer(3, -0.1, 4), [running, upcoming], now);
  assert.deepEqual([r.replace.map((o) => o.id), r.blocked], [[1], null]);
  // running into a scheduled one is refused
  assert.equal(liveClash(offer(3, -0.1, 7), [running, upcoming], now).blocked.id, 2);
  // scheduling over the running one is refused, after it is fine
  assert.equal(liveClash(offer(3, 2, 5), [running], now).blocked.id, 1);
  r = liveClash(offer(3, 5, 6), [running, upcoming], now);
  assert.deepEqual([r.replace, r.blocked], [[], null]);
});
