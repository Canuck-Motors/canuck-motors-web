import ProductDeletion from "@/components/admin/ProductDeletion";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AdminNav } from "@/components/AdminNav";
import EditProductForm from "@/components/admin/EditProductForm";

export const instant = false;

export const metadata: Metadata = {
  title: "Edit Product",
  robots: { index: false, follow: false },
};

export default async function EditProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const productId = Number(id);
  if (!Number.isInteger(productId)) notFound();

  const supabase = await createClient();
  const { data: role } = await supabase.rpc("current_user_staff_role");
  if (!role) redirect("/");

  const { data: p } = await supabase
    .from("products")
    .select("id, product_name, sku, slug, description, price, is_active, product_images(id), inventory(quantity, reserved_quantity, low_stock_threshold)")
    .eq("id", productId)
    .eq("is_delete", false)
    .maybeSingle();
  if (!p) notFound();

  const inv = Array.isArray(p.inventory) ? p.inventory[0] : p.inventory;
  const images = Array.isArray(p.product_images) ? p.product_images.length : 0;


  const { data: history } = await supabase.rpc("admin_stock_history", { p_product_id: productId });
  const log = (history ?? []) as {
    old_quantity: number | null;
    new_quantity: number;
    reason: string | null;
    changed_on: string;
    staff_email: string | null;
  }[];

  const field = "mt-1 w-full rounded-lg border border-black/10 px-3 py-2.5 font-normal";

  return (
    <main className="cm-container space-y-6 py-10">
      <AdminNav />
      <Link href="/admin/inventory" className="text-sm font-semibold text-brand hover:underline">
        Back to inventory
      </Link>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-ink">Edit product</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Part number: {p.sku} · {images} image{images === 1 ? "" : "s"} · {inv?.quantity ?? 0} in stock
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href={`/admin/images/${p.id}`}
            className="rounded-full border border-black/10 px-4 py-2 text-sm font-semibold hover:border-brand hover:text-brand"
          >
            Manage images
          </Link>
          <Link
            href={`/product/${p.slug ?? p.id}`}
            target="_blank"
            className="rounded-full border border-black/10 px-4 py-2 text-sm font-semibold hover:border-brand hover:text-brand"
          >
            View on website
          </Link>
        </div>
      </div>

      <EditProductForm
        productId={p.id}
        name={p.product_name ?? ""}
        price={Number(p.price ?? 0)}
        description={p.description ?? ""}
        hidden={!p.is_active}
        quantity={Number(inv?.quantity ?? 0)}
        reserved={Number(inv?.reserved_quantity ?? 0)}
        threshold={Number(inv?.low_stock_threshold ?? 5)}
      />
      {role === "admin" && <section className="max-w-3xl rounded-2xl border border-red-100 bg-white p-5">
        <h2 className="font-bold">Delete product</h2>
        <p className="text-sm text-muted-foreground">Remove this listing while keeping its SKU, order history and product details.</p>
        <ProductDeletion id={p.id} sku={p.sku} name={p.product_name} leaveEditor />
      </section>}

      <section className="max-w-3xl rounded-[26px] border border-black/5 bg-white p-6 shadow-[0_16px_46px_rgba(0,0,0,0.06)]">
        <h2 className="text-lg font-black text-ink">Stock history</h2>
        {log.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">No changes recorded yet.</p>
        ) : (
          <table className="mt-3 w-full text-left text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th className="py-2">When</th>
                <th className="py-2">Change</th>
                <th className="py-2">Reason</th>
                <th className="py-2">By</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {log.map((h, i) => (
                <tr key={i}>
                  <td className="py-2">{new Date(h.changed_on).toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" })}</td>
                  <td className="py-2 font-semibold">
                    {h.old_quantity ?? "?"} → {h.new_quantity}
                  </td>
                  <td className="py-2 text-muted-foreground">{h.reason}</td>
                  <td className="py-2 text-muted-foreground">{h.staff_email ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </main>
  );
}
