"use server";

import { revalidatePath, updateTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { reviewTag } from "@/lib/product-reviews";

export async function setReviewHidden(id: number, hidden: boolean): Promise<{ ok: true } | { ok: false; error: string }> {
  const supabase = await createClient();
  const { data: role } = await supabase.rpc("current_user_staff_role");
  if (role !== "admin") return { ok: false, error: "Only admins can manage reviews." };
  const { data, error } = await createAdminClient()
    .from("product_reviews")
    .update({ hidden: hidden === true })
    .eq("id", id)
    .select("product_id")
    .maybeSingle();
  if (error || !data) return { ok: false, error: error?.message ?? "That review no longer exists." };
  updateTag(reviewTag(Number(data.product_id)));
  revalidatePath("/admin/reviews");
  return { ok: true };
}
