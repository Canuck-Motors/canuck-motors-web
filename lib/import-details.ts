// The optional sheets of a product file: specifications, OE / other part numbers and vehicles.
// Nothing here is guessed. A short engine name is only completed when one engine of that model fits. A product with a wrong detail row is refused, with the sheet and row to fix.
import { skuKey, typos } from "./import-autofill";
import type { DetailRow, DetailRows } from "./inventory-import";

export type DetailPair = { name: string; value: string };
export type VehicleRow = { year: string; endYear: string; make: string; model: string; engine: string; fuel: string; trim: string; body: string; note: string };
export type ImportDetails = { amazon: string; specs: DetailPair[]; oe: DetailPair[]; other: DetailPair[]; vehicles: VehicleRow[] };
type Built = { details: Record<string, ImportDetails>; errors: Record<string, string[]>; warnings: string[] };

const FUEL = /^(GAS|DIESEL|ELECTRIC|FLEX|CNG|ALL|.*HYBRID.*)$/;
const AMAZON = /^https:\/\/((www\.)?amazon\.(ca|com)|a\.co|amzn\.to)\/[^\s\\]+$/i;
const LIMIT = 500;
// The database treats names with the same letters and numbers as one ("Mazda 3" = "MAZDA-3")
const same = (...v: string[]) => v.map((x) => x.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")).join("|");
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** `products`: every row of the Products sheet, by SKU, including rows that have an error of their own. */
export function buildDetails(rows: DetailRows, products: { sku: string; amazon?: string }[], maxYear = new Date().getFullYear() + 2): Built {
  const out: Built = { details: {}, errors: {}, warnings: [] };
  const known = new Set(products.map((p) => skuKey(p.sku)));
  const orphans = new Map<string, number>();
  const seen = new Map<string, string>();
  const years = new Set<string>();
  const at = (r: DetailRow) => r.where ? String(r.where) : `${r.sheet} sheet, row ${r.row_number}: `;
  const text = (r: DetailRow, key: string) => String(r[key] ?? "").replace(/\s+/g, " ").trim();
  const get = (key: string) => (out.details[key] ??= { amazon: "", specs: [], oe: [], other: [], vehicles: [] });

  for (const p of products) {
    const link = p.amazon?.trim();
    if (!link) continue;
    if (AMAZON.test(link)) get(skuKey(p.sku)).amazon = link;
    else (out.errors[skuKey(p.sku)] ??= []).push("The Amazon link must start with https://www.amazon.ca, amazon.com, a.co or amzn.to.");
  }

  /** Runs `add` for each row that belongs to a product. `add` returns what is wrong, or nothing. */
  const each = (list: DetailRow[], add: (r: DetailRow, d: ImportDetails, key: string) => string | void) => {
    for (const r of list) {
      const key = skuKey(String(r.sku));
      if (!key) out.warnings.push(at(r) + "no SKU, so this row is skipped.");
      else if (!known.has(key)) orphans.set(`${r.sheet}|${r.sku}`, (orphans.get(`${r.sheet}|${r.sku}`) ?? 0) + 1);
      else {
        const problem = r.problem ? String(r.problem) : add(r, get(key), key);
        if (problem) (out.errors[key] ??= []).push(at(r) + problem);
      }
    }
  };

  each(rows.specs, (r, d, key) => {
    const [name, value] = [text(r, "name"), text(r, "value")];
    if (!name || !value) return "a specification needs a name and a value.";
    const id = `spec|${key}|${name.toLowerCase()}`;
    if (seen.has(id)) return seen.get(id) === value.toLowerCase() ? undefined : `"${name}" is listed twice with different values.`;
    seen.set(id, value.toLowerCase());
    d.specs.push({ name, value });
  });

  each(rows.parts, (r, d, key) => {
    const [brand, number, typed] = [text(r, "brand"), text(r, "number"), text(r, "type").toLowerCase()];
    const type = /^o\.?\s?e/.test(typed) || /^original/.test(typed) ? "oe" : /^(other|inter|after|cross)/.test(typed) ? "other" : null;
    if (!type) return "Type must be OE or Other.";
    if (!number) return "the part number is missing.";
    const id = `${type}|${key}|${brand}|${number}`.toLowerCase();
    if (seen.has(id)) return; // exactly the same line twice
    seen.set(id, "");
    d[type].push({ name: brand, value: number });
  });

  each(rows.vehicles, (r, d, key) => {
    const v = Object.fromEntries(["year", "endYear", "make", "model", "engine", "fuel", "trim", "body", "note"].map((k) => [k, text(r, k)])) as VehicleRow;
    v.fuel = v.fuel.toUpperCase();
    const from = Number(v.year);
    const to = v.endYear ? Number(v.endYear) : from;
    if (!Number.isInteger(from) || from < 1886 || from > maxYear) return `Year must be a number like 2020${v.year ? `, not "${v.year}"` : ""}.`;
    if (!Number.isInteger(to) || to < from || to > maxYear) return "Through year must be the same as Year or later.";
    const empty = (["make", "model", "engine", "trim"] as const).filter((k) => !/[a-z0-9]/i.test(v[k]));
    if (empty.length) return `${empty.join(", ")} missing.`;
    if (v.fuel && !FUEL.test(v.fuel)) return "Fuel must be GAS, DIESEL, ELECTRIC, HYBRID, FLEX, CNG or ALL.";
    const line = `line|${key}|${JSON.stringify(v).toLowerCase()}`;
    if (seen.has(line)) return; // exactly the same line twice
    seen.set(line, "");
    const id = `${key}|${same(v.make, v.model, engineName(v), v.trim)}`;
    for (let y = from; y <= to; y++) if (years.has(`${id}|${y}`)) return `${y} ${v.make} ${v.model} ${v.engine} ${v.trim} is already listed for this part.`;
    for (let y = from; y <= to; y++) years.add(`${id}|${y}`);
    d.vehicles.push(v);
  });

  for (const [key, d] of Object.entries(out.details)) {
    const cars = d.vehicles.reduce((n, v) => n + Number(v.endYear || v.year) - Number(v.year) + 1, 0);
    for (const [name, n] of [["specifications", d.specs.length], ["OE numbers", d.oe.length], ["other part numbers", d.other.length], ["vehicles, counting every year,", cars]] as const)
      if (n > LIMIT) (out.errors[key] ??= []).push(`Has ${n} ${name} but the most is ${LIMIT}.`);
    if (!d.amazon && !d.specs.length && !d.oe.length && !d.other.length && !d.vehicles.length) delete out.details[key];
  }
  for (const [id, n] of orphans) {
    const [sheet, sku] = id.split("|");
    out.warnings.push(`${sku} is on the ${sheet} sheet (${plural(n, "row")}) but not on the Products sheet, so it is skipped.`);
  }
  return out;
}

/** The name an engine is saved under: "1.6L L4 | GAS" */
export const engineName = (v: { engine: string; fuel: string }) => {
  const engine = v.engine.replace(/\s*\|\s*/g, " | ");
  return v.fuel && !engine.toUpperCase().endsWith(" | " + v.fuel) ? engine + " | " + v.fuel : engine;
};

export type VehicleTree = Map<string, { name: string; models: Map<string, { name: string; engines: Map<string, { name: string; trims: Map<string, string> }> }> }>;

const closest = (typed: string, names: string[]) => {
  const score = (n: string) => typos(typed.toLowerCase(), n.toLowerCase());
  const best = [...names].sort((a, b) => score(a) - score(b))[0];
  return best && score(best) <= Math.max(1, Math.floor(typed.length / 4)) ? best : null;
};

// "V8 5.0L" and "5L | V8 | 4999cc | GAS" have the parts 5l, v8
const engineParts = (name: string) => name.toLowerCase().split(/[\s|]+/).filter(Boolean).map((p) => p.replace(/^(\d+)\.0+l$/, "$1l"));

/**
 * Compares the vehicles in the file with the ones the store has.
 * matched: "1.6L L4 GAS" completed to the store's "1.6L | L4 | 1591cc | GAS", only when exactly one engine of that model fits.
 * unknown: would be added as new, so a typing mistake must be seen first.
 */
export function matchVehicles(details: Record<string, ImportDetails>, tree: VehicleTree) {
  const unknown = new Map<string, string>();
  const matched = new Set<string>();
  const errors: Record<string, string> = {};
  const say = (kind: string, name: string, where: string, options: string[], like = closest(name, options)) =>
    unknown.set(same(kind, name, where), `New ${kind} "${name}"${where}.${like ? ` Did you mean "${like}"?` : ""}`);

  for (const [key, d] of Object.entries(details)) {
    const years = new Set<string>();
    for (const v of d.vehicles) {
      const name = engineName(v);
      // Always saved as one full name. The database would refuse fuels like FLEX in the separate field.
      [v.engine, v.fuel] = [name, ""];
      const make = tree.get(same(v.make));
      const model = make?.models.get(same(v.model));
      let engine = model?.engines.get(same(name));
      if (!make) say("make", v.make, "", [...tree.values()].map((m) => m.name));
      else if (!model) say("model", v.model, ` for ${make.name}`, [...make.models.values()].map((m) => m.name));
      else {
        const where = ` for ${make.name} ${model.name}`;
        if (!engine) {
          const wanted = engineParts(name);
          const fits = [...model.engines.values()].filter((e) => wanted.every((p) => engineParts(e.name).includes(p)));
          if (fits.length === 1) {
            engine = fits[0];
            v.engine = engine.name;
            matched.add(`"${name}" read as "${engine.name}"${where}`);
          } else say("engine", name, where, [...model.engines.values()].map((e) => e.name), fits.length ? fits.map((e) => e.name).join('" or "') : undefined);
        }
        if (engine && !engine.trims.has(same(v.trim))) say("trim", v.trim, `${where} ${engine.name}`, [...engine.trims.values()]);
      }
      for (let y = Number(v.year); y <= Number(v.endYear || v.year); y++) {
        const id = `${same(v.make, v.model, v.engine, v.trim)}|${y}`;
        if (years.has(id)) errors[key] = `Vehicles sheet: ${y} ${v.make} ${v.model} ${v.engine} ${v.trim} is listed twice.`;
        years.add(id);
      }
    }
  }
  // Likely typing mistakes first
  const list = [...unknown.values()].sort((a, b) => Number(b.includes("Did you mean")) - Number(a.includes("Did you mean")));
  return { unknown: list, matched: [...matched], errors };
}
export const vehicleKey = (name: string) => same(name);
