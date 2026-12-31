"use server";

import { updateTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAmazonRedirectOn } from "@/lib/fulfillment-mode";
import { loadReviewer, reviewTag } from "@/lib/product-reviews";
import { cleanReview } from "@/lib/review-rules";

type Result = { ok: true; key: string; hidden: boolean } | { ok: false; error: string };

// Everything is checked again here: the button being hidden is not protection.
export async function submitReview(input: { productId: number; rating: number; title: string; text: string }): Promise<Result> {
  const productId = Number(input?.productId);
  if (!Number.isInteger(productId) || productId < 1) return { ok: false, error: "This part could not be found." };
  const review = cleanReview(input);
  if (!review.ok) return review;

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { ok: false, error: "Please log in again to post your review." };
  if (await isAmazonRedirectOn()) return { ok: false, error: "Reviews can only be written for parts bought on our site." };

  const reviewer = await loadReviewer(data.user.id, productId);
  if (!reviewer) return { ok: false, error: "Reviews are not available right now. Please try again later." };
  if (reviewer.state !== "delivered") return { ok: false, error: "Only customers who received this part from us can review it." };

  const { data: saved, error } = await createAdminClient()
    .from("product_reviews")
    .upsert(
      {
        product_id: productId,
        owner_id: data.user.id,
        order_id: reviewer.orderId,
        rating: review.rating,
        title: review.title,
        body: review.text,
        display_name: reviewer.name,
        updated_on: new Date().toISOString(),
      },
      { onConflict: "product_id,owner_id" }, // writing again changes your review
    )
    .select("id, hidden")
    .single();
  if (error) {
    console.error("Review could not be saved:", error.message);
    return { ok: false, error: "Your review could not be saved. Please try again." };
  }
  updateTag(reviewTag(productId));
  return { ok: true, key: `site-${saved.id}`, hidden: Boolean(saved.hidden) };
}
