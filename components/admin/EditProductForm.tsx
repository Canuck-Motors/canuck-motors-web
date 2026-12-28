"use client";

import Link from "next/link";
import { useActionState } from "react";
import { CircleAlert, CircleCheck } from "lucide-react";
import { saveProductAll, type SaveState } from "@/app/admin/actions";

const field = "mt-1 w-full rounded-lg border border-black/10 px-3 py-2.5 font-normal";

export default function EditProductForm({
  productId,
  name,
  price,
  description,
  hidden,
  quantity,
  reserved,
  threshold,
}: {
  productId: number;
  name: string;
  price: number;
  description: string;
  hidden: boolean;
  quantity: number;
  reserved: number;
  threshold: number;
}) {
  const [state, action, pending] = useActionState<SaveState, FormData>(saveProductAll.bind(null, productId), null);

  return (
    <form
      action={action}
      className="max-w-3xl space-y-5 rounded-[26px] border border-black/5 bg-white p-6 shadow-[0_16px_46px_rgba(0,0,0,0.06)]"
    >
      <h2 className="text-lg font-black text-ink">Product details</h2>
      <label className="block text-sm font-semibold text-ink">
        Name
        <input name="name" required defaultValue={name} className={field} />
      </label>
      <label className="block text-sm font-semibold text-ink">
        Price (CAD)
        <input name="price" type="number" step="0.01" min={0} required defaultValue={price} className={`${field} max-w-48`} />
      </label>
      <label className="block text-sm font-semibold text-ink">
        Description
        <textarea name="description" rows={8} defaultValue={description} className={field} />
      </label>

      <h2 className="border-t pt-5 text-lg font-black text-ink">Stock</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-semibold text-ink">
          Units in stock
          <input name="quantity" type="number" min={0} step={1} required defaultValue={quantity} className={field} />
          <span className="mt-1 block text-xs font-normal text-muted-foreground">
            {reserved} reserved by open orders.
          </span>
        </label>
        <label className="block text-sm font-semibold text-ink">
          Low-stock warning at
          <input name="threshold" type="number" min={0} step={1} required defaultValue={threshold} className={field} />
          <span className="mt-1 block text-xs font-normal text-muted-foreground">
            Flagged as low when available stock is at or below this.
          </span>
        </label>
      </div>

      <label className="flex items-center gap-3 border-t pt-5 text-sm font-semibold text-ink">
        <input type="checkbox" name="hidden" defaultChecked={hidden} className="h-5 w-5 accent-[var(--brand,#d62828)]" />
        Hide this product on the website
      </label>

      {state && (
        <p
          role={state.ok ? "status" : "alert"}
          className={`flex items-start gap-2 rounded-xl px-4 py-3 text-sm font-bold ${state.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}
        >
          {state.ok ? <CircleCheck className="mt-0.5 h-4 w-4 shrink-0" /> : <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />}
          {state.message}
        </p>
      )}

      <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-3 rounded-full border border-black/10 bg-white/95 p-2 shadow-lg backdrop-blur">
        <button
          disabled={pending}
          className="rounded-full bg-brand px-7 py-2.5 text-sm font-bold text-white hover:bg-brand-dark disabled:opacity-60"
        >
          {pending ? "Saving…" : "Save all changes"}
        </button>
        <Link href="/admin/inventory" className="rounded-full px-5 py-2.5 text-sm font-semibold text-zinc-700 hover:bg-zinc-100">
          Back to inventory
        </Link>
      </div>
    </form>
  );
}
