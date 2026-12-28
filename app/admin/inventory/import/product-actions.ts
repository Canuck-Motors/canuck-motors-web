"use server";

import { parseDetails } from "@/lib/parse-product-pairs";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { parseProductFile, parseVehicleFile, type ProductImportRow, type VehicleFileRow } from "@/lib/inventory-import";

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

    const parsed = parseProductFile(file.name, await file.arrayBuffer());
    if (!parsed.length) throw new Error("No product rows were found.");
    if (parsed.length > 5000) throw new Error("Limit is 5,000 rows per upload.");

    let rows = parsed;
    if (formData.get("mode") === "add") {
      // Match the import RPC's case-insensitive SKU lookup. A failed lookup
      // must not turn an addition into a replacement.
      const wanted = new Set(parsed.map(r => r.sku.toLowerCase()));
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
      rows = parsed.map((r) => {
        const cur = current.get(r.sku.toLowerCase());
        const add = Number(r.quantity);
        return cur === undefined || !r.quantity.trim() || !Number.isFinite(add)
          ? r
          : { ...r, quantity: String(Math.max(0, cur + add)) };
      });
    }

    const { data, error } = await supabase.rpc("admin_import_products", {
      p_rows: rows,
      p_apply: false,
      p_file_name: file.name,
    });
    if (error) throw new Error(friendly(error.message));

    return { ok: true, fileName: file.name, rows, results: data as ImportResult[] };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not read the file." };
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

    const values = (key: string) => formData.getAll(key).map(v => String(v).trim());
    const pairs = (group: string) => {
      const names = values(group + "Name");
      const manual = values(group + "Value").map((value, i) => ({ name: names[i] || "", value }));
      const mode = formData.get(group + "Mode");
      const parsed = parseDetails(String(formData.get(group + "Paste") || ""), group === "specs",
        mode === "lines" || mode === "mixed" || (group !== "specs" && mode === "numbers") ? mode : "rows");
      if (parsed.errors.length) throw new Error("Check pasted rows. " + parsed.errors[0]);
      return [...manual, ...parsed.rows];
    };
    const bodies = values("vehicleBody");
    const notes = values("vehicleNote");
    const newFields = ["year","endYear","make","model","engine","fuel","trim","body","note"];
    const columns = newFields.map(key => values("new"+key[0].toUpperCase()+key.slice(1)));
    const manualVehicles = columns[0].map((_,i) => Object.fromEntries(
      newFields.map((key,j) => [key,columns[j][i] || ""])
    ));
    const vehicles = values("vehicleId").map((id, i) => ({ id, body: bodies[i], note: notes[i] }));
    const { data, error } = await supabase.rpc("admin_create_manual_product", {
      p_row: row,
      p_details: {
        amazon: String(formData.get("amazon") || "").trim(),
        specs: pairs("specs"),
        oe: pairs("oe"),
        other: pairs("other"),
        vehicles: [...vehicles, ...manualVehicles],
      },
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
