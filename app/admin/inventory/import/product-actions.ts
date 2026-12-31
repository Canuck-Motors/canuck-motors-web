"use server";

import { parseDetails } from "@/lib/parse-product-pairs";
import { revalidatePath, updateTag } from "next/cache";
import { setInventoryQuantity, setLowStockLevel } from "@/app/admin/actions";
import { createClient } from "@/lib/supabase/server";
import { autofill, skuKey } from "@/lib/import-autofill";
import { buildDetails, matchVehicles, vehicleKey, type ImportDetails, type VehicleRow, type VehicleTree } from "@/lib/import-details";
import { parseProductWorkbook, parseVehicleFile, type ProductImportRow, type VehicleFileRow } from "@/lib/inventory-import";

export type ImportResult = {
  row: number;
  sku: string;
  name: string;
  action: "create" | "update" | "error";
  message: string | null;
  product_id: number | null;
};

export type PreviewResponse = {
  ok: boolean;
  error?: string;
  fileName?: string;
  rows?: ProductImportRow[];
  results?: ImportResult[];
  notes?: Record<number, string[]>; // what was filled in or corrected, by file row
  details?: Record<string, ImportDetails>; // specifications, part numbers and vehicles, by SKU
  warnings?: string[]; // skipped detail rows
  newVehicles?: string[]; // makes, models, engines and trims the store doesn't have yet
  matchedEngines?: string[]; // short engine names completed to the ones in the store
};

async function requireStaff() {
  const supabase = await createClient();
  const { data: role, error } = await supabase.rpc("current_user_staff_role");
  if (error || !role) throw new Error("You are not authorized to perform this action.");
  return supabase;
}

function friendly(message: string) {
  return /admin_import_products|schema cache/.test(message)
    ? "Run database/admin_import_products.sql in the Supabase SQL editor first."
    : message;
}

export async function previewProductImport(formData: FormData): Promise<PreviewResponse> {
  try {
    const supabase = await requireStaff();
    const file = formData.get("file");
    if (!(file instanceof File) || file.size <= 0) throw new Error("Choose a file first.");

    const newOnly = formData.get("mode") === "new";
    const { rows: parsed, details: detailRows } = parseProductWorkbook(file.name, await file.arrayBuffer());
    if (!parsed.length) throw new Error("No product rows were found.");
    if (parsed.length > 5000) throw new Error("Limit is 5,000 rows per upload.");

    // Fill in names and categories and correct spelling, against the parts and categories we have now
    const { data: cats, error: catError } = await supabase.from("product_categories").select("category_name").eq("is_delete", false).order("category_name");
    if (catError) throw new Error("Could not load the categories. Please try again.");
    const known: { sku: string; name: string }[] = [];
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await supabase.from("products").select("sku, product_name").eq("is_delete", false).order("id").range(offset, offset + 999);
      if (error || !data) throw new Error("Could not check your current products. Please try again.");
      for (const p of data) if (p.sku) known.push({ sku: String(p.sku), name: String(p.product_name ?? "") });
      if (data.length < 1000) break;
    }
    const filled = autofill(parsed, known, (cats ?? []).map((c) => String(c.category_name)), newOnly);
    let rows = filled.rows;

    // The optional sheets are only used when adding new products
    const built: ReturnType<typeof buildDetails> = newOnly ? buildDetails(detailRows, parsed) : { details: {}, errors: {}, warnings: [] };
    if (!newOnly && Object.values(detailRows).some((list) => list.length))
      built.warnings.push("Specifications, part numbers and vehicles are not used here. They only work in Add a product.");
    const vehicles = Object.values(built.details).flatMap((d) => d.vehicles);
    const cars = vehicles.length ? matchVehicles(built.details, await vehicleTree(supabase, vehicles)) : { unknown: [], matched: [], errors: {} };
    for (const [key, message] of Object.entries(cars.errors)) (built.errors[key] ??= []).push(message);
    rows = rows.filter((r) => {
      const wrong = built.errors[skuKey(r.sku)];
      if (wrong) filled.errors.push({ row: r.row_number, sku: r.sku, message: wrong.slice(0, 3).join(" ") + (wrong.length > 3 ? ` And ${wrong.length - 3} more.` : "") });
      return !wrong;
    });
    if (formData.get("mode") === "add") {
      // Match the import RPC's case-insensitive SKU lookup. A failed lookup
      // must not turn an addition into a replacement.
      const wanted = new Set(rows.map(r => r.sku.toLowerCase()));
      const current = new Map<string, number>();
      for (let offset = 0; ; offset += 1000) {
        const { data: prods, error: lookupError } = await supabase
          .from("products")
          .select("sku, inventory(quantity)")
          .eq("is_delete", false)
          .order("id")
          .range(offset, offset + 999);
        if (lookupError || !prods) throw new Error("Could not check current stock. Please retry the preview.");
        for (const p of prods) {
          const key = String(p.sku).toLowerCase();
          if (!wanted.has(key)) continue;
          const inv = Array.isArray(p.inventory) ? p.inventory[0] : p.inventory;
          if (inv?.quantity == null || current.has(key)) {
            throw new Error("Check the current stock for SKU " + p.sku + " before adding units.");
          }
          current.set(key, Number(inv.quantity));
        }
        if (prods.length < 1000 || current.size === wanted.size) break;
      }
      rows = rows.map((r) => {
        const cur = current.get(r.sku.toLowerCase());
        const add = Number(r.quantity);
        return cur === undefined || !r.quantity.trim() || !Number.isFinite(add)
          ? r
          : { ...r, quantity: String(Math.max(0, cur + add)) };
      });
    }

    const nameOf = new Map(known.map((p) => [p.sku.toLowerCase(), p.name]));
    let results: ImportResult[] = filled.errors.map((e) => ({ row: e.row, sku: e.sku, name: "", action: "error", message: e.message, product_id: null }));
    if (rows.length) {
      const { data, error } = await supabase.rpc("admin_import_products", {
        p_rows: rows,
        p_apply: false,
        p_file_name: file.name,
      });
      if (error) throw new Error(friendly(error.message));
      results = [...results, ...(data as ImportResult[]).map((r) => ({ ...r, name: r.name || nameOf.get(String(r.sku).toLowerCase()) || "" }))];
    }

    const creating = new Set(results.filter((r) => r.action === "create").map((r) => skuKey(r.sku)));
    const details = Object.fromEntries(Object.entries(built.details).filter(([key]) => creating.has(key)));

    // Only the good rows go back, so confirming can never import a row that had an error here
    return { ok: true, fileName: file.name, rows, results: results.sort((a, b) => a.row - b.row), notes: filled.notes, details, warnings: built.warnings, newVehicles: cars.unknown, matchedEngines: cars.matched };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not read the file." };
  }
}

type Client = Awaited<ReturnType<typeof createClient>>;

/** The makes, models, engines and trims the store has, for the vehicles in the file. */
async function vehicleTree(supabase: Client, vehicles: VehicleRow[]): Promise<VehicleTree> {
  const load = async (table: string, name: string, parent: string | null, ids: number[]) => {
    const found: { id: number; name: string; parent: number }[] = [];
    for (let i = 0; i < (parent ? ids.length : 1); i += 100)
      for (let offset = 0; ; offset += 1000) {
        let query = supabase.from(table).select(["id", name, parent].filter(Boolean).join(", "));
        if (parent) query = query.in(parent, ids.slice(i, i + 100));
        const { data, error } = await query.order("id").range(offset, offset + 999);
        if (error || !data) throw new Error("Could not check the vehicles. Please try again.");
        for (const d of data as unknown as Record<string, string | number>[]) found.push({ id: Number(d.id), name: String(d[name]), parent: parent ? Number(d[parent]) : 0 });
        if (data.length < 1000) break;
      }
    return found;
  };
  const wanted = (key: "make" | "model") => new Set(vehicles.map((v) => vehicleKey(v[key])));
  const [makeNames, modelNames] = [wanted("make"), wanted("model")];
  const makes = await load("manufacturer", "manufacturer_name", null, []);
  const usedMakes = makes.filter((m) => makeNames.has(vehicleKey(m.name)));
  const models = await load("models", "model_name", "manufacturer_id", usedMakes.map((m) => m.id));
  const engines = await load("engine_sizes", "engine_name", "model_id", models.filter((m) => modelNames.has(vehicleKey(m.name))).map((m) => m.id));
  const trims = await load("trim", "trim_name", "engine_size_id", engines.map((e) => e.id));

  // Two records with the same name count as one
  const merge = <T extends { name: string }>(into: Map<string, T>, name: string, make: () => T) => {
    const key = vehicleKey(name);
    if (!into.has(key)) into.set(key, make());
    return into.get(key)!;
  };
  const tree: VehicleTree = new Map();
  const makeOf = new Map(makes.map((m) => [m.id, merge(tree, m.name, () => ({ name: m.name, models: new Map() }))]));
  const modelOf = new Map(models.map((m) => [m.id, merge(makeOf.get(m.parent)!.models, m.name, () => ({ name: m.name, engines: new Map() }))]));
  const engineOf = new Map(engines.map((e) => [e.id, merge(modelOf.get(e.parent)!.engines, e.name, () => ({ name: e.name, trims: new Map() }))]));
  for (const t of trims) engineOf.get(t.parent)!.trims.set(vehicleKey(t.name), t.name);
  return tree;
}

/** Second half of a product import: the specifications, part numbers and vehicles of the parts just created. */
export async function saveImportDetails(
  items: { productId: number; row: ProductImportRow; details: ImportDetails }[],
): Promise<{ ok: boolean; error?: string; failed: { productId: number; message: string }[] }> {
  const failed: { productId: number; message: string }[] = [];
  try {
    const supabase = await requireStaff();
    for (const { productId, row, details } of items.slice(0, 20)) {
      const { error } = await supabase.rpc("admin_update_manual_product", {
        p_product_id: productId,
        p_row: { name: row.name, category: row.category, price: Number(row.price), description: row.description, is_active: false },
        p_details: details,
        p_remove_fitments: [],
      });
      if (error)
        failed.push({
          productId,
          message: /admin_update_manual_product|schema cache/.test(error.message)
            ? "Run database/admin_update_manual_product.sql in the Supabase SQL editor first."
            : error.message,
        });
      for (const tag of ["specs", "oe", "interchange", "fitments"]) updateTag(`product-${tag}:${productId}`);
    }
    revalidatePath("/", "layout");
    return { ok: true, failed };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not save the details.", failed };
  }
}

export async function applyProductImport(
  rows: ProductImportRow[],
  fileName: string
): Promise<PreviewResponse> {
  try {
    const supabase = await requireStaff();
    const { data, error } = await supabase.rpc("admin_import_products", {
      p_rows: rows,
      p_apply: true,
      p_file_name: fileName,
    });
    if (error) throw new Error(friendly(error.message));

    revalidatePath("/admin/inventory");
    revalidatePath("/admin/inventory/import");
    revalidatePath("/", "layout");
    return { ok: true, fileName, results: data as ImportResult[] };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Import failed." };
  }
}

export async function addSingleProduct(formData: FormData): Promise<{
  ok: boolean;
  message: string;
  productId?: number;
}> {
  try {
    const supabase = await requireStaff();
    const row: ProductImportRow = {
      row_number: 1,
      sku: String(formData.get("sku") || "").trim(),
      name: String(formData.get("name") || "").trim(),
      price: String(formData.get("price") || "").trim(),
      description: String(formData.get("description") || "").trim(),
      category: String(formData.get("category") || "").trim(),
      quantity: String(formData.get("quantity") || "").trim(),
      low_stock: "",
    };

    const details = collectDetails(formData);
    const { data, error } = await supabase.rpc("admin_create_manual_product", {
      p_row: row,
      p_details: details,
    });
    if (error) throw new Error(error.message);
    if (!data) throw new Error("Could not add the product.");

    revalidatePath("/admin/inventory");
    revalidatePath("/admin/inventory/import");
    return { ok: true, message: "Product added (hidden until you switch it on).", productId: Number(data) };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Could not add the product." };
  }
}

// Reads the detail panels (Amazon link, specifications, part numbers, vehicles) from the form.
function collectDetails(formData: FormData) {
  const values = (key: string) => formData.getAll(key).map((v) => String(v).trim());
  const pairs = (group: string) => {
    const names = values(group + "Name");
    const manual = values(group + "Value").map((value, i) => ({ name: names[i] || "", value }));
    const mode = formData.get(group + "Mode");
    const parsed = parseDetails(
      String(formData.get(group + "Paste") || ""),
      group === "specs",
      mode === "lines" || mode === "mixed" || (group !== "specs" && mode === "numbers") ? mode : "rows",
    );
    if (parsed.errors.length) throw new Error("Check pasted rows. " + parsed.errors[0]);
    return [...manual, ...parsed.rows];
  };
  const bodies = values("vehicleBody");
  const notes = values("vehicleNote");
  const newFields = ["year", "endYear", "make", "model", "engine", "fuel", "trim", "body", "note"];
  const columns = newFields.map((key) => values("new" + key[0].toUpperCase() + key.slice(1)));
  const manualVehicles = columns[0].map((_, i) =>
    Object.fromEntries(newFields.map((key, j) => [key, columns[j][i] || ""])),
  );
  const vehicles = values("vehicleId").map((id, i) => ({ id, body: bodies[i], note: notes[i] }));
  return {
    amazon: String(formData.get("amazon") || "").trim(),
    specs: pairs("specs"),
    oe: pairs("oe"),
    other: pairs("other"),
    vehicles: [...vehicles, ...manualVehicles],
  };
}

export async function updateManualProduct(productId: number, formData: FormData): Promise<{ ok: boolean; message: string }> {
  try {
    if (!Number.isInteger(productId) || productId <= 0) throw new Error("Product not found.");
    const supabase = await requireStaff();
    const price = Number(formData.get("price"));
    if (!Number.isFinite(price) || price < 0) throw new Error("Enter a valid price.");
    const row = {
      name: String(formData.get("name") || "").trim(),
      category: String(formData.get("category") || "").trim(),
      price,
      description: String(formData.get("description") || "").trim(),
      is_active: formData.get("show") === "on",
    };
    const removed = formData
      .getAll("removeFitment")
      .map((v) => Number(v))
      .filter((n) => Number.isInteger(n) && n > 0);
    const { error } = await supabase.rpc("admin_update_manual_product", {
      p_product_id: productId,
      p_row: row,
      p_details: collectDetails(formData),
      p_remove_fitments: removed,
    });
    if (error) {
      throw new Error(
        /admin_update_manual_product|schema cache/.test(error.message)
          ? "Run database/admin_update_manual_product.sql in the Supabase SQL editor first."
          : error.message,
      );
    }

    // Stock and low-stock level
    const { data: inv } = await supabase
      .from("inventory")
      .select("quantity, low_stock_threshold")
      .eq("product_id", productId)
      .maybeSingle();
    const qtyRaw = String(formData.get("quantity") ?? "").trim();
    if (qtyRaw !== "") {
      const qty = Number(qtyRaw);
      if (!Number.isInteger(qty) || qty < 0) throw new Error("Stock must be a whole number, zero or more.");
      if (!inv || Number(inv.quantity) !== qty) await setInventoryQuantity(productId, qty, "Edited on the product page");
    }
    const lowRaw = String(formData.get("threshold") ?? "").trim();
    if (lowRaw !== "") {
      const low = Number(lowRaw);
      if (!inv || Number(inv.low_stock_threshold ?? 5) !== low) await setLowStockLevel(productId, low);
    }

    const { data: prod } = await supabase.from("products").select("slug").eq("id", productId).maybeSingle();
    for (const tag of ["specs", "oe", "interchange", "fitments"]) {
      updateTag(`product-${tag}:${productId}`);
    }
    if (prod?.slug) updateTag(`product:${String(prod.slug).toLowerCase()}`);
    revalidatePath("/admin/inventory");
    revalidatePath(`/admin/inventory/${productId}`);
    revalidatePath("/", "layout");
    return { ok: true, message: "Changes saved." };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Could not save the changes." };
  }
}

export type ManualVehicle = { id: number; label: string };

export async function findManualVehicles(query: string): Promise<ManualVehicle[]> {
  const supabase = await requireStaff();
  if (typeof query !== "string" || query.trim().length < 2 || query.length > 100) return [];
  const { data, error } = await supabase.rpc("admin_find_fitments", { p_query: query.trim() });
  if (error) throw new Error("Vehicle search failed.");
  return data ?? [];
}

export type VehicleFilePreview = {
  ok: boolean;
  error?: string;
  fileName?: string;
  rows?: VehicleFileRow[];
  problems?: string[];
};

// Reads an Excel/CSV list of vehicles that fit a product. Nothing is saved here; the rows ride along with the product form.
export async function previewVehicleFile(formData: FormData): Promise<VehicleFilePreview> {
  try {
    await requireStaff();
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose a file first." };
    if (file.size > 5 * 1024 * 1024) return { ok: false, error: "File is too large (5 MB max)." };
    const all = parseVehicleFile(file.name, await file.arrayBuffer());
    const maxYear = new Date().getFullYear() + 2;
    const FUELS = ["GAS", "DIESEL", "ELECTRIC", "HYBRID", "ALL"];
    const problems: string[] = [];
    const rows: VehicleFileRow[] = [];
    for (const r of all) {
      const y = Number(r.year);
      const ey = r.endYear ? Number(r.endYear) : null;
      const bad =
        !Number.isInteger(y) || y < 1886 || y > maxYear
          ? "Year must be a number like 2020"
          : ey !== null && (!Number.isInteger(ey) || ey < y || ey > maxYear)
            ? "Through year must be a year after Year"
            : !r.make || !r.model || !r.engine || !r.trim
              ? "Make, Model, Engine and Trim are required"
              : r.fuel && !FUELS.includes(r.fuel)
                ? "Fuel must be GAS, DIESEL, ELECTRIC, HYBRID or ALL (or empty)"
                : null;
      if (bad) problems.push(`Row ${r.row_number}: ${bad}`);
      else rows.push(r);
    }
    if (rows.length > 500) return { ok: false, error: "Use up to 500 vehicles per file." };
    if (!rows.length) return { ok: false, error: problems[0] || "No vehicles found in the file.", problems };
    return { ok: true, fileName: file.name, rows, problems };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not read the file." };
  }
}
