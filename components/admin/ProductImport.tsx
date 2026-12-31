"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowRight, CircleAlert, CircleCheck, Download, FileSpreadsheet, ImageIcon, Sparkles } from "lucide-react";
import {
  applyProductImport,
  previewProductImport,
  saveImportDetails,
  type ImportResult,
} from "@/app/admin/inventory/import/product-actions";
import type { ProductImportRow } from "@/lib/inventory-import";
import type { ImportDetails } from "@/lib/import-details";
import { skuKey } from "@/lib/import-autofill";

const TEMPLATE = "SKU,Quantity\n";

/** "3 specifications, 113 vehicles" */
function summary(d?: ImportDetails) {
  if (!d) return "";
  const cars = d.vehicles.reduce((n, v) => n + Number(v.endYear || v.year) - Number(v.year) + 1, 0);
  return [[d.specs.length, "specification"], [d.oe.length, "OE number"], [d.other.length, "other number"], [cars, "vehicle"], [d.amazon ? 1 : 0, "Amazon link"]]
    .filter(([n]) => n)
    .map(([n, word]) => `${n} ${word}${n === 1 ? "" : "s"}`)
    .join(", ");
}

const explain = (m: string | null) =>
  m && /Name is required for a new product/.test(m)
    ? "New SKU. Include a Price to add this product."
    : m;

function download(name: string, text: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

/** newParts: the "Add many products" panel. It only adds parts; without it, the file updates stock. */
export default function ProductImport({ newParts = false }: { newParts?: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState(newParts ? "new" : "replace");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [file, setFile] = useState<{ name: string; rows: ProductImportRow[]; notes: Record<number, string[]>; skipped: ImportResult[]; details: Record<string, ImportDetails>; warnings: string[]; newVehicles: string[]; matchedEngines: string[] } | null>(null);
  const [results, setResults] = useState<ImportResult[] | null>(null);
  const [done, setDone] = useState(false);
  const [progress, setProgress] = useState("");
  const [unsaved, setUnsaved] = useState<{ id: number; sku: string; message: string }[]>([]);

  const count = (a: string) => (results ?? []).filter((r) => r.action === a).length;
  const quantities = new Map(file?.rows.map((r) => [r.row_number, r.quantity] as const));
  const errors = (results ?? []).filter((r) => r.action === "error");

  return (
    <section className={newParts ? "min-w-0" : "min-w-0 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-6"}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">
          {done ? (newParts ? "Products added" : "Stock updated") : file ? "Check, then confirm" : newParts ? "Upload your file" : "Import stocks"}
        </h2>
        <ol className="flex items-center gap-2 text-xs font-semibold text-zinc-500">
          {["1. Upload", "2. Check", "3. Done"].map((label, i) => {
            const step = done ? 2 : file ? 1 : 0;
            return (
              <li
                key={label}
                className="flex items-center gap-2"
                aria-current={i === step ? "step" : undefined}
              >
                {i > 0 && <ArrowRight size={13} />}
                <span className={i === step ? "rounded-full bg-brand-tint px-3 py-1.5 text-brand-dark" : ""}>
                  {label}
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      {!file && (
        <form
          className="mt-5 grid min-w-0 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_300px]"
          onSubmit={(event) => {
            event.preventDefault();
            if (pending) return;
            const fd = new FormData(event.currentTarget);
            start(async () => {
              setError(null);
              try {
                const r = await previewProductImport(fd);
                if (!r.ok) {
                  setError(r.error || "Could not read the file.");
                  return;
                }
                setFile({ name: r.fileName || "import", rows: r.rows || [], notes: r.notes || {}, details: r.details || {}, warnings: r.warnings || [], newVehicles: r.newVehicles || [], matchedEngines: r.matchedEngines || [], skipped: (r.results || []).filter((x) => x.action === "error") });
                setResults(r.results || []);
              } catch {
                setError("The preview failed. Check the file and try again.");
              }
            });
          }}
        >
          <fieldset className="min-w-0 space-y-5" disabled={pending}>
            <label className="block rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-5">
              <span className="flex items-center gap-2 text-sm font-bold">
                <FileSpreadsheet size={19} className="text-brand" />
                1. Choose your file
              </span>
              <span className="mt-1 block text-xs text-zinc-600">
                Excel (.xlsx) or CSV · Up to 5,000 rows · {newParts ? "Use the template on this page" : "SKU and Quantity"}
              </span>
              <input
                type="file"
                name="file"
                required
                accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                className="mt-4 block w-full min-w-0 text-sm file:mr-3 file:cursor-pointer file:rounded-lg file:border file:border-zinc-200 file:bg-white file:px-3 file:py-2 file:font-semibold"
              />
            </label>
            {newParts ? <input type="hidden" name="mode" value="new" /> : (
              <label className="block text-sm font-bold">
                2. What should happen to the stock?
                <select
                  name="mode"
                  value={mode}
                  onChange={(e) => setMode(e.target.value)}
                  className="mt-2 block w-full min-w-0 rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-sm font-normal text-ink focus:border-brand sm:max-w-md"
                >
                  <option value="replace">Replace stock (stock count)</option>
                  <option value="add">Add to stock (new units arrived)</option>
                </select>
                <span className="mt-2 block text-xs font-normal text-zinc-600">
                  Example: you have 10 and the file says 3. New stock: <strong className="text-ink">{mode === "add" ? 13 : 3}</strong>
                </span>
              </label>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <button disabled={pending} className="cm-button-primary gap-2 disabled:opacity-60">
                {pending ? "Checking…" : `${newParts ? 2 : 3}. Check my file`}
                <ArrowRight size={16} />
              </button>
              <p className="text-xs text-zinc-600">Nothing changes until you confirm on the next step.</p>
            </div>
          </fieldset>
          <aside className="min-w-0 rounded-xl bg-zinc-50 p-4 text-sm leading-6 text-zinc-600">
            {newParts ? <>
            <h3 className="font-bold text-ink">Prepare your file</h3>
            <p className="mb-3 mt-2">One row for each product. Only SKU, Category, Price and Quantity are needed.</p>
            <a
              href="/templates/new-products.xlsx"
              download="new-products.xlsx"
              className="flex items-center gap-2 font-semibold text-brand-dark hover:underline"
            >
              <Download size={15} />
              Download the Excel template
            </a>
            <p className="mt-4 font-bold text-ink">Optional columns</p>
            <p>To write more than one in a cell, put <strong>;</strong> between them.</p>
            <dl className="mt-2 space-y-2 text-xs leading-5" data-no-translate>
              {[
                ["Specifications", "Weight: 1.8 kg; Position: Front"],
                ["OE Part Numbers", "Honda 19200-P0A; Kia 25100"],
                ["Other Part Numbers", "GMB 146-7290"],
                ["Vehicles", "2012-2015, Hyundai, Accent, 1.6L L4 GAS, GLS"],
              ].map(([k, v]) => (
                <div key={k} className="rounded-lg bg-white p-2">
                  <dt className="font-bold text-ink">{k}</dt>
                  <dd className="break-words">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3">The name is made for you, and small category spelling mistakes are fixed. New products start hidden.</p>
            </> : <>
            <h3 className="font-bold text-ink">Prepare your file</h3>
            <p className="mt-2">Your file needs just two columns:</p>
            <table className="my-3 w-full overflow-hidden rounded-lg bg-white text-left text-xs">
              <thead>
                <tr className="border-b">
                  <th className="p-2">SKU</th>
                  <th className="p-2">Quantity</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="p-2">CM1044H</td>
                  <td className="p-2">3</td>
                </tr>
              </tbody>
            </table>
            <button
              type="button"
              onClick={() => download("stock-template.csv", TEMPLATE)}
              className="flex items-center gap-2 font-semibold text-brand-dark hover:underline"
            >
              <Download size={15} />
              Download an empty template
            </button>
            <a
              className="mt-2 flex items-center gap-2 font-semibold text-brand-dark hover:underline"
              href="/admin/inventory/import/export"
              download
            >
              <Download size={15} />
              Download today’s stock (edit it and upload)
            </a>
            <p className="mt-4 border-t pt-3">
              Adding new products? Use{" "}
              <a href="#product" className="font-semibold text-brand-dark hover:underline">Add a product</a>.
            </p>
            </>}
          </aside>
        </form>
      )}

      {file && (
        <p className="mt-3 break-words text-sm text-zinc-600">
          <strong className="text-ink">{file.name}</strong> ·{" "}
          {newParts ? "New products" : mode === "add" ? "Add to stock" : "Replace stock"} · {file.rows.length} rows
        </p>
      )}
      {error && (
        <p role="alert" className="mt-4 text-sm font-semibold text-red-600">
          {error}
        </p>
      )}

      {results && (
        <div className="mt-6">
          {done && (
            <div
              role="status"
              className="mb-4 flex items-start gap-3 rounded-2xl bg-emerald-600 p-4 text-white"
            >
              <CircleCheck className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <p className="font-bold">
                {!newParts && `${count("update")} SKU${count("update") === 1 ? "" : "s"} updated`}
                {(newParts || count("create") > 0) &&
                  `${newParts ? "" : ", "}${count("create")} new product${count("create") === 1 ? "" : "s"} created`}
                {errors.length > 0 &&
                  `. ${errors.length} row${errors.length === 1 ? "" : "s"} skipped (see below)`}
                .
              </p>
            </div>
          )}
          <div className={`grid gap-2 ${newParts ? "grid-cols-2" : "grid-cols-3"}`}>
            <div className="rounded-2xl bg-emerald-50 p-2 sm:p-4">
              <p className="text-sm text-emerald-700">{done ? "Created" : "Will create"}</p>
              <p className="text-xl sm:text-3xl font-black text-emerald-900">{count("create")}</p>
            </div>
            <div hidden={newParts} className="rounded-2xl bg-secondary/60 p-2 sm:p-4">
              <p className="text-sm text-muted-foreground">{done ? "Updated" : "Will update"}</p>
              <p className="text-xl sm:text-3xl font-black text-ink">{count("update")}</p>
            </div>
            <div className="rounded-2xl bg-red-50 p-2 sm:p-4">
              <p className="text-sm text-red-700">Errors</p>
              <p className="text-xl sm:text-3xl font-black text-red-900">{errors.length}</p>
            </div>
          </div>

          {!done && file && (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={pending || count("create") + count("update") === 0}
                onClick={() =>
                  start(async () => {
                    setError(null);
                    const r = await applyProductImport(file.rows, file.name).catch(() => null);
                    if (!r) {
                      setError("Could not confirm the import. Check history before retrying.");
                      return;
                    }
                    if (!r.ok) {
                      setError(r.error ?? "Import failed.");
                      return;
                    }
                    // Then the specifications, part numbers and vehicles, a few products at a time
                    const byRow = new Map(file.rows.map((x) => [x.row_number, x]));
                    const items = (r.results ?? []).flatMap((x) => {
                      const details = file.details[skuKey(x.sku ?? "")];
                      const row = byRow.get(x.row);
                      return x.action === "create" && x.product_id && row && details ? [{ productId: x.product_id, row, details }] : [];
                    });
                    const missed: typeof unsaved = [];
                    for (let i = 0; i < items.length; i += 5) {
                      setProgress(`Saving details ${i + 1} of ${items.length}. Keep this page open.`);
                      const batch = items.slice(i, i + 5);
                      const saved = await saveImportDetails(batch).catch(() => null);
                      for (const item of batch) {
                        const message = saved?.ok
                          ? saved.failed.find((f) => f.productId === item.productId)?.message
                          : (saved?.error ?? "Could not confirm the save.");
                        if (message) missed.push({ id: item.productId, sku: item.row.sku, message });
                      }
                    }
                    setProgress("");
                    setUnsaved(missed);
                    // Rows that failed the check were never sent, so keep showing them
                    const sent = new Set((r.results ?? []).map((x) => x.row));
                    setResults([...(r.results ?? []), ...file.skipped.filter((x) => !sent.has(x.row))]);
                    setDone(true);
                    router.refresh();
                  })
                }
                className="cm-button-primary disabled:opacity-60"
              >
                {pending ? progress || "Importing..." : `Confirm import (${count("create") + count("update")} products)`}
              </button>
              {errors.length > 0 && (
                <span className="text-sm text-muted-foreground">Rows with errors are skipped.</span>
              )}
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  setError(null);
                  setResults(null);
                  setFile(null);
                }}
                className="text-sm font-semibold underline"
              >
                Back to upload
              </button>
            </div>
          )}

          {!done && file && Object.keys(file.notes).length > 0 && (
            <p className="mt-4 flex items-start gap-2.5 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                <strong>{Object.keys(file.notes).length} row{Object.keys(file.notes).length === 1 ? " was" : "s were"} filled in or corrected for you.</strong>{" "}
                Check the notes below before you confirm.
              </span>
            </p>
          )}

          {!done && file && file.newVehicles.length > 0 && (
            <div className="mt-4 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
              <p className="font-bold">
                {file.newVehicles.length} vehicle name{file.newVehicles.length === 1 ? " is" : "s are"} new to your store. Check the spelling.
              </p>
              <p className="mt-1">If you confirm, they are added exactly as written.</p>
              <ul className="mt-2 max-h-48 list-disc space-y-0.5 overflow-auto pl-5" data-no-translate>
                {file.newVehicles.slice(0, 200).map((v) => <li key={v}>{v}</li>)}
              </ul>
              {file.newVehicles.length > 200 && <p className="mt-1">And {file.newVehicles.length - 200} more.</p>}
            </div>
          )}

          {!done && file && file.matchedEngines.length > 0 && (
            <details className="mt-4 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
              <summary className="cursor-pointer font-bold">
                {file.matchedEngines.length} engine name{file.matchedEngines.length === 1 ? " was" : "s were"} matched to your store. Click to check.
              </summary>
              <ul className="mt-2 max-h-48 list-disc space-y-0.5 overflow-auto pl-5" data-no-translate>
                {file.matchedEngines.map((v) => <li key={v}>{v}</li>)}
              </ul>
            </details>
          )}

          {!done && file && file.warnings.length > 0 && (
            <ul className="mt-4 max-h-48 list-disc space-y-0.5 overflow-auto rounded-2xl bg-red-50 p-4 pl-9 text-sm font-semibold text-red-800">
              {file.warnings.map((w) => <li key={w}>{w}</li>)}
            </ul>
          )}

          {done && unsaved.length > 0 && (
            <div role="alert" className="mt-4 rounded-2xl bg-red-50 p-4 text-sm text-red-800">
              <p className="font-bold">These products were created, but their details may not be saved. Open each one to check and add them.</p>
              <ul className="mt-2 space-y-1">
                {unsaved.map((u) => (
                  <li key={u.id}>
                    <Link href={`/admin/inventory/${u.id}`} className="font-bold underline">{u.sku}</Link> {u.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {errors.length > 0 && (
            <button
              type="button"
              onClick={() =>
                download(
                  "import-errors.csv",
                  "Row,SKU,Error\n" +
                    errors
                      .map(
                        (e) =>
                          `${e.row},"${e.sku ?? ""}","${(explain(e.message) ?? "").replaceAll('"', '""')}"`,
                      )
                      .join("\n"),
                )
              }
              className="mt-3 inline-flex items-center gap-2 text-sm font-bold text-brand hover:underline"
            >
              <Download className="h-4 w-4" aria-hidden="true" /> Download error list
            </button>
          )}

          <div className="mt-4 max-h-96 overflow-auto rounded-2xl border border-black/5">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="sticky top-0 bg-secondary">
                <tr>
                  <th className="px-4 py-3">Row</th>
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">New stock</th>
                  <th className="px-4 py-3">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {[...results]
                  .sort((a, b) => Number(b.action === "error") - Number(a.action === "error"))
                  .map((r) => (
                    <tr key={r.row}>
                      <td className="px-4 py-2.5">{r.row}</td>
                      <td className="px-4 py-2.5 font-semibold">{r.sku || "-"}</td>
                      <td className="px-4 py-2.5 text-muted-foreground">
                        {r.name}
                        {r.action === "create" && summary(file?.details[skuKey(r.sku ?? "")]) && (
                          <span className="mt-0.5 block text-xs text-zinc-600">
                            {summary(file?.details[skuKey(r.sku ?? "")])}
                          </span>
                        )}
                        {file?.notes[r.row]?.map((n) => (
                          <span key={n} className="mt-0.5 block text-xs font-semibold text-amber-800">{n}</span>
                        ))}
                      </td>
                      <td className="px-4 py-2.5">
                        {r.action === "error"
                          ? "—"
                          : quantities.get(r.row) || (r.action === "create" ? "0" : "Unchanged")}
                      </td>
                      <td className="px-4 py-2.5">
                        {r.action === "error" ? (
                          <span className="inline-flex items-center gap-2 font-bold text-red-700">
                            <CircleAlert className="h-4 w-4" aria-hidden="true" /> {explain(r.message)}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-2 font-bold text-emerald-700">
                            <CircleCheck className="h-4 w-4" aria-hidden="true" />
                            {r.action === "create"
                              ? done
                                ? "Created (hidden)"
                                : "New product"
                              : done
                                ? "Updated"
                                : "Update"}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>

          {done && count("create") > 0 && (
            <div className="mt-5 rounded-2xl bg-amber-50 p-4 text-sm">
              <p className="flex items-center gap-2 font-bold text-amber-900">
                <ImageIcon className="h-4 w-4" aria-hidden="true" /> New products need photos
              </p>
              <ul className="mt-2 space-y-1">
                {results
                  .filter((r) => r.action === "create" && r.product_id)
                  .map((r) => (
                    <li key={r.row}>
                      <Link
                        href={`/admin/images/${r.product_id}`}
                        className="font-semibold text-brand hover:underline"
                      >
                        {r.sku}
                      </Link>{" "}
                      <span className="text-muted-foreground">{r.name}</span>{" "}
                      <Link href={`/admin/inventory/${r.product_id}`} className="text-xs underline">
                        edit &amp; show on website
                      </Link>
                    </li>
                  ))}
              </ul>
            </div>
          )}
          {done && (
            <div>
              <button
                type="button"
                onClick={() => {
                  setDone(false);
                  setUnsaved([]);
                  setResults(null);
                  setFile(null);
                }}
                className="mt-4 text-sm font-bold underline"
              >
                Import another file
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
