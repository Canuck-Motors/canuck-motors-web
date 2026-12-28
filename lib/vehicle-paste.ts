import type { VehicleFileRow } from "@/lib/inventory-import";

type Key = keyof Omit<VehicleFileRow, "row_number">;
const ORDER: Key[] = ["year", "make", "model", "engine", "fuel", "trim", "body", "note"];
const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, "");
const ALIASES: Record<Key, string[]> = {
  year: ["year", "startyear", "fromyear", "modelyear"],
  endYear: ["throughyear", "endyear", "toyear", "thru"],
  make: ["make", "brand", "manufacturer"],
  model: ["model"],
  engine: ["engine", "enginesize"],
  fuel: ["fuel", "fueltype"],
  trim: ["trim", "submodel"],
  body: ["body", "bodytype"],
  note: ["note", "notes", "comment", "comments", "fitmentnote"],
};
const FUELS = ["GAS", "DIESEL", "ELECTRIC", "HYBRID", "ALL"];
const FUEL_FIX: Record<string, string> = { GASOLINE: "GAS", PETROL: "GAS", ELEC: "ELECTRIC", EV: "ELECTRIC" };

function csvCells(line: string, sep: string) {
  const out: string[] = [];
  let cur = "", q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q;
    } else if (c === sep && !q) { out.push(cur); cur = ""; }
    else cur += c;
  }
  out.push(cur);
  return out;
}

export function checkVehicleRow(r: Omit<VehicleFileRow, "row_number">): string | null {
  const maxYear = new Date().getFullYear() + 2;
  const y = Number(r.year);
  const ey = r.endYear ? Number(r.endYear) : null;
  if (!Number.isInteger(y) || y < 1886 || y > maxYear) return "Year must be a number like 2020";
  if (ey !== null && (!Number.isInteger(ey) || ey < y || ey > maxYear)) return "Through year must be after Year";
  if (!r.make || !r.model || !r.engine || !r.trim) return "Make, Model, Engine and Trim are required";
  return null;
}

// Pasted vehicle table (from Excel/Sheets): columns found by header names, or in the standard order without a header.
export function parseVehiclePaste(text: string): { rows: VehicleFileRow[]; problems: string[] } {
  const lines = text.split(/\r\n?|\n/).filter((l) => l.trim());
  if (!lines.length) return { rows: [], problems: [] };
  const sep = lines.some((l) => l.includes("\t")) ? "\t" : (lines[0].match(/,/g) ?? []).length >= 4 ? "," : "|";
  const table = lines.map((l) => (sep === "\t" ? l.split("\t") : csvCells(l, sep)).map((c) => c.trim()));

  const headerNames = table[0].map(norm);
  const find = (k: Key) => headerNames.findIndex((h) => ALIASES[k].includes(h));
  const hasHeader = find("year") >= 0 && (find("make") >= 0 || find("model") >= 0);
  const idx = {} as Record<Key, number>;
  (Object.keys(ALIASES) as Key[]).forEach((k) => {
    idx[k] = hasHeader ? find(k) : ORDER.indexOf(k);
  });
  if (hasHeader) {
    const missing = (["year", "make", "model", "engine", "trim"] as Key[]).filter((k) => idx[k] < 0);
    if (missing.length) return { rows: [], problems: ["Missing column: " + missing.join(", ")] };
  }
  const get = (row: string[], k: Key) => (idx[k] >= 0 ? (row[idx[k]] ?? "").trim() : "");

  const rows: VehicleFileRow[] = [];
  const problems: string[] = [];
  table.slice(hasHeader ? 1 : 0).forEach((cells, n) => {
    const line = n + (hasHeader ? 2 : 1);
    let year = get(cells, "year");
    let endYear = get(cells, "endYear");
    const range = year.match(/^(\d{4})\s*[-–—to]+\s*(\d{4})$/i);
    if (range) { year = range[1]; endYear = range[2]; }
    let fuel = get(cells, "fuel").toUpperCase();
    fuel = FUEL_FIX[fuel] ?? fuel;
    if (!FUELS.includes(fuel)) fuel = "";
    const row = {
      year, endYear,
      make: get(cells, "make"), model: get(cells, "model"), engine: get(cells, "engine"),
      fuel, trim: get(cells, "trim"), body: get(cells, "body"), note: get(cells, "note"),
    };
    const bad = checkVehicleRow(row);
    if (bad) problems.push(`Line ${line}: ${bad}`);
    else rows.push({ row_number: line, ...row });
  });
  return { rows, problems };
}
