import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import OffersManager from "@/components/admin/OffersManager";
import type { AdminPromo } from "@/lib/promo";

export const instant = false;
export const maxDuration = 60;

export const metadata: Metadata = {
  title: "Offers",
  robots: { index: false, follow: false },
};

export default async function OffersAdminPage() {
  await connection();
  const supabase = await createClient();
  const { data: role } = await supabase.rpc("current_user_staff_role");
  if (role !== "admin") redirect("/admin");

  const { data, error } = await createAdminClient()
    .from("promotions")
    .select("*")
    .order("starts_at", { ascending: false })
    .limit(50);

  return (
    <main className="min-h-screen bg-[linear-gradient(180deg,#fff7ed_0%,#ffffff_24%,#fafafa_100%)]">
      <div className="cm-container py-12">
        <p className="cm-eyebrow">Website</p>
        <h1 className="cm-section-title mt-3">Offers</h1>
        <p className="mt-3 max-w-2xl text-sm text-muted-foreground">
          Describe a sale and the AI writes the banners. Offers start and stop by themselves at the times you choose. Only one can be live at a time.
        </p>
        <p className="mt-4 max-w-2xl rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          The checkout discount comes off every part in the cart, not shipping. It starts and stops with the banner.
        </p>
        {error && (
          <p role="alert" className="mt-4 max-w-2xl rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            Offers can&apos;t be saved yet. Run <code>database/promotions.sql</code> in the Supabase SQL editor, then reload.
          </p>
        )}
        <OffersManager offers={(data ?? []) as AdminPromo[]} />
      </div>
    </main>
  );
}
