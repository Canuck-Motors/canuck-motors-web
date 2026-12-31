import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { deflateRawSync } from "node:zlib";

// The app imports without ".ts"; Node needs it
registerHooks({ resolve: (name, context, next) => next(/^\.\/[\w-]+$/.test(name) ? name + ".ts" : name, context) });
const { parseProductWorkbook } = await import("../lib/inventory-import.ts");
const { buildDetails, matchVehicles, vehicleKey } = await import("../lib/import-details.ts");

const csv = (text) => parseProductWorkbook("a.csv", new TextEncoder().encode(text).buffer);
const esc = (v) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;");

/** A small real .xlsx. Rows are given as { 1: [...], 5: [...] } by Excel row number. null = empty cell with a style. */
function xlsx(sheets) {
  const files = {
    "xl/workbook.xml": `<workbook><sheets>${Object.keys(sheets).map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="r${i + 1}"/>`).join("")}</sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `<Relationships>${Object.keys(sheets).map((_, i) => `<Relationship Id="r${i + 1}" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}</Relationships>`,
  };
  Object.values(sheets).forEach((rows, i) => {
    files[`xl/worksheets/sheet${i + 1}.xml`] = `<worksheet><sheetData>${Object.entries(rows).map(([r, cells]) => cells.length ? `<row r="${r}" ht="22">${cells.map((v, c) => {
      const ref = String.fromCharCode(65 + c) + r;
      return v === null ? `<c r="${ref}" s="1"/>` : typeof v === "number" ? `<c r="${ref}" s="1"><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"><is><t>${esc(v)}</t></is></c>`;
    }).join("")}</row>` : `<row r="${r}" ht="22"/>`).join("")}</sheetData></worksheet>`;
  });
  const [parts, dir] = [[], []];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = deflateRawSync(Buffer.from(text));
    const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); local.writeUInt16LE(name.length, 26);
    const entry = Buffer.alloc(46); entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(8, 10); entry.writeUInt32LE(data.length, 20); entry.writeUInt16LE(name.length, 28); entry.writeUInt32LE(offset, 42);
    parts.push(local, Buffer.from(name), data); dir.push(entry, Buffer.from(name));
    offset += 30 + name.length + data.length;
  }
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(offset, 16);
  return parseProductWorkbook("a.xlsx", new Uint8Array(Buffer.concat([...parts, ...dir, end])).buffer);
}
const HEAD = ["SKU", "Category", "Price", "Quantity", "Description"];
const CAR = ["SKU", "Year", "Through year", "Make", "Model", "Engine", "Fuel", "Trim"];
const build = (sheets) => { const f = xlsx({ Products: { 1: HEAD, 2: ["CM1", "Pads", 5, 1], 3: ["CM2", "Pads", 5, 1] }, ...sheets }); return buildDetails(f.details, f.rows, 2028); };

test("an empty cell never takes the value of the cell next to it, and row numbers match Excel", () => {
  const { rows } = xlsx({ Products: { 1: HEAD, 2: ["CM1", null, 64.98999999999999, 5], 3: [], 6: ["CM2", "Pads", null, 7, "A & B"] } });
  assert.deepEqual(rows.map((r) => [r.row_number, r.sku, r.category, r.price, r.quantity, r.description]), [[2, "CM1", "", "64.99", "5", ""], [6, "CM2", "Pads", "", "7", "A & B"]]);
});

test("a CSV description may contain commas, quotes and line breaks", () => {
  const { rows } = csv('SKU,Price,Description\nCM1,5,"Fits front, rear\nand 5"" rotor"\n\nCM2,6,plain\n');
  assert.deepEqual(rows.map((r) => [r.sku, r.price, r.description]), [["CM1", "5", 'Fits front, rear\nand 5" rotor'], ["CM2", "6", "plain"]]);
});

test("each sheet goes to the right product and section, and other sheets are ignored", () => {
  const out = build({
    Specifications: { 1: ["SKU", "Name", "Value"], 2: ["cm1", "Weight", "1.8 kg"], 3: ["CM1", "Weight", "1.8 kg"] },
    "Part numbers": { 1: ["SKU", "Type", "Brand", "Number"], 2: ["CM1", "OE", "Kia", 581011000000000], 3: ["CM1", "Other", null, "D-964"] },
    "OE Parts Number": { 1: ["SKU", "Number"], 2: ["CM2", "0012"] },
    Vehicles: { 1: CAR, 2: ["CM2", 2012, 2015, "Hyundai", "Accent", "1.6L L4", "gas", "GLS"] },
    "How to fill": { 1: ["SKU", "Name"], 2: ["CM1", "x"] },
  });
  assert.deepEqual([out.errors, out.warnings], [{}, []]);
  assert.deepEqual(out.details.CM1, { amazon: "", specs: [{ name: "Weight", value: "1.8 kg" }], oe: [{ name: "Kia", value: "581011000000000" }], other: [{ name: "", value: "D-964" }], vehicles: [] });
  assert.equal(out.details.CM2.oe[0].value, "0012");
  assert.deepEqual([out.details.CM2.vehicles[0].endYear, out.details.CM2.vehicles[0].fuel], ["2015", "GAS"]);
});

test("a wrong detail row refuses its product and says where to look", () => {
  const cars = (...rows) => build({ Vehicles: { 1: CAR, ...Object.fromEntries(rows.map((r, i) => [i + 2, r])) } });
  assert.match(cars(["CM1", 2030, null, "Kia", "Rio", "1.6L", null, "LX"]).errors.CM1[0], /Vehicles sheet, row 2: Year/);
  assert.match(cars(["CM1", 2015, 2012, "Kia", "Rio", "1.6L", null, "LX"]).errors.CM1[0], /Through year/);
  assert.match(cars(["CM1", 2015, null, "Kia", null, "1.6L", null, "LX"]).errors.CM1[0], /model missing/);
  assert.match(cars(["CM1", 2012, 2015, "Kia", "Rio", "1.6L", null, "LX"], ["CM1", 2014, null, "KIA", "rio", "1.6L", null, "LX"]).errors.CM1[0], /row 3: 2014 .* already listed/);
  assert.match(cars(["CM1", 1950, 2028, "Kia", "Rio", "1.6L", null, "LX"], ...["a", "b", "c", "d", "e", "f"].map((t) => ["CM1", 1950, 2028, "Kia", "Rio", "1.6L", null, t])).errors.CM1[0], /553 vehicles/);
  assert.match(build({ Specs: { 1: ["SKU", "Name", "Value"], 2: ["CM1", "Weight", "1 kg"], 3: ["CM1", "weight", "2 kg"] } }).errors.CM1[0], /different values/);
  assert.match(build({ "Part numbers": { 1: ["SKU", "Type", "Number"], 2: ["CM1", "abc", "1"] } }).errors.CM1[0], /OE or Other/);
});

test("rows for a SKU that is not on the Products sheet are reported, not lost silently", () => {
  assert.match(build({ Specs: { 1: ["SKU", "Name", "Value"], 2: ["CM9", "Weight", "1 kg"] } }).warnings[0], /CM9 is on the Specs sheet \(1 row\)/);
});

test("vehicles are compared with the store: short engines completed, unknown ones listed", () => {
  const k = vehicleKey;
  const engine = (name) => [k(name), { name, trims: new Map([[k("GLS"), "GLS"]]) }];
  const models = new Map([[k("Accent"), { name: "Accent", engines: new Map(["1.6L | L4 | 1591cc | GAS", "2L | L4 | 1975cc | GAS", "2L | L4 | 1999cc | GAS", "5L | V8 | FLEX"].map(engine)) }]]);
  const tree = new Map([[k("Hyundai"), { name: "Hyundai", models }]]);
  const base = { year: "2012", endYear: "", make: "HYUNDAI", model: "accent", engine: "1.6L L4", fuel: "GAS", trim: "gls", body: "", note: "" };
  const go = (...cars) => { const d = { CM1: { vehicles: cars.map((o) => ({ ...base, ...o })) } }; return { ...matchVehicles(d, tree), cars: d.CM1.vehicles }; };

  for (const o of [{}, { engine: "L4 1.6L" }, { fuel: "" }, { engine: "1.6L | L4 | 1591cc" }]) {
    assert.deepEqual(go(o).unknown, []);
    assert.equal(k(go(o).cars[0].engine), k("1.6L | L4 | 1591cc | GAS"));
  }
  assert.equal(go({ engine: "V8 5.0L", fuel: "FLEX" }).cars[0].engine, "5L | V8 | FLEX");
  assert.match(go({ engine: "2.0L L4" }).unknown[0], /New engine "2\.0L L4 \| GAS".*1975cc \| GAS" or "2L \| L4 \| 1999cc/); // two fit: never picked
  assert.equal(go({ engine: "2.0L L4" }).cars[0].engine, "2.0L L4 | GAS");
  assert.match(go({ make: "Hynudai" }).unknown[0], /New make "Hynudai"\. Did you mean "Hyundai"/);
  assert.match(go({ model: "Acent" }).unknown[0], /Did you mean "Accent"/);
  assert.match(go({ trim: "Limited" }).unknown[0], /New trim "Limited".*GAS\.$/);
  assert.match(go({}, { engine: "1.6L | L4 | 1591cc" }).errors.CM1, /listed twice/); // same engine written two ways
});

test("everything can be in one row, with ; or a new line between entries", () => {
  const f = xlsx({ Products: {
    1: ["SKU", "Category", "Price", "Quantity", "Description", "Specification", "Vehicle Compatibility", "OE Parts Number", "Other Part Number"],
    2: ["CM1", "Pads", 5, 1, "Text; stays", "Weight: 1.8 kg; Ratio: 1:2\nPosition: Front", "2012-2015, Hyundai, Santa Fe, 1.6L L4 GAS, GLS\n2018, Kia, Rio, 1.6L | L4 | 1591cc | GAS, LX, With ABS", "Honda 19200-P0A; Alfa Romeo 5581 22, 25100", "GMB: AB C1"],
    3: ["CM2", "Pads", 5, 1, null, "Heavy", "2012 Kia Rio", null, null],
  } });
  const { details, errors } = buildDetails(f.details, f.rows, 2028);
  assert.equal(f.rows[0].description, "Text; stays");
  assert.ok(!("specsCell" in f.rows[0]));
  assert.deepEqual(details.CM1.specs.map((s) => [s.name, s.value]), [["Weight", "1.8 kg"], ["Ratio", "1:2"], ["Position", "Front"]]);
  assert.deepEqual(details.CM1.oe.map((s) => [s.name, s.value]), [["Honda", "19200-P0A"], ["Alfa Romeo", "5581 22"], ["", "25100"]]);
  assert.deepEqual(details.CM1.other, [{ name: "GMB", value: "AB C1" }]);
  assert.deepEqual(details.CM1.vehicles.map((v) => [v.year, v.endYear, v.make, v.model, v.engine, v.fuel, v.trim, v.note]), [
    ["2012", "2015", "Hyundai", "Santa Fe", "1.6L L4", "GAS", "GLS", ""], ["2018", "", "Kia", "Rio", "1.6L | L4 | 1591cc", "GAS", "LX", "With ABS"]]);
  assert.match(errors.CM2[0], /Specifications, line 1: write "Heavy" like this/);
  assert.match(errors.CM2[1], /Vehicles, line 1: write "2012 Kia Rio" like this/);
});
