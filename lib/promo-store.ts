import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import { offerName, parseContent, safeLink, type Discount, type Promo } from "@/lib/promo";

/** The offer running right now (newest first), or null. The database only returns running offers. */
export async function getActivePromo(): Promise<Promo | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("promo");
  const { data, error } = await createPublicClient()
    .from("promotions")
    .select("id, content, link, show_sign, show_home, starts_at, ends_at, updated_at")
    .order("starts_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !data) return null; // no offer, or database/promotions.sql not run yet
  const content = parseContent(data.content);
  return content ? ({ ...data, content, link: safeLink(data.link) ?? "/products" } as Promo) : null;
}

/** The discount checkout gives right now. Never cached, so it stops the moment the offer ends. */
export async function getLiveDiscount(): Promise<Discount | null> {
  const { data, error } = await createPublicClient()
    .from("promotions")
    .select("content, discount_percent, ends_at")
    .order("starts_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !data?.discount_percent) return null; // no discount, or database/promo_discount.sql not run yet
  return { percent: Number(data.discount_percent), name: offerName(data.content ?? {}), ends_at: String(data.ends_at) };
}
