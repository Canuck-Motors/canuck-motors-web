import type { SupabaseClient } from "@supabase/supabase-js";

export type OrderDiscount = { label: string; saved: number };

// What an offer took off this order (items still in it), or null. Read separately from the order
// itself, so order pages keep working before database/promo_discount.sql has been run.
export async function loadOrderDiscount(db: Pick<SupabaseClient, "from">, orderId: string): Promise<OrderDiscount | null> {
  const { data, error } = await db
    .from("orders")
    .select("discount_percent, discount_name, order_items(unit_price, original_unit_price, quantity, cancelled_on)")
    .eq("id", orderId)
    .maybeSingle();
  if (error || !data?.discount_percent) return null;
  const items = (data.order_items ?? []) as { unit_price: number; original_unit_price: number | null; quantity: number; cancelled_on: string | null }[];
  const cents = items
    .filter((i) => !i.cancelled_on && i.original_unit_price != null)
    .reduce((t, i) => t + (Math.round(Number(i.original_unit_price) * 100) - Math.round(Number(i.unit_price) * 100)) * Number(i.quantity), 0);
  return cents > 0 ? { label: `${data.discount_name} (${data.discount_percent}% off)`, saved: cents / 100 } : null;
}
