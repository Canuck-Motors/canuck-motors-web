"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function changeProductDeletion(id: number, sku: string, deleted: boolean) {
  if (!Number.isSafeInteger(id) || id < 1 || typeof sku !== "string" || typeof deleted !== "boolean") {
    return "Invalid product selection.";
  }
  const db = await createClient();
  const { data, error } = await db.rpc("admin_set_product_deleted", {
    p_id: id, p_sku: sku, p_deleted: deleted,
  });
  if (error || !data) return error?.message || "Unable to change the product.";
  revalidatePath("/", "layout");
  return null;
}
