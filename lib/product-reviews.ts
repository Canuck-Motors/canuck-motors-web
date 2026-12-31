import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { reviewsForSku, reviewUrl } from "@/lib/amazon-reviews";
import { purchaseState, publicName, type BoughtItem, type ReviewView } from "@/lib/review-rules";

export const reviewTag = (productId: number) => `product-reviews:${productId}`;

/** Every review people can read for a part: our own customers first by date, together with the Amazon.ca ones. */
export async function getProductReviews(productId: number, sku: string | null): Promise<ReviewView[]> {
  const amazon: ReviewView[] = reviewsForSku(sku).map((r, i) => ({
    key: `amazon-${r.id ?? i}`,
    source: "amazon",
    name: r.name,
    rating: r.rating,
    date: r.date,
    title: r.title,
    text: r.text,
    badge: r.type === "vine" ? "Vine review" : "Verified Purchase",
    url: reviewUrl(r),
  }));
  return [...(await getSiteReviews(productId)), ...amazon].sort((a, b) => b.date.localeCompare(a.date));
}

async function getSiteReviews(productId: number): Promise<ReviewView[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(reviewTag(productId));
  const { data, error } = await createAdminClient()
    .from("product_reviews")
    .select("id, rating, title, body, display_name, created_on")
    .eq("product_id", productId)
    .eq("hidden", false)
    .order("created_on", { ascending: false })
    .limit(200);
  if (error) {
    cacheLife("seconds"); // table not made yet, or a hiccup: look again soon
    return [];
  }
  return (data ?? []).map((r) => ({
    key: `site-${r.id}`,
    source: "site" as const,
    name: String(r.display_name),
    rating: Number(r.rating),
    date: new Date(r.created_on).toLocaleDateString("en-CA", { timeZone: "America/Vancouver" }), // YYYY-MM-DD
    title: String(r.title ?? ""),
    text: String(r.body),
    badge: "Verified Purchase",
  }));
}

export type MyReview = { key: string; rating: number; title: string; text: string; hidden: boolean };
export type Reviewer = { state: "none" | "waiting" | "delivered"; orderId: string | null; name: string; mine: MyReview | null };

/** What this signed-in customer may do with this part. Read live from their orders, never cached. null = reviews are not set up yet. */
export async function loadReviewer(authUserId: string, productId: number): Promise<Reviewer | null> {
  const db = createAdminClient();
  const [{ data: mine, error }, { data: profile }] = await Promise.all([
    db.from("product_reviews").select("id, rating, title, body, hidden").eq("product_id", productId).eq("owner_id", authUserId).maybeSingle(),
    db.from("users").select("id, first_name, last_name").eq("auth_user_id", authUserId).maybeSingle(),
  ]);
  if (error) return null;
  let bought: BoughtItem[] = [];
  if (profile) {
    const { data } = await db
      .from("order_items")
      .select("cancelled_on, orders!inner(id, status, payment_status, fulfillment_status, user_id)")
      .eq("product_id", productId)
      .eq("orders.user_id", profile.id)
      .limit(100);
    bought = (data ?? []) as unknown as BoughtItem[];
  }
  return {
    ...purchaseState(bought),
    name: publicName(profile?.first_name, profile?.last_name),
    mine: mine
      ? { key: `site-${mine.id}`, rating: Number(mine.rating), title: String(mine.title ?? ""), text: String(mine.body), hidden: Boolean(mine.hidden) }
      : null,
  };
}
