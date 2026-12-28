import { inflateRawSync } from "node:zlib";

type ImportRow = {
  row_number: number;
  sku: string;
  quantity: number;
};

function decodeXml(value: string) {
  return value
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", "\"")
    .replaceAll("&apos;", "'");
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

function parseSheetXml(files: Map<string, Buffer>) {
  const shared: string[] = [];
  const sharedXml = files.get("xl/sharedStrings.xml")?.toString("utf8");

  if (sharedXml) {
    for (const match of sharedXml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) {
      const parts = [...match[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map(
        (part) => decodeXml(part[1])
      );
      shared.push(parts.join(""));
    }
  }

  const sheetXml = files.get("xl/worksheets/sheet1.xml")?.toString("utf8");
  if (!sheetXml) {
    throw new Error("The workbook does not contain a first worksheet.");
  }

  const rows: string[][] = [];

  for (const rowMatch of sheetXml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const row: string[] = [];

    for (const cellMatch of rowMatch[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)) {
      const attrs = cellMatch[1];
      const body = cellMatch[2];
      const ref = attrs.match(/\br="([A-Z]+)\d+"/)?.[1];
      if (!ref) continue;

      const type = attrs.match(/\bt="([^"]+)"/)?.[1];
      const col = columnIndex(ref);
      const rawValue =
        type === "inlineStr"
          ? body.match(/<t\b[^>]*>([\s\S]*?)<\/t>/)?.[1] ?? ""
          : body.match(/<v\b[^>]*>([\s\S]*?)<\/v>/)?.[1] ?? "";

      let value = decodeXml(rawValue);
      if (type === "s" && /^\d+$/.test(value)) {
        value = shared[Number(value)] ?? "";
      }

      row[col] = value;
    }

    rows.push(row);
  }

  return rows;
}

// Comma, tab or semicolon separated: pick whichever the header line uses most.
function detectDelimiter(text: string) {
  const first = text.split(/\r?\n/).find((l) => l.trim()) ?? "";
  const count = (d: string) => first.split(d).length - 1;
  const best = [",", "\t", ";"].map((d) => [d, count(d)] as const).sort((a, b) => b[1] - a[1])[0];
  return best[1] > 0 ? best[0] : ",";
}

function parseCsvLine(line: string, delimiter = ",") {
  const cells: string[] = [];
  let current = "";
  let quoted = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];

    if (ch === "\"") {
      if (quoted && line[i + 1] === "\"") {
        current += "\"";
        i++;
      } else {
        quoted = !quoted;
      }
    } else if (ch === delimiter && !quoted) {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }

  cells.push(current.trim());
  return cells;
}

function normalizeRows(rows: string[][]): ImportRow[] {
  if (rows.length < 2) {
    throw new Error("Inventory file must include a header row and at least one data row.");
  }

  const headers = rows[0].map((value) => value?.trim().toLowerCase());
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
  const lower = fileName.toLowerCase();

  if (lower.endsWith(".csv")) {
    const text = Buffer.from(bytes).toString("utf8").replace(/^\uFEFF/, "");
    const delim = detectDelimiter(text);
    const rows = text
      .split(/\r?\n/)
      .filter((line) => line.trim().length > 0)
      .map((line) => parseCsvLine(line, delim));

    return normalizeRows(rows);
  }

  if (lower.endsWith(".xlsx")) {
    const files = unzipEntries(Buffer.from(bytes));
    return normalizeRows(parseSheetXml(files));
  }

  throw new Error("Please upload a .xlsx or .csv inventory file.");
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
  category: ["category", "category name", "product category"],
  quantity: QTY_ALIASES,
  low_stock: ["low stock", "low_stock", "low stock level", "low-stock level", "low_stock_threshold"],
};

// Product file: SKU is required; every other column is optional.
export function parseProductFile(fileName: string, bytes: ArrayBuffer): ProductImportRow[] {
  const lower = fileName.toLowerCase();
  let rows: string[][];

  if (lower.endsWith(".csv")) {
    const text = Buffer.from(bytes).toString("utf8").replace(/^﻿/, "");
    const delim = detectDelimiter(text);
    rows = text
      .split(/\r?\n/)
      .filter((line) => line.trim().length > 0)
      .map((line) => parseCsvLine(line, delim));
  } else if (lower.endsWith(".xlsx")) {
    rows = parseSheetXml(unzipEntries(Buffer.from(bytes)));
  } else {
    throw new Error("Please upload a .xlsx or .csv file.");
  }

  if (rows.length < 2) {
    throw new Error("The file needs a header row and at least one product row.");
  }

  const headers = rows[0].map((h) => String(h ?? "").trim().toLowerCase());
  const col = (key: keyof typeof HEADER_ALIASES) =>
    headers.findIndex((h) => hasAlias(h, HEADER_ALIASES[key]));
  const idx = {
    sku: col("sku"),
    name: col("name"),
    price: col("price"),
    description: col("description"),
    category: col("category"),
    quantity: col("quantity"),
    low_stock: col("low_stock"),
  };

  if (idx.sku < 0) {
    throw new Error('The file must have a "SKU" (or "Part number") column.');
  }

  const get = (row: string[], i: number) => (i >= 0 ? String(row[i] ?? "").trim() : "");

  return rows
    .slice(1)
    .map((row, n) => ({
      row_number: n + 2,
      sku: get(row, idx.sku),
      name: get(row, idx.name),
      price: get(row, idx.price).replace(/[$,]/g, ""),
      description: get(row, idx.description),
      category: get(row, idx.category),
      quantity: get(row, idx.quantity),
      low_stock: get(row, idx.low_stock),
    }))
    .filter((r) => Object.entries(r).some(([k, v]) => k !== "row_number" && v));
}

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
  const lower = fileName.toLowerCase();
  let rows: string[][];
  if (lower.endsWith(".csv")) {
    const text = Buffer.from(bytes).toString("utf8").replace(/^\uFEFF/, "");
    const delim = detectDelimiter(text);
    rows = text
      .split(/\r?\n/)
      .filter((line) => line.trim().length > 0)
      .map((line) => parseCsvLine(line, delim));
  } else if (lower.endsWith(".xlsx")) {
    rows = parseSheetXml(unzipEntries(Buffer.from(bytes)));
  } else {
    throw new Error("Please upload a .xlsx or .csv file.");
  }
  if (rows.length < 2) throw new Error("The file needs a header row and at least one vehicle row.");

  const headers = rows[0].map((h) => String(h ?? ""));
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
