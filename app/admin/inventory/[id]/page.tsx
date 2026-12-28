import ProductDeletion from "@/components/admin/ProductDeletion";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AdminNav } from "@/components/AdminNav";
import AddProductForm from "@/components/admin/AddProductForm";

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
    .select("id, product_name, sku, slug, description, price, is_active, amazon_url, product_category_id, product_images(id), inventory(quantity, reserved_quantity, low_stock_threshold)")
    .eq("id", productId)
    .eq("is_delete", false)
    .maybeSingle();
  if (!p) notFound();

  const inv = Array.isArray(p.inventory) ? p.inventory[0] : p.inventory;
  const images = Array.isArray(p.product_images) ? p.product_images.length : 0;


  const [{ data: catRows }, { data: specRows }, { data: oeRows }, { data: otherRows }] = await Promise.all([
    supabase.from("product_categories").select("id, category_name").eq("is_delete", false).order("category_name"),
    supabase.from("product_specifications").select("spec_name, spec_value, sort_order").eq("product_id", productId).order("sort_order"),
    supabase.from("product_oe_numbers").select("oe_brand, oe_number").eq("product_id", productId).order("id"),
    supabase.from("product_interchanges").select("interchange_brand, interchange_number").eq("product_id", productId).order("id"),
  ]);
  const categoryName = (catRows ?? []).find((c) => Number(c.id) === Number(p.product_category_id))?.category_name ?? "";

  // Current vehicles (all of them, page by page)
  type FitRow = {
    id: number;
    comment: string | null;
    body_type: string | null;
    vehicle_fitments: {
      year: { year: number } | null;
      manufacturer: { manufacturer_name: string } | null;
      models: { model_name: string } | null;
      engine_sizes: { engine_name: string } | null;
      trim: { trim_name: string } | null;
    } | null;
  };
  const vehicles: { fitId: number; label: string; body: string; note: string }[] = [];
  for (let from = 0; from < 20000; from += 1000) {
    const { data: fits } = await supabase
      .from("product_fitments")
      .select(
        "id, comment, body_type, vehicle_fitments ( year ( year ), manufacturer ( manufacturer_name ), models ( model_name ), engine_sizes ( engine_name ), trim ( trim_name ) )",
      )
      .eq("product_id", productId)
      .order("id")
      .range(from, from + 999);
    for (const f of (fits ?? []) as unknown as FitRow[]) {
      const v = f.vehicle_fitments;
      if (!v) continue;
      vehicles.push({
        fitId: Number(f.id),
        label: [v.year?.year, v.manufacturer?.manufacturer_name, v.models?.model_name, v.engine_sizes?.engine_name, v.trim?.trim_name]
          .filter(Boolean)
          .join(" "),
        body: f.body_type ?? "",
        note: f.comment ?? "",
      });
    }
    if (!fits || fits.length < 1000) break;
  }
  vehicles.sort((a, b) => a.label.localeCompare(b.label));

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

      <AddProductForm
        categories={(catRows ?? []).map((c) => c.category_name)}
        edit={{
          productId: p.id,
          sku: p.sku,
          name: p.product_name ?? "",
          category: categoryName,
          price: Number(p.price ?? 0),
          quantity: Number(inv?.quantity ?? 0),
          reserved: Number(inv?.reserved_quantity ?? 0),
          threshold: Number(inv?.low_stock_threshold ?? 5),
          description: p.description ?? "",
          isActive: Boolean(p.is_active),
          photoCount: images,
          details: {
            amazon: p.amazon_url ?? "",
            specs: (specRows ?? []).map((r) => ({ name: r.spec_name ?? "", value: r.spec_value ?? "" })),
            oe: (oeRows ?? []).map((r) => ({ name: r.oe_brand ?? "", value: r.oe_number ?? "" })),
            other: (otherRows ?? []).map((r) => ({ name: r.interchange_brand ?? "", value: r.interchange_number ?? "" })),
            vehicles,
          },
        }}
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
