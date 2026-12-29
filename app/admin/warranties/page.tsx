import { connection } from "next/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { actor, enabled } from "@/lib/warranty";
import { createAdminClient } from "@/lib/supabase/admin";
import { kinds, stages, type Status } from "@/lib/warranty-model";
import WarrantySummary from "@/components/account/WarrantySummary";
import WarrantyForm from "@/components/account/WarrantyForm";
export const instant = false;
export const metadata = {
  title: "Warranty review",
  robots: { index: false, follow: false },
};
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ order?: string; status?: string; page?: string }>;
}) {
  await connection();
  if (!(await actor(true))) redirect("/");
  const { order = "", status = "", page } = await searchParams;
  const index = Math.max(0, Math.min(100000, parseInt(page || "0") || 0));
  const db = createAdminClient();
  let q = db
    .from("warranties")
    .select(
      "*,orders!inner(order_number,customer_name),order_items(sku,product_name),warranty_events(status,created_at,staff_sent,customer_sent)",
      { count: "exact" },
    )
    .order("updated_at", { ascending: false });
  if (order.trim()) q = q.eq("orders.order_number", order.trim());
  if (Object.hasOwn(stages, status)) q = q.eq("status", status);
  else if (!order && status !== "all")
    q = q.not("status", "in", "(registered,completed)");
  const { data, error, count } = await q.range(index * 10, index * 10 + 9);
  if (error) throw Error("Could not load warranty cases");
  const url = (n: number) =>
    "/admin/warranties?" +
    new URLSearchParams({ order, status, page: String(n) });
  return (
    <main className="max-w-5xl px-4 py-8 lg:pl-[var(--admin-menu-space,0.5rem)]">
      <p className="text-xs font-bold uppercase tracking-widest text-brand">
        After sales
      </p>
      <h1 className="mt-2 text-3xl font-black tracking-tight">
        Warranty review
      </h1>
      <p className="mt-2 text-sm text-zinc-600">
        Check vehicle fit, mileage, part condition and coverage. If photos are
        inconclusive, request a prepaid physical inspection.
      </p>
      {!enabled() && (
        <p className="mt-4 rounded-xl bg-amber-50 p-4 text-sm">
          Online registration and claim uploads are paused until screening is
          configured.
        </p>
      )}
      <form className="my-6 flex flex-wrap gap-3">
        <input
          name="order"
          aria-label="Order number"
          placeholder="Order number"
          defaultValue={order}
          className="rounded-xl border px-3 py-2"
        />
        <select
          name="status"
          aria-label="Status"
          defaultValue={status}
          className="rounded-xl border bg-white px-3 py-2"
        >
          <option value="">Active claims or order lookup</option>
          <option value="all">All records</option>
          {Object.entries(stages).map(([k, v]) => (
            <option key={k} value={k}>
              {v[0]}
            </option>
          ))}
        </select>
        <button className="rounded-full bg-ink px-6 py-2 font-semibold text-white">
          Filter
        </button>
      </form>
      {!count && (
        <p className="rounded-2xl border p-6">No matching warranty cases.</p>
      )}
      {data.map((r) => (
        <article
          key={r.id}
          className="mb-6 rounded-3xl border bg-white p-5 shadow-sm"
        >
          <p className="text-sm font-bold text-brand">
            Order {r.orders.order_number} · {r.orders.customer_name}
          </p>
          <h2 className="mt-1 text-xl font-bold">
            {r.order_items.product_name} · {r.order_items.sku} · Unit {r.unit}
          </h2>
          <WarrantySummary record={r} admin />
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {["baseline", "odometer", "part", "video"]
              .filter((k) => r[k])
              .map((k) => {
                const src = "/api/warranty?id=" + r.id + "&admin=1&kind=" + k;
                const label = kinds[k as keyof typeof kinds];
                return (
                  <figure key={k}>
                    <figcaption className="mb-1 text-sm font-semibold">
                      {label}
                    </figcaption>
                    {k === "video" ? (
                      <video
                        controls
                        preload="metadata"
                        className="max-h-64 w-full rounded-xl bg-black"
                        src={src}
                        aria-label={label}
                      />
                    ) : (
                      <a href={src} target="_blank" rel="noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={src}
                          loading="lazy"
                          alt={label}
                          className="h-52 w-full rounded-xl bg-zinc-100 object-contain"
                        />
                      </a>
                    )}
                  </figure>
                );
              })}
          </div>
          <details className="mt-4 text-sm">
            <summary className="cursor-pointer font-bold">
              History and email delivery
            </summary>
            {r.warranty_events
              .sort((a: { created_at: string }, b: { created_at: string }) =>
                a.created_at.localeCompare(b.created_at),
              )
              .map(
                (e: {
                  status: Status;
                  created_at: string;
                  staff_sent: boolean;
                  customer_sent: boolean;
                }) => (
                  <p key={e.status}>
                    {new Date(e.created_at).toUTCString()} ·{" "}
                    {stages[e.status][0]} · Customer{" "}
                    {e.customer_sent ? "sent" : "pending"} · Team{" "}
                    {e.staff_sent ? "sent" : "pending"}
                  </p>
                ),
              )}
          </details>
          <WarrantyForm
            key={r.status}
            adminStatus={r.status}
            order={r.order_id}
            item={r.item_id}
            unit={r.unit}
          />
        </article>
      ))}
      <nav className="flex gap-4 font-bold">
        {index > 0 && <Link href={url(index - 1)}>Previous</Link>}
        {(count ?? 0) > (index + 1) * 10 && (
          <Link href={url(index + 1)}>Next</Link>
        )}
      </nav>
    </main>
  );
}
