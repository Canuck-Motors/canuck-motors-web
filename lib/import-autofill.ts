// Fills in and corrects a product file before it is checked by the database:
// names, missing categories, misspelled categories, untidy part numbers, prices and quantities.
// Everything it changes is reported as a note, so staff can see it before they confirm.
import type { ProductImportRow } from "./inventory-import";

type Row = ProductImportRow;
export type KnownProduct = { sku: string; name: string };
export type Autofill = { rows: Row[]; notes: Record<number, string[]>; errors: { row: number; sku: string; message: string }[] };

const squash = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Typing mistakes between two words. Two swapped letters count as one mistake. */
export function typos(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  return d[a.length][b.length];
}

/** Is `word` somewhere in `text`, with at most `max` typing mistakes? */
function has(text: string, word: string, max = 0): boolean {
  if (text.includes(word)) return true;
  if (!max) return false;
  for (let size = word.length - max; size <= word.length + max; size++)
    for (let i = 0; i + size <= text.length; i++) if (typos(text.slice(i, i + size), word) <= max) return true;
  return false;
}

type Kind = "timing" | "shoe" | "pump" | "pad";
function kindOf(text: string): Kind | null {
  const t = squash(text);
  if (has(t, "timingbelt", 2) || has(t, "timing", 1)) return "timing"; // before pumps: "Timing Belt Kit with Water Pump"
  if (t.includes("shoe") || has(t, "brakeshoe", 1) || has(t, "drumbrake", 1)) return "shoe";
  if (has(t, "waterpump", 2) || /^(engine)?pumps?$/.test(t)) return "pump";
  if (t.includes("pad") || ["brakepad", "breakpad", "brakekit", "brakeset"].some((w) => has(t, w, 1))) return "pad";
  return null;
}

const closeness = (a: string, b: string) => 1 - typos(squash(a), squash(b)) / Math.max(squash(a).length, squash(b).length, 1);
const closest = (text: string, list: string[]) => [...list].sort((a, b) => closeness(text, b) - closeness(text, a))[0];

/** The real category for whatever was typed: "brake pads", "WATERPUMP", "Disk Brak Pad Set"... or null. */
export function matchCategory(typed: string, categories: string[]): string | null {
  const t = squash(typed);
  if (!t) return null;
  const same = categories.find((c) => squash(c) === t);
  if (same) return same;
  const near = closest(typed, categories);
  if (near && closeness(typed, near) >= 0.8) return near;
  const kind = kindOf(typed);
  const options = kind ? categories.filter((c) => kindOf(c) === kind) : [];
  return options.length ? closest(typed, options) : null;
}

/** What kind of part a number is, going by how our part numbers are built. null = can't tell. */
export function categoryFromSku(sku: string, categories: string[]): string | null {
  const s = sku.toUpperCase();
  let kind: Kind | null = null;
  let kit = false;
  if (/^CM\d{3}-\d{4}$/.test(s)) kind = "pump"; // CM135-1620 is a water pump, not a kit
  else if (/^CMK/.test(s) || /^(CM)?\d{3,4}-\d{3,4}$/.test(s)) [kind, kit] = ["pad", true]; // two pad numbers = a kit
  else if (/^(CM)?\d{3,4}H(SM)?$/.test(s) || /^\d{3,4}$/.test(s) || /^CM\d{4}$/.test(s)) kind = "pad";
  else if (/^(CM)?\d{7,8}[A-Z]{0,3}$/.test(s)) kind = "pump";
  const options = kind ? categories.filter((c) => kindOf(c) === kind) : [];
  return (kit && options.find((c) => /kit/i.test(c))) || options.find((c) => !/kit/i.test(c)) || options[0] || null;
}

const tidySku = (v: string) => v.replace(/[‐-―−]/g, "-").replace(/\s+/g, " ").trim();
/** The same part number however it is typed: "cm 1084 h" = "CM1084H" */
export const skuKey = (v: string) => tidySku(v).replace(/\s/g, "").toUpperCase();
/** "CMK1084-967" and "1084-967" are the same number */
const bare = (sku: string) => sku.toUpperCase().replace(/\s/g, "").replace(/^CMK?-?/, "").replace(/[A-Z]+$/, "");

/** newOnly: the file is only for adding parts, so a part you already have is refused instead of being changed. */
export function autofill(input: Row[], products: KnownProduct[], categories: string[], newOnly = false): Autofill {
  const bySku = new Map(products.map((p) => [p.sku.toLowerCase(), p]));
  const byNumber = new Map<string, KnownProduct[]>();
  for (const p of products) byNumber.set(bare(p.sku), [...(byNumber.get(bare(p.sku)) ?? []), p]);

  const out: Autofill = { rows: [], notes: {}, errors: [] };
  for (const original of input) {
    const r = { ...original };
    const notes: string[] = [];
    const fail = (message: string) => out.errors.push({ row: r.row_number, sku: r.sku, message });

    r.price = r.price.replace(/ca\$|cad|[$,\s]/gi, "");
    r.quantity = r.quantity.replace(/pieces|pcs?|units?|sets?|[,\s]/gi, "").replace(/^(\d+)\.0+$/, "$1");
    if (r.price && !/^-?\d+(\.\d+)?$/.test(r.price)) { fail(`The price "${original.price}" is not a number.`); continue; }
    if (r.price) r.price = String(Math.round(Number(r.price) * 100) / 100); // Excel can keep 64.99 as 64.98999999999999
    if (r.quantity && !/^-?\d+$/.test(r.quantity)) { fail(`The quantity "${original.quantity}" is not a whole number.`); continue; }

    // Which part is this?
    r.sku = tidySku(r.sku);
    const joined = r.sku.replace(/\s/g, "");
    let known = bySku.get(r.sku.toLowerCase()) ?? bySku.get(joined.toLowerCase());
    if (!known && /^\d+(-\d+)?$/.test(joined)) {
      const matches = byNumber.get(joined) ?? [];
      if (matches.length > 1) { fail(`${joined} could be ${matches.map((m) => m.sku).join(" or ")}. Write the full part number.`); continue; }
      known = matches[0];
    }
    if (known && newOnly) { fail(`You already have this part (${known.sku}). To change its stock, use the Import stocks tab.`); continue; }
    if (known) {
      if (known.sku.toLowerCase() !== r.sku.toLowerCase()) notes.push(`Matched to your part ${known.sku}`);
      r.sku = known.sku;
    } else r.sku = joined.toUpperCase();

    // Category: correct the spelling, or work it out for a new part
    if (r.category) {
      const real = matchCategory(r.category, categories);
      if (!real) { fail(`There is no category like "${r.category}". Use one of: ${categories.join(", ")}.`); continue; }
      if (real.toLowerCase() !== r.category.toLowerCase()) notes.push(`Category "${r.category}" read as ${real}`);
      r.category = real;
    } else if (!known && r.sku) {
      const guess = categoryFromSku(r.sku, categories);
      if (guess) { r.category = guess; notes.push(`Category filled in: ${guess}`); }
    }

    // A new part is always called "Category - SKU". Parts you already have keep their name.
    if (!known && r.sku) {
      if (!r.price) { fail(newOnly ? "Add a price." : "This part number is not in your inventory. To add it as a new part, include a price. Otherwise check the number."); continue; }
      if (!r.name) {
        if (!r.category) { fail("New part: add a category, it can't be worked out from this number."); continue; }
        r.name = `${r.category} - ${r.sku}`;
      }
      if (/^\d+(-\d+)?$/.test(r.sku)) notes.push(`Will be saved as ${r.sku}. Your other parts look like ${r.sku.includes("-") ? "CMK1084-967" : "CM1084H"}, and a part number can't be changed later`);
    }

    out.rows.push(r);
    if (notes.length) out.notes[r.row_number] = notes;
  }
  return out;
}
