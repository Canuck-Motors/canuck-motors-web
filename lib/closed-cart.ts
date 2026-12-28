import { createAdminClient } from "@/lib/supabase/admin";
import type { SupabaseClient } from "@supabase/supabase-js";

export const CLOSED_CATEGORY_MESSAGE =
  "We have closed a category in your cart. Please remove those items to continue.";

// Cart items whose category the admin switched off (works with the signed-in customer's client).
export async function closedCartItems(
  supabase: SupabaseClient,
  cartId: number | string,
): Promise<{ itemId: number; productId: number; category: string }[]> {
  const { data: off } = await createAdminClient()
    .from("product_categories")
    .select("id, category_name")
    .eq("is_active", false)
    .eq("is_delete", false);
  if (!off?.length) return [];
  const names = new Map(off.map((c) => [Number(c.id), String(c.category_name)]));
  const { data: items } = await supabase.from("cart_items").select("id, product_id").eq("cart_id", cartId);
  if (!items?.length) return [];
  const { data: prods } = await supabase
    .from("products")
    .select("id, product_category_id")
    .in("id", items.map((i) => i.product_id));
  const catOf = new Map((prods ?? []).map((p) => [Number(p.id), Number(p.product_category_id)]));
  return items
    .filter((i) => names.has(catOf.get(Number(i.product_id)) ?? -1))
    .map((i) => ({
      itemId: Number(i.id),
      productId: Number(i.product_id),
      category: names.get(catOf.get(Number(i.product_id)) as number) as string,
    }));
}
