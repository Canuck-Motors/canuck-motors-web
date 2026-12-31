import test from "node:test";
import assert from "node:assert/strict";
import { autofill, categoryFromSku, matchCategory } from "../lib/import-autofill.ts";

const CATS = ["Disc Brake Pad Set", "Drum Brake Shoe", "Engine Timing Belt Kit with Water Pump", "Engine Water Pump"];
const [PAD, SHOE, TIMING, PUMP] = CATS;
const row = (o) => ({ row_number: 2, sku: "", name: "", price: "50", description: "", category: "", quantity: "1", low_stock: "", ...o });
const one = (o, products = []) => { const r = autofill([row(o)], products, CATS); return { r: r.rows[0], notes: r.notes[2] ?? [], error: r.errors[0]?.message }; };

test("category spelling and capitals do not matter", () => {
  for (const t of ["DISC BRAKE PAD SET", "brake pads", "brakepad", "Brak Pad", "break pad", "brakepad kit", "brake pad kit", "Disk Brake Pad Sett", "disc brke pad set"]) assert.equal(matchCategory(t, CATS), PAD, t);
  for (const t of ["water pump", "WATERPUMP", "watter pump", "wter pmp", "engine water pumps", "Engin Watr Pump", "pump"]) assert.equal(matchCategory(t, CATS), PUMP, t);
  for (const t of ["timing belt kit", "timming belt", "Engine Timing Belt Kit w/ Water Pump"]) assert.equal(matchCategory(t, CATS), TIMING, t);
  for (const t of ["brake shoe", "drum brake shoes", "drum brakes"]) assert.equal(matchCategory(t, CATS), SHOE, t);
});

test("a different kind of part is never forced into a category", () => {
  for (const t of ["Shock absorber", "Brake caliper", "Brake rotor", "Fuel pump", "Oil pump", "Water hose", "Spark plug", "Seat belt"]) assert.equal(matchCategory(t, CATS), null, t);
});

test("a missing category is worked out from the part number", () => {
  for (const s of ["1084-964", "CMK1084-967", "CMK-914-1878", "CM1084-964", "1084", "CM1084H", "CM815H", "CM1084HSM"]) assert.equal(categoryFromSku(s, CATS), PAD, s);
  for (const s of ["CM1251670", "CM1302030AH", "CM34200345", "CM135-1620"]) assert.equal(categoryFromSku(s, CATS), PUMP, s);
  for (const s of ["CM190", "945CM", "ABC"]) assert.equal(categoryFromSku(s, CATS), null, s);
  // If a kit category is added one day, kits go there and single pads do not
  const more = [...CATS, "Brake Pad Kit"];
  assert.equal(categoryFromSku("1084-964", more), "Brake Pad Kit");
  assert.equal(categoryFromSku("1084", more), PAD);
});

test("new parts are named category - SKU", () => {
  assert.equal(one({ sku: "1084-964" }).r.name, `${PAD} - 1084-964`);
  assert.equal(one({ sku: "cm1259999", category: "watter pump" }).r.name, `${PUMP} - CM1259999`);
  assert.equal(one({ sku: "CM1259999", name: "My name" }).r.name, "My name");
  assert.match(one({ sku: "ABC" }).error, /add a category/);
  assert.match(one({ sku: "CM1259999", price: "" }).error, /not in your inventory/);
});

test("parts you already have keep their name and category", () => {
  const mine = [{ sku: "CMK1084-967", name: "Kit" }, { sku: "CM1084H", name: "Pads" }, { sku: "CM1084HSM", name: "Pads SM" }, { sku: "CM1012H", name: "Pads" }];
  const kit = one({ sku: "1084 – 967", price: "" }, mine);
  assert.deepEqual([kit.r.sku, kit.r.name, kit.r.category], ["CMK1084-967", "", ""]);
  assert.match(kit.notes[0], /CMK1084-967/);
  assert.equal(one({ sku: "1012" }, mine).r.sku, "CM1012H");
  assert.match(one({ sku: "1084" }, mine).error, /CM1084H or CM1084HSM/);
  assert.equal(one({ sku: "cm 1012h" }, mine).r.sku, "CM1012H");
});

test("a file for new parts never changes a part you already have", () => {
  const mine = [{ sku: "CMK1084-967", name: "Kit" }];
  const go = (o) => autofill([row(o)], mine, CATS, true);
  for (const sku of ["CMK1084-967", "1084-967", "cmk1084-967"]) {
    assert.equal(go({ sku }).rows.length, 0);
    assert.match(go({ sku }).errors[0].message, /already have this part \(CMK1084-967\)/);
  }
  assert.equal(go({ sku: "CMK1084-999" }).rows[0].name, `${PAD} - CMK1084-999`);
  assert.equal(go({ sku: "CMK1084-999", price: "" }).errors[0].message, "Add a price.");
});

test("prices and quantities are tidied, and nonsense is refused", () => {
  const { r } = one({ sku: "CM1259999", price: "CA$ 1,072.99", quantity: "10 pcs" });
  assert.deepEqual([r.price, r.quantity], ["1072.99", "10"]);
  assert.equal(one({ sku: "CM1259999", quantity: "5.0" }).r.quantity, "5");
  assert.equal(one({ sku: "CM1259999", price: "64.98999999999999" }).r.price, "64.99");
  assert.match(one({ sku: "CM1259999", price: "abc" }).error, /not a number/);
  assert.match(one({ sku: "CM1259999", quantity: "2.5" }).error, /whole number/);
});
