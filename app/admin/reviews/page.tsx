import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import ReviewsManager, { type AdminReview } from "@/components/admin/ReviewsManager";

export const instant = false;

export const metadata: Metadata = { title: "Reviews", robots: { index: false, follow: false } };

export default async function ReviewsAdminPage() {
  await connection();
  const supabase = await createClient();
  const { data: role } = await supabase.rpc("current_user_staff_role");
  if (role !== "admin") redirect("/admin");

  const { data, error } = await createAdminClient()
    .from("product_reviews")
    .select("id, rating, title, body, display_name, hidden, created_on, order_id, orders(order_number), products(product_name, sku, slug)")
    .order("created_on", { ascending: false })
    .limit(200);

  return (
    <main className="min-h-screen bg-[linear-gradient(180deg,#fff7ed_0%,#ffffff_24%,#fafafa_100%)]">
      <div className="cm-container py-12">
        <p className="cm-eyebrow">Website</p>
        <h1 className="cm-section-title mt-3">Reviews</h1>
        <p className="mt-3 max-w-2xl text-sm text-muted-foreground">
          Written by customers who received the part from us. They show on the product page right away. Hide one if it is abusive or not about the part.
        </p>
        {error ? (
          <p role="alert" className="mt-8 max-w-2xl rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-900">
            Reviews are not set up yet. Run <code>database/product_reviews.sql</code> in the Supabase SQL editor, then reload.
          </p>
        ) : (
          <ReviewsManager reviews={(data ?? []) as unknown as AdminReview[]} />
        )}
      </div>
    </main>
  );
}
