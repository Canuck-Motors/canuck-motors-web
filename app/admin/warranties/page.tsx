import { connection } from "next/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import WarrantyFilters from "@/components/admin/WarrantyFilters";
import { actor, enabled } from "@/lib/warranty";
import { createAdminClient } from "@/lib/supabase/admin";
import { actions, kinds, stages, type Status } from "@/lib/warranty-model";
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
  const term = order.trim().replace(/[%_,()\\]/g, "").slice(0, 40);
  const db = createAdminClient();
  let q = db
    .from("warranties")
    .select(
      "*,orders!inner(order_number,customer_name),order_items(sku,product_name),warranty_events(status,created_at,staff_sent,customer_sent)",
      { count: "exact" },
    )
    .order("updated_at", { ascending: false });
  if (term) q = q.ilike("orders.order_number", "%" + term + "%");
  if (Object.hasOwn(stages, status)) q = q.eq("status", status);
  else if (!term && status !== "all")
    q = q.not("status", "in", "(registered,completed)");
  const { data, error, count } = await q.range(index * 10, index * 10 + 9);
  if (error) throw Error("Could not load warranty cases");
  const url = (n: number) =>
    "/admin/warranties?" +
    new URLSearchParams({ order, status, page: String(n) });
  const options = [
    { value: "", label: "Needs action" },
    { value: "all", label: "All" },
    ...Object.entries(stages).map(([k, v]) => ({ value: k, label: v[0] })),
  ];
  const when = (d: string) =>
    new Date(d).toLocaleString("en-CA", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "America/Vancouver",
    });
  const keys = Object.keys(stages) as Status[];
  return (
    <main className="max-w-5xl px-4 py-8 lg:pl-[var(--admin-menu-space,0.5rem)]">
      <p className="text-xs font-bold uppercase tracking-widest text-brand">
        After sales
      </p>
      <h1 className="mt-2 text-3xl font-black tracking-tight">
        Warranty review
      </h1>
      <p className="mt-2 text-sm text-zinc-600">
        Open a case to see its timeline and the next step. If photos are
        inconclusive, request a physical inspection.
      </p>
      {!enabled() && (
        <p className="mt-4 rounded-xl bg-amber-50 p-4 text-sm">
          Online registration and claim uploads are paused until screening is
          configured.
        </p>
      )}
      <WarrantyFilters order={order} status={status} options={options} />
      {!count && (
        <p className="rounded-2xl border p-6">No matching warranty cases.</p>
      )}
      {data.map((r) => {
        const events = [...r.warranty_events].sort(
          (a: { created_at: string }, b: { created_at: string }) =>
            a.created_at.localeCompare(b.created_at),
        ) as {
          status: Status;
          created_at: string;
          staff_sent: boolean;
          customer_sent: boolean;
        }[];
        const needs = ["submitted", "received"].includes(r.status);
        return (
          <details
            key={r.id}
            open={count === 1}
            className="group mb-3 rounded-2xl border bg-white shadow-sm"
          >
            <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 p-4 [&::-webkit-details-marker]:hidden">
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-brand">
                  Order {r.orders.order_number} · {r.orders.customer_name}
                </span>
                <span className="block truncate font-bold">
                  {r.order_items.product_name} · {r.order_items.sku} · Unit{" "}
                  {r.unit}
                </span>
              </span>
              <span
                className={`rounded-full px-3 py-1 text-xs font-black ${
                  needs ? "bg-brand text-white" : "bg-zinc-100 text-ink"
                }`}
              >
                {stages[r.status as Status][0]}
              </span>
              <span className="text-xs text-zinc-500">{when(r.updated_at)}</span>
              <span
                aria-hidden="true"
                className="text-zinc-400 transition group-open:rotate-180"
              >
                ▾
              </span>
            </summary>
            <div className="space-y-6 border-t p-5">
              <WarrantySummary record={r} admin />
              <section>
                <h3 className="text-xs font-bold uppercase tracking-widest text-zinc-500">
                  Timeline
                </h3>
                <ol className="relative ml-2 mt-4 border-l border-black/10 pl-7">
                  {events.map((e, i) => {
                    const last = i === events.length - 1;
                    return (
                      <li key={e.status} className="relative pb-6 last:pb-0">
                        <span
                          aria-hidden="true"
                          className={`absolute -left-[34px] top-1 h-4 w-4 rounded-full ring-4 ring-white ${
                            last && r.status !== "completed" ? "bg-brand" : "bg-emerald-500"
                          }`}
                        />
                        <p className="font-black">
                          {stages[e.status][0]}
                          {last && (
                            <span className="ml-2 rounded-full bg-brand/10 px-2 py-0.5 text-[11px] font-bold text-brand">
                              Current
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-zinc-500">
                          {when(e.created_at)} · Customer email{" "}
                          {e.customer_sent ? "sent" : "pending"} · Team email{" "}
                          {e.staff_sent ? "sent" : "pending"}
                        </p>
                      </li>
                    );
                  })}
                  {Object.keys(actions[r.status as Status] ?? {}).length > 0 && (
                    <li className="relative pt-6">
                      <span
                        aria-hidden="true"
                        className="absolute -left-[34px] top-7 h-4 w-4 rounded-full bg-white ring-4 ring-white outline outline-2 -outline-offset-2 outline-zinc-300"
                      />
                      <a
                        href={"#act-" + r.id}
                        className="text-sm font-bold text-brand underline"
                      >
                        Next: choose an action below ↓
                      </a>
                    </li>
                  )}
                </ol>
              </section>
              {["baseline", "odometer", "part", "video"].some((k) => r[k]) && (
                <details open className="rounded-xl bg-zinc-50 p-4">
                  <summary className="cursor-pointer text-sm font-bold">
                    Photos and video
                  </summary>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    {["baseline", "odometer", "part", "video"]
                      .filter((k) => r[k])
                      .map((k) => {
                        const src =
                          "/api/warranty?id=" + r.id + "&admin=1&kind=" + k;
                        const label = kinds[k as keyof typeof kinds];
                        return (
                          <figure key={k}>
                            <figcaption className="mb-1 text-sm font-semibold">
                              {label}
                            </figcaption>
                            {k === "video" ? (
                              <video
                                controls
                                preload="none"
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
                </details>
              )}
              <div id={"act-" + r.id} className="scroll-mt-24">
              <WarrantyForm
                key={r.status}
                adminStatus={r.status}
                order={r.order_id}
                item={r.item_id}
                unit={r.unit}
              />
              </div>
            </div>
          </details>
        );
      })}
      <nav className="flex gap-4 font-bold">
        {index > 0 && <Link href={url(index - 1)}>Previous</Link>}
        {(count ?? 0) > (index + 1) * 10 && (
          <Link href={url(index + 1)}>Next</Link>
        )}
      </nav>
    </main>
  );
}
