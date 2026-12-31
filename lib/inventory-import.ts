import { typos } from "./import-autofill";
import { inflateRawSync } from "node:zlib";

type ImportRow = {
  row_number: number;
  sku: string;
  quantity: number;
};

function decodeXml(value: string) {
  return value
    .replace(/&#(x[0-9a-f]+|\d+);/gi, (_, n: string) => String.fromCodePoint(/^x/i.test(n) ? parseInt(n.slice(1), 16) : Number(n)))
    .replace(/_x000D_\n?/g, "\n")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", "\"")
    .replaceAll("&apos;", "'")
    .replaceAll("&amp;", "&");
}

function columnIndex(ref: string) {
  let result = 0;
  for (const ch of ref) {
    result = result * 26 + (ch.charCodeAt(0) - 64);
  }
  return result - 1;
}

function unzipEntries(buffer: Buffer) {
  const files = new Map<string, Buffer>();
  let eocd = -1;

  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65557); i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }

  if (eocd < 0) {
    throw new Error("Invalid XLSX file.");
  }

  const totalEntries = buffer.readUInt16LE(eocd + 10);
  let cursor = buffer.readUInt32LE(eocd + 16);

  for (let i = 0; i < totalEntries; i++) {
    if (buffer.readUInt32LE(cursor) !== 0x02014b50) {
      throw new Error("Invalid XLSX central directory.");
    }

    const compression = buffer.readUInt16LE(cursor + 10);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const fileNameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    const localOffset = buffer.readUInt32LE(cursor + 42);
    const name = buffer
      .subarray(cursor + 46, cursor + 46 + fileNameLength)
      .toString("utf8");

    if (buffer.readUInt32LE(localOffset) !== 0x04034b50) {
      throw new Error("Invalid XLSX local file header.");
    }

    const localNameLength = buffer.readUInt16LE(localOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const compressed = buffer.subarray(dataStart, dataStart + compressedSize);

    let data: Buffer;
    if (compression === 0) {
      data = Buffer.from(compressed);
    } else if (compression === 8) {
      data = inflateRawSync(compressed);
    } else {
      throw new Error("Unsupported XLSX compression method.");
    }

    files.set(name, data);
    cursor += 46 + fileNameLength + extraLength + commentLength;
  }

  return files;
}

type Sheet = { name: string; rows: string[][] };

/** Every worksheet, in the order Excel shows them. */
function readSheets(files: Map<string, Buffer>): Sheet[] {
  const text = (path: string) => files.get(path)?.toString("utf8") ?? "";
  const shared: string[] = [];
  for (const match of text("xl/sharedStrings.xml").matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)) {
    const parts = [...(match[1] ?? "").matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g)].map((part) => decodeXml(part[1] ?? ""));
    shared.push(parts.join(""));
  }

  const attr = (tag: string, name: string) => decodeXml(tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? "");
  const targets = new Map([...text("xl/_rels/workbook.xml.rels").matchAll(/<Relationship\b[^>]*>/g)].map((m) => [attr(m[0], "Id"), attr(m[0], "Target")]));
  const sheets = [...text("xl/workbook.xml").matchAll(/<sheet\b[^>]*>/g)].flatMap((m) => {
    const target = targets.get(attr(m[0], "r:id")) ?? "";
    const path = target.startsWith("/") ? target.slice(1) : "xl/" + target;
    return files.has(path) && /worksheets\//.test(path) ? [{ name: attr(m[0], "name"), rows: sheetRows(text(path), shared) }] : [];
  });
  if (sheets.length) return sheets;
  if (!files.has("xl/worksheets/sheet1.xml")) throw new Error("The workbook does not contain a first worksheet.");
  return [{ name: "", rows: sheetRows(text("xl/worksheets/sheet1.xml"), shared) }];
}

function sheetRows(xml: string, shared: string[]) {
  const rows: string[][] = [];
  let first = 0;
  // Empty cells and rows can be written as <c/> and <row/>, or left out completely
  for (const rowMatch of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const row: string[] = [];
    for (const cellMatch of (rowMatch[2] ?? "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = cellMatch[1];
      const body = cellMatch[2] ?? "";
      const ref = attrs.match(/\br="([A-Z]+)\d+"/)?.[1];
      if (!ref) continue;

      const type = attrs.match(/\bt="([^"]+)"/)?.[1];
      let value =
        type === "inlineStr"
          ? [...body.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((t) => decodeXml(t[1])).join("")
          : decodeXml(body.match(/<v\b[^>]*>([\s\S]*?)<\/v>/)?.[1] ?? "");
      if (type === "s" && /^\d+$/.test(value)) value = shared[Number(value)] ?? "";
      // Excel can keep 64.99 as 64.98999999999999 and long numbers as 5.81E+11
      else if ((!type || type === "n") && (/\.\d{10,}/.test(value) || /e/i.test(value)) && Number.isFinite(Number(value))) {
        value = String(Number(Number(value).toPrecision(15)));
      }
      row[columnIndex(ref)] = value;
    }
    if (!rows.length && !row.some((v) => v?.trim())) continue; // blank lines above the headings
    // Keep the row numbers the same as in Excel
    const at = Number(rowMatch[1].match(/\br="(\d+)"/)?.[1]);
    if (!rows.length) first = at || 1;
    else if (at && at - first - rows.length < 5000) while (rows.length < at - first) rows.push([]);
    rows.push(row);
  }
  return rows;
}

/** The sheets of an Excel file, or a CSV as one sheet. */
function readFileSheets(fileName: string, bytes: ArrayBuffer): Sheet[] {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".csv")) return [{ name: "", rows: csvRows(Buffer.from(bytes).toString("utf8").replace(/^\uFEFF/, "")) }];
  if (lower.endsWith(".xlsx")) return readSheets(unzipEntries(Buffer.from(bytes)));
  throw new Error("Please upload a .xlsx or .csv file.");
}

// Comma, tab or semicolon separated: pick whichever the header line uses most.
function detectDelimiter(text: string) {
  const first = text.split(/\r?\n/).find((l) => l.trim()) ?? "";
  const count = (d: string) => first.split(d).length - 1;
  const best = [",", "\t", ";"].map((d) => [d, count(d)] as const).sort((a, b) => b[1] - a[1])[0];
  return best[1] > 0 ? best[0] : ",";
}

// A cell in quotes may contain commas and line breaks (long descriptions often do).
function csvRows(text: string) {
  const delimiter = detectDelimiter(text);
  const rows: string[][] = [];
  let cells: string[] = [];
  let current = "";
  let quoted = false;
  const endRow = () => {
    cells.push(current.trim());
    if (rows.length || cells.some(Boolean)) rows.push(cells);
    cells = [];
    current = "";
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch !== '"') current += ch;
      else if (text[i + 1] === '"') { current += '"'; i++; }
      else quoted = false;
    } else if (ch === '"' && !current.trim()) { quoted = true; current = ""; }
    else if (ch === delimiter) { cells.push(current.trim()); current = ""; }
    else if (ch === "\n") endRow();
    else if (ch !== "\r") current += ch;
  }
  if (current || cells.length) endRow();
  return rows;
}

function normalizeRows(rows: string[][]): ImportRow[] {
  if (rows.length < 2) {
    throw new Error("Inventory file must include a header row and at least one data row.");
  }

  const headers = Array.from(rows[0], (value) => value?.trim().toLowerCase());
  const skuIndex = headers.findIndex((value) => hasAlias(value, ["sku", "part_number", "part number", "partnumber", "cm sku", "cm number", "item number"]));
  const quantityIndex = headers.findIndex((value) => hasAlias(value, QTY_ALIASES));

  if (skuIndex < 0 || quantityIndex < 0) {
    throw new Error("Inventory file must contain SKU and Quantity columns.");
  }

  return rows
    .slice(1)
    .map((row, index) => {
      const sku = String(row[skuIndex] ?? "").trim();
      const quantityText = String(row[quantityIndex] ?? "").trim();
      const quantity = Number(quantityText);

      if (!sku && !quantityText) {
        return null;
      }

      if (!Number.isInteger(quantity)) {
        throw new Error(`Row ${index + 2}: quantity must be a whole number.`);
      }

      return {
        row_number: index + 2,
        sku,
        quantity,
      };
    })
    .filter((row): row is ImportRow => row !== null);
}

export function parseInventoryFile(fileName: string, bytes: ArrayBuffer) {
  return normalizeRows(readFileSheets(fileName, bytes)[0].rows);
}

export type ProductImportRow = {
  row_number: number;
  sku: string;
  name: string;
  price: string;
  description: string;
  category: string;
  quantity: string;
  low_stock: string;
  amazon?: string;
};

// Compare headers ignoring case, spaces, dots and other symbols ("SKU.", "Qty:" and "On Hand" all work).
const normHeader = (value: unknown) => String(value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const hasAlias = (header: unknown, aliases: string[]) => aliases.some((a) => normHeader(a) === normHeader(header));
const QTY_ALIASES = ["quantity", "qty", "stock", "on_hand", "on hand", "quentity", "quanity", "quantiy", "qnty"];

const HEADER_ALIASES: Record<keyof Omit<ProductImportRow, "row_number">, string[]> = {
  sku: ["sku", "part_number", "part number", "partnumber", "cm number", "cm_number", "cm sku", "cm_sku", "cm part number", "part no", "item number", "item sku", "product sku"],
  name: ["name", "product name", "product_name", "title"],
  price: ["price", "unit price", "unit_price", "price (cad)"],
  description: ["description", "details"],
  category: ["category", "categories", "category name", "product category"],
  quantity: QTY_ALIASES,
  low_stock: ["low stock", "low_stock", "low stock level", "low-stock level", "low_stock_threshold"],
  amazon: ["amazon link", "amazon", "amazon url"],
};

/** Which column holds what. A misspelled heading ("Catagory", "Prise") still counts, when no other heading claims it. */
function findColumns<K extends string>(headers: unknown[], aliases: Record<K, string[]>): Record<K, number> {
  const keys = Object.keys(aliases) as K[];
  const exact = new Map(keys.map((key) => [key, headers.findIndex((h) => hasAlias(h, aliases[key]))]));
  const taken = new Set(exact.values());
  const near = (key: K) =>
    headers.findIndex((h, i) => {
      const word = normHeader(h);
      return !taken.has(i) && word.length >= 5 && aliases[key].some((a) => {
        const alias = normHeader(a);
        return alias.length >= 5 && typos(word, alias) <= (alias.length >= 8 ? 2 : 1);
      });
    });
  return Object.fromEntries(keys.map((key) => [key, exact.get(key)! >= 0 ? exact.get(key)! : near(key)])) as Record<K, number>;
}

/** The rows under the headings, with their row number in the file. Empty rows are left out. */
function readTable<K extends string>(rows: string[][], aliases: Record<K, string[]>) {
  const headers = Array.from(rows[0] ?? [], (h) => String(h ?? ""));
  const at = findColumns(headers, aliases);
  const items = rows.slice(1).map((row, n) => ({
    ...(Object.fromEntries((Object.keys(at) as K[]).map((key) => [key, at[key] >= 0 ? String(row[at[key]] ?? "").trim() : ""])) as Record<K, string>),
    row_number: n + 2,
  }));
  return { at, items: items.filter((r) => Object.entries(r).some(([k, v]) => k !== "row_number" && v)) };
}

export type DetailRow = { row_number: number; sheet: string; sku: string } & Record<string, string | number>;
export type DetailRows = { specs: DetailRow[]; parts: DetailRow[]; vehicles: DetailRow[] };

const SKU = ["sku", "cm number", "cm sku", "cm part number", "item sku", "product sku"];
const SPEC_ALIASES = { sku: SKU, name: ["name", "specification", "spec", "spec name"], value: ["value", "spec value"] };
const PART_ALIASES = {
  sku: SKU,
  type: ["type", "kind"],
  brand: ["brand", "make", "manufacturer"],
  number: ["number", "part number", "oe number", "oe part number", "other part number", "part no"],
};

/** The simple way: everything in one row, several entries in one cell. */
const CELL_ALIASES = {
  specsCell: ["specifications", "specification", "specs"],
  oeCell: ["oe part numbers", "oe parts number", "oe part number", "oe parts numbers", "oe numbers", "oe number", "oe"],
  otherCell: ["other part numbers", "other part number", "other parts number", "other parts numbers", "other numbers", "interchange"],
  vehiclesCell: ["vehicles", "vehicle", "vehicle compatibility", "compatibility", "fitment"],
};
const lines = (cell: string) => cell.split(/[\n;]+/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);

/** "Weight: 1.8 kg" · "Honda 19200-P0A" · "2012-2015, Hyundai, Accent, 1.6L L4 GAS, GLS" */
function readCells(r: Record<keyof typeof CELL_ALIASES | "sku", string>, details: DetailRows) {
  const add = (to: DetailRow[], heading: string, cell: string, read: (line: string) => Record<string, string>) =>
    lines(cell).forEach((line, i) => to.push({ sku: r.sku, row_number: i + 1, sheet: heading, where: `${heading}, line ${i + 1}: `, ...read(line) }));

  add(details.specs, "Specifications", r.specsCell, (line): Record<string, string> => {
    const [, name, value] = line.match(/^([^:]+):(.+)$/) ?? [];
    return name ? { name, value } : { problem: `write "${line}" like this: Weight: 1.8 kg` };
  });
  for (const [type, heading, cell] of [["oe", "OE part numbers", r.oeCell], ["other", "Other part numbers", r.otherCell]])
    add(details.parts, heading, cell.replace(/,/g, "\n"), (line) => {
      // The words before the first number are the brand
      const [, brand = "", number = line] = line.match(/^([^:]+):(.+)$/) ?? line.match(/^((?:[^\s\d]+\s)+)(\S*\d.*)$/) ?? [];
      return { type, brand, number };
    });
  add(details.vehicles, "Vehicles", r.vehiclesCell, (line): Record<string, string> => {
    const parts = line.split(",").map((p) => p.trim());
    const [years, make, model, engineText, trim, ...note] = parts;
    const [, year, endYear = ""] = years.match(/^(\d{4})(?:\s*(?:-|–|—|to)\s*(\d{4}))?$/i) ?? [];
    if (!year || parts.length < 5) return { problem: `write "${line}" like this: 2012-2015, Hyundai, Accent, 1.6L L4 GAS, GLS` };
    const [, engine, fuel = ""] = engineText.match(/^(.+?)(?:[\s|]+(gas|diesel|electric|hybrid|flex|cng|all))?$/i) ?? [, engineText];
    return { year, endYear, make, model, engine: engine ?? "", fuel, trim, body: "", note: note.join(", ") };
  });
}

/** What a sheet is for, going by its name. Anything else (like "How to fill") is ignored. */
function sheetKind(name: string) {
  const n = normHeader(name);
  if (/spec/.test(n)) return "specs";
  if (/vehicle|compatib|fitment/.test(n)) return "vehicles";
  if (/^(oe|original)/.test(n)) return "oe";
  if (/^other|interchange/.test(n)) return "other";
  if (/partnumber|partsnumber|^numbers?$/.test(n)) return "parts";
  return /howto|readme|example|instruction/.test(n) ? "help" : null;
}

/** Product file: SKU is required; every other column, and every other sheet, is optional. */
export function parseProductWorkbook(fileName: string, bytes: ArrayBuffer): { rows: ProductImportRow[]; details: DetailRows } {
  const sheets = readFileSheets(fileName, bytes);
  const main = sheets.find((s) => /^products?$/i.test(s.name.trim())) ?? sheets.find((s) => !sheetKind(s.name)) ?? sheets[0];
  if (main.rows.length < 2) throw new Error("The file needs a header row and at least one product row.");
  const { at, items } = readTable(main.rows, { ...HEADER_ALIASES, ...CELL_ALIASES });
  if (at.sku < 0) throw new Error('The file must have a "SKU" (or "Part number") column.');

  const details: DetailRows = { specs: [], parts: [], vehicles: [] };
  const rows: ProductImportRow[] = items.map(({ specsCell, oeCell, otherCell, vehiclesCell, ...row }) => {
    readCells({ sku: row.sku, specsCell, oeCell, otherCell, vehiclesCell }, details);
    return row;
  });
  for (const sheet of sheets) {
    const kind = sheetKind(sheet.name);
    if (sheet === main || !kind || kind === "help") continue;
    const add = <K extends string>(to: DetailRow[], aliases: Record<K, string[]>, needed: K[], extra: Record<string, string> = {}) => {
      const table = readTable(sheet.rows, aliases);
      if (!table.items.length) return;
      const missing = needed.filter((k) => table.at[k] < 0);
      if (missing.length) throw new Error(`The "${sheet.name}" sheet is missing the column${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}.`);
      for (const r of table.items) to.push({ ...extra, ...r, type: (r as Record<string, string | number>).type || extra.type || "", sheet: sheet.name } as unknown as DetailRow);
    };
    if (kind === "specs") add(details.specs, SPEC_ALIASES, ["sku", "name", "value"]);
    else if (kind === "vehicles") add(details.vehicles, { sku: SKU, ...VEHICLE_ALIASES }, ["sku", "year", "make", "model", "engine", "trim"]);
    else if (kind === "parts") add(details.parts, PART_ALIASES, ["sku", "type", "number"]);
    else add(details.parts, PART_ALIASES, ["sku", "number"], { type: kind });
  }
  return { rows, details };
}

export const parseProductFile = (fileName: string, bytes: ArrayBuffer) => parseProductWorkbook(fileName, bytes).rows;

// ---- Vehicle compatibility file (Year, Make, Model, Engine, Trim + optional columns) ----
export type VehicleFileRow = {
  row_number: number;
  year: string;
  endYear: string;
  make: string;
  model: string;
  engine: string;
  fuel: string;
  trim: string;
  body: string;
  note: string;
};

const VEHICLE_ALIASES: Record<keyof Omit<VehicleFileRow, "row_number">, string[]> = {
  year: ["year", "start year", "from year", "model year"],
  endYear: ["through year", "end year", "to year", "until", "thru"],
  make: ["make", "brand", "manufacturer"],
  model: ["model"],
  engine: ["engine", "engine size"],
  fuel: ["fuel", "fuel type"],
  trim: ["trim", "submodel", "sub model"],
  body: ["body", "body type"],
  note: ["note", "notes", "fitment note", "comment"],
};

export function parseVehicleFile(fileName: string, bytes: ArrayBuffer): VehicleFileRow[] {
  const { rows } = readFileSheets(fileName, bytes)[0];
  if (rows.length < 2) throw new Error("The file needs a header row and at least one vehicle row.");

  const headers = Array.from(rows[0], (h) => String(h ?? ""));
  const idx = Object.fromEntries(
    (Object.keys(VEHICLE_ALIASES) as (keyof typeof VEHICLE_ALIASES)[]).map((key) => [
      key,
      headers.findIndex((h) => hasAlias(h, VEHICLE_ALIASES[key])),
    ]),
  ) as Record<keyof typeof VEHICLE_ALIASES, number>;

  const missing = (["year", "make", "model", "engine", "trim"] as const).filter((k) => idx[k] < 0);
  if (missing.length) {
    throw new Error(
      "Missing column" + (missing.length > 1 ? "s" : "") + ": " + missing.join(", ") +
        ". Download the template to see the right headers.",
    );
  }
  const get = (row: string[], i: number) => (i >= 0 ? String(row[i] ?? "").trim() : "");
  return rows
    .slice(1)
    .map((row, n) => ({
      row_number: n + 2,
      year: get(row, idx.year),
      endYear: get(row, idx.endYear),
      make: get(row, idx.make),
      model: get(row, idx.model),
      engine: get(row, idx.engine),
      fuel: get(row, idx.fuel).toUpperCase(),
      trim: get(row, idx.trim),
      body: get(row, idx.body),
      note: get(row, idx.note),
    }))
    .filter((r) => r.year || r.make || r.model || r.engine || r.trim);
}
