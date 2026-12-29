import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { bucket } from "@/lib/warranty";
import {
  buildReturnLabelPdf,
  pickAddress,
  returnDestination,
  str,
  type ReturnLabelData,
} from "@/lib/return-label";

export const warrantyRef = (id: string) =>
  "WTY-" + id.replace(/-/g, "").slice(0, 8).toUpperCase();

type Addr = Record<string, unknown> | null | undefined;

// Same label as returns, worded for a warranty inspection. Saved as the claim's label file.
export async function createWarrantyLabel(warrantyId: string, actor: string) {
  const db = createAdminClient();
  const { data: w } = await db
    .from("warranties")
    .select(
      "id,item_id,unit,order_id,orders!inner(order_number,customer_name,shipping_address,ship_to),order_items!inner(sku,product_name,product_id,unit_price)",
    )
    .eq("id", warrantyId)
    .single();
  if (!w) throw Error("Warranty not found");
  const o = (Array.isArray(w.orders) ? w.orders[0] : w.orders) as Record<string, unknown>;
  const it = (Array.isArray(w.order_items) ? w.order_items[0] : w.order_items) as Record<string, unknown>;
  let weight: number | null = null;
  const { data: p } = await db
    .from("products")
    .select("weight_kg")
    .eq("id", it.product_id as number)
    .maybeSingle();
  if (p?.weight_kg != null) weight = Math.round((Number(p.weight_kg) + 0.2) * 100) / 100;
  const data: ReturnLabelData = {
    variant: "warranty",
    returnRef: warrantyRef(String(w.id)),
    orderNumber: str(o.order_number),
    createdOn: new Date().toISOString(),
    reason: "warranty inspection",
    from: pickAddress(o.ship_to as Addr, o.shipping_address as Addr, str(o.customer_name)),
    to: returnDestination(),
    items: [
      {
        sku: str(it.sku),
        name: str(it.product_name),
        qty: 1,
        price: it.unit_price == null ? undefined : Number(it.unit_price),
      },
    ],
    weightKg: weight,
  };
  const pdf = buildReturnLabelPdf(data);
  const { data: row, error } = await db
    .from("warranty_files")
    .insert({
      owner_id: actor,
      item_id: w.item_id,
      unit: w.unit,
      kind: "label",
      mime: "application/pdf",
    })
    .select("id")
    .single();
  if (error) throw error;
  const saved = await db.storage
    .from(bucket)
    .upload(row.id, pdf, { contentType: "application/pdf", upsert: false });
  if (saved.error) throw saved.error;
  const ready = await db
    .from("warranty_files")
    .update({ ready: true })
    .eq("id", row.id);
  if (ready.error) throw ready.error;
  return { id: row.id as string, ref: data.returnRef };
}
