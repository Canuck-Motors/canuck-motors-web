"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { setReviewHidden } from "@/app/admin/reviews/actions";
import StarRating from "@/components/StarRating";

export type AdminReview = {
  id: number; rating: number; title: string | null; body: string; display_name: string; hidden: boolean; created_on: string;
  order_id: string | null; orders: { order_number: string } | null; products: { product_name: string; sku: string | null; slug: string | null } | null;
};

export default function ReviewsManager({ reviews }: { reviews: AdminReview[] }) {
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const change = (r: AdminReview) =>
    start(async () => {
      try {
        const res = await setReviewHidden(r.id, !r.hidden);
        setError(res.ok ? "" : res.error);
      } catch {
        setError("Something went wrong. Please try again.");
      }
    });

  if (!reviews.length) return <p className="mt-8 rounded-[26px] border border-dashed border-black/15 bg-white p-8 text-sm text-muted-foreground">No customer has written a review yet.</p>;
  return (
    <>
      {error && <p role="alert" className="mt-6 rounded-2xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{error}</p>}
      <ul className="mt-8 divide-y divide-black/5 rounded-[26px] border border-black/5 bg-white shadow-[0_16px_46px_rgba(0,0,0,0.06)]">
        {reviews.map((r) => (
          <li key={r.id} className={`flex flex-wrap items-start gap-4 px-6 py-5 ${r.hidden ? "bg-secondary/50" : ""}`}>
            <div className="min-w-0 flex-1 basis-80">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <StarRating rating={r.rating} />
                <Link href={`/product/${r.products?.slug ?? ""}#reviews`} className="text-sm font-bold text-brand hover:underline">{r.products?.sku ?? r.products?.product_name ?? "Product"}</Link>
                {r.hidden && <span className="rounded-full bg-black/10 px-2.5 py-0.5 text-xs font-bold text-ink/70">Hidden</span>}
              </div>
              {r.title && <p className="mt-2 break-words font-black text-ink">{r.title}</p>}
              <p className="mt-1 whitespace-pre-line break-words text-sm leading-6 text-ink/80">{r.body}</p>
              <p className="mt-2 text-xs text-muted-foreground" suppressHydrationWarning>
                {r.display_name} · {new Date(r.created_on).toLocaleDateString("en-CA", { dateStyle: "medium" })}
                {r.order_id && r.orders && <> · <Link href={`/admin/orders?order=${encodeURIComponent(r.orders.order_number)}`} className="font-semibold hover:text-brand">{r.orders.order_number}</Link></>}
              </p>
            </div>
            <button type="button" disabled={busy} onClick={() => change(r)} className="rounded-full border border-black/10 px-4 py-2 text-sm font-bold hover:border-brand hover:text-brand disabled:opacity-60">{r.hidden ? "Show" : "Hide"}</button>
          </li>
        ))}
      </ul>
    </>
  );
}
