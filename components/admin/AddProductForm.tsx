"use client";

import ManualProductDetails from "@/components/admin/ManualProductDetails";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Eye, EyeOff, Package, ImagePlus, ChevronDown, Check } from "lucide-react";
import { addSingleProduct } from "@/app/admin/inventory/import/product-actions";
import { updateProduct } from "@/app/admin/actions";
import { uploadProductImageFiles } from "@/lib/upload-product-images";

export default function AddProductForm({ categories }: { categories: string[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [publish, setPublish] = useState(false);
  const [photoCount, setPhotoCount] = useState(0);
  const [summary, setSummary] = useState({ sku: "", name: "", price: "", quantity: "0", category: "" });
  const input =
    "mt-1.5 w-full min-w-0 rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-sm font-normal text-ink placeholder:text-zinc-400 focus:border-brand";
  const label = "min-w-0 text-sm font-semibold text-zinc-800";
  const card = "min-w-0 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-6";
  const status = publish ? "Public" : "Hidden";
  const Visibility = publish ? Eye : EyeOff;
  return (
    <form
      onChange={(event) => {
        const element: EventTarget = event.target;
          if (!(element instanceof HTMLInputElement || element instanceof HTMLSelectElement)) return;
        const { name, value } = element;
        if (["name", "sku", "price", "quantity", "category"].includes(name))
          setSummary((prev) => ({ ...prev, [name]: value }));
      }}
      onInvalidCapture={(event) => {
        const parent = (event.target as HTMLElement).closest("details");
        if (parent) parent.open = true;
      }}
      onSubmit={(event) => {
        event.preventDefault();
        if (pending) return;
        const invalid = event.currentTarget.querySelector<HTMLElement>("[data-import-error]");
        if (invalid) {
          const section = invalid.closest("details");
          if (section) section.open = true;
          invalid.focus();
          return;
        }
        const fd = new FormData(event.currentTarget);
        start(async () => {
          setMsg(null);
          // Upload photos separately. Do not send image bytes with the server action.
          const files = (fd.getAll("photos") as File[]).filter((f) => f.size > 0);
          fd.delete("photos");
          const r = await addSingleProduct(fd).catch(() => ({
            ok: false,
            message: "Could not confirm the save. Check inventory before trying again.",
            productId: undefined,
          }));
          if (!r.ok || !r.productId) {
            setMsg({ ok: false, text: r.message });
            return;
          }
          const sku = String(fd.get("sku") || "").trim();
          try {
            if (files.length) {
              const up = await uploadProductImageFiles(r.productId, sku, files);
              if (!up.ok) throw new Error(up.message);
            }
            if (fd.get("show") === "on") {
              await updateProduct(r.productId, {
                name: String(fd.get("name") || "").trim(),
                description: String(fd.get("description") || "").trim(),
                price: Number(fd.get("price")),
                isActive: true,
              });
            }
          } catch (e) {
            setMsg({
              ok: false,
              text: `Product added, but: ${e instanceof Error ? e.message : "photo upload failed"}. Add photos on the next page.`,
            });
            router.push(`/admin/images/${r.productId}`);
            return;
          }
          setMsg({ ok: true, text: "Product added." });
          router.push(`/admin/inventory/${r.productId}`);
        });
      }}
      className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_300px]"
    >
      <div className="min-w-0 space-y-5">
        <section className={card}>
          <h2 className="text-lg font-bold">Product basics</h2>
          <p className="mt-1 text-sm text-zinc-600">
            Fill in the required fields marked <span className="text-brand">*</span>. You can add photos and
            details below.
          </p>
          <div className="mt-5 grid min-w-0 gap-4 sm:grid-cols-2">
            <label className={label + " sm:col-span-2"}>
              Product name <span className="text-brand">*</span>
              <input
                name="name"
                required
                maxLength={255}
                placeholder="e.g. Ceramic front brake pads"
                className={input}
              />
            </label>
            <label className={label}>
              Part number (SKU) <span className="text-brand">*</span>
              <input name="sku" required maxLength={100} placeholder="e.g. CM1044H" className={input} />
            </label>
            <label className={label}>
              Category <span className="text-brand">*</span>
              <select name="category" required className={input}>
                <option value="">Choose a category</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className={label}>
              Price (CAD) <span className="text-brand">*</span>
              <input
                name="price"
                type="number"
                step="0.01"
                min={0}
                required
                placeholder="0.00"
                className={input}
              />
            </label>
            <label className={label}>
              Starting stock
              <input name="quantity" type="number" min={0} defaultValue={0} className={input} />
            </label>
            <label className={label + " sm:col-span-2"}>
              Description <span className="font-normal text-zinc-500">(optional)</span>
              <textarea
                name="description"
                rows={3}
                placeholder="What’s included and what should buyers know?"
                className={input}
              />
            </label>
          </div>
        </section>
        <section className="min-w-0 overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
          <div className="px-4 py-4 sm:px-6">
            <h2 className="text-lg font-bold">
              Product details <span className="text-sm font-normal text-zinc-500">(optional)</span>
            </h2>
            <p className="mt-1 text-sm text-zinc-600">
              Open the sections you need. You can paste multiple specifications and part numbers.
            </p>
          </div>
          <details className="group border-t border-zinc-200">
            <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-4 text-sm font-semibold hover:bg-zinc-50 sm:px-6 [&::-webkit-details-marker]:hidden">
              <ImagePlus size={18} className="text-zinc-500" />
              Photos
              {photoCount > 0 && <span className="rounded-md bg-zinc-100 px-2">{photoCount}</span>}
              <ChevronDown size={17} className="ml-auto group-open:rotate-180" />
            </summary>
            <div className="px-4 pb-5 sm:px-6">
              <input
                name="photos"
                type="file"
                aria-label="Product photos"
                multiple
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setPhotoCount(e.target.files?.length || 0)}
                className="block w-full min-w-0 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-4 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-white file:px-3 file:py-2 file:font-semibold"
              />
              <p className="mt-2 text-xs text-zinc-600">
                JPG, PNG or WebP. The first photo is the main image.
              </p>
            </div>
          </details>
          <ManualProductDetails />
        </section>
      </div>
      <aside className={card + " xl:sticky xl:top-28"}>
        <h2 className="text-lg font-bold">Review product</h2>
        <div className="my-4 flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-zinc-100">
            <Package size={20} />
          </span>
          <div className="min-w-0 break-words">
            <p className="text-sm font-bold">{summary.name.trim() || "New product"}</p>
            <p className="mt-0.5 text-xs text-zinc-600">{summary.sku.trim() || "No SKU yet"}</p>
          </div>
        </div>
        <dl className="space-y-2.5 border-y py-4 text-sm">
          {[
            ["Category", summary.category || "—"],
            ["Price", summary.price ? "CA$" + Number(summary.price).toFixed(2) : "—"],
            ["Stock", (summary.quantity || "0") + " units"],
            ["Photos", String(photoCount)],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4">
              <dt className="text-zinc-600">{k}</dt>
              <dd className="min-w-0 break-words text-right font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-4 flex items-center justify-between text-sm font-semibold">
          Visibility{" "}
          <span
            className={
              "inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs " +
              (publish ? "bg-emerald-50 text-emerald-800" : "bg-zinc-100 text-zinc-700")
            }
          >
            <Visibility size={14} />
            {status}
          </span>
        </div>
        <label className="mt-3 flex cursor-pointer items-start gap-2 text-sm">
          <input
            type="checkbox"
            name="show"
            checked={publish}
            onChange={(e) => setPublish(e.target.checked)}
            className="mt-0.5 size-4 shrink-0 accent-brand"
          />
          <span>Publish immediately</span>
        </label>
        <p className="mt-2 text-xs leading-5 text-zinc-600">
          {publish
            ? "Customers can see this product as soon as it’s saved."
            : "Only staff can see it until you publish it from Inventory."}
        </p>
        <button
          disabled={pending || msg?.ok}
          className="cm-button-primary mt-5 w-full gap-2 disabled:opacity-60"
        >
          <Check size={17} />
          {pending ? "Saving…" : publish ? "Save and publish" : "Save as hidden"}
        </button>
        {msg && (
          <p
            role="status"
            className={
              "mt-3 break-words text-sm font-semibold " + (msg.ok ? "text-emerald-700" : "text-red-700")
            }
          >
            {msg.text}
          </p>
        )}
      </aside>
    </form>
  );
}
