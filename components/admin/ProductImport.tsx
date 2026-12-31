"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowRight, CircleAlert, CircleCheck, Download, FileSpreadsheet, ImageIcon } from "lucide-react";
import {
  applyProductImport,
  previewProductImport,
  type ImportResult,
} from "@/app/admin/inventory/import/product-actions";
import type { ProductImportRow } from "@/lib/inventory-import";

const TEMPLATE = "SKU,Quantity\n";

const explain = (m: string | null) =>
  m && /Name is required for a new product/.test(m)
    ? "New SKU. Include Name, Category and Price to add this product."
    : m;

function download(name: string, text: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

export default function ProductImport() {
  const router = useRouter();
  const [mode, setMode] = useState("replace");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [file, setFile] = useState<{ name: string; rows: ProductImportRow[] } | null>(null);
  const [results, setResults] = useState<ImportResult[] | null>(null);
  const [done, setDone] = useState(false);

  const count = (a: string) => (results ?? []).filter((r) => r.action === a).length;
  const quantities = new Map(file?.rows.map((r) => [r.row_number, r.quantity] as const));
  const errors = (results ?? []).filter((r) => r.action === "error");

  return (
    <section className="min-w-0 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">
          {done ? "Stock updated" : file ? "Check, then confirm" : "Import stocks"}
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
                setFile({ name: r.fileName || "import", rows: r.rows || [] });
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
                Excel (.xlsx) or CSV · Up to 5,000 rows · needs the columns SKU and Quantity
              </span>
              <input
                type="file"
                name="file"
                required
                accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                className="mt-4 block w-full min-w-0 text-sm file:mr-3 file:cursor-pointer file:rounded-lg file:border file:border-zinc-200 file:bg-white file:px-3 file:py-2 file:font-semibold"
              />
            </label>
            <fieldset>
              <legend className="mb-2 text-sm font-bold">2. What should happen to the stock?</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  ["replace", "Set stock to the file numbers", "Use this for a stock count.", "10 in stock, file says 3 → 3 total"],
                  ["add", "Add the file numbers to stock", "Use this when new units arrive.", "10 in stock, file says 3 → 13 total"],
                ].map(([id, name, help, example]) => (
                  <label
                    key={id}
                    className={
                      "cursor-pointer rounded-xl border p-3.5 " +
                      (mode === id ? "border-brand bg-red-50/50" : "border-zinc-200")
                    }
                  >
                    <span className="flex items-center gap-2 text-sm font-bold">
                      <input
                        type="radio"
                        name="mode"
                        value={id}
                        checked={mode === id}
                        onChange={() => setMode(id)}
                        className="size-4 accent-brand"
                      />
                      {name}
                    </span>
                    <span className="mt-2 block text-sm text-zinc-700">{help}</span>
                    <span className="mt-1 block text-xs leading-5 text-zinc-600">{example}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="flex flex-wrap items-center gap-3">
              <button disabled={pending} className="cm-button-primary gap-2 disabled:opacity-60">
                {pending ? "Checking…" : "3. Check my file"}
                <ArrowRight size={16} />
              </button>
              <p className="text-xs text-zinc-600">Nothing changes until you confirm on the next step.</p>
            </div>
          </fieldset>
          <aside className="min-w-0 rounded-xl bg-zinc-50 p-4 text-sm leading-6 text-zinc-600">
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
            <details className="mt-4 border-t pt-3">
              <summary className="cursor-pointer font-bold text-ink">Adding new products with a file?</summary>
              <p className="my-2">
                Include SKU, Name, Category and Price. Use an existing category. New products start hidden.
              </p>
              <button
                type="button"
                onClick={() =>
                  download("new-products.csv", "SKU,Name,Category,Price,Quantity,Description,Low stock\n")
                }
                className="flex items-center gap-2 font-semibold text-brand-dark hover:underline"
              >
                <Download size={15} />
                New product template
              </button>
            </details>
          </aside>
        </form>
      )}

      {file && (
        <p className="mt-3 break-words text-sm text-zinc-600">
          <strong className="text-ink">{file.name}</strong> ·{" "}
          {mode === "add" ? "Add to stock" : "Replace stock"} · {file.rows.length} rows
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
                {count("update")} SKU{count("update") === 1 ? "" : "s"} updated
                {count("create") > 0 &&
                  `, ${count("create")} new product${count("create") === 1 ? "" : "s"} created`}
                {errors.length > 0 &&
                  `. ${errors.length} row${errors.length === 1 ? "" : "s"} skipped (see below)`}
                .
              </p>
            </div>
          )}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-2xl bg-emerald-50 p-2 sm:p-4">
              <p className="text-sm text-emerald-700">{done ? "Created" : "Will create"}</p>
              <p className="text-xl sm:text-3xl font-black text-emerald-900">{count("create")}</p>
            </div>
            <div className="rounded-2xl bg-secondary/60 p-2 sm:p-4">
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
                    setResults(r.results ?? []);
                    setDone(true);
                    router.refresh();
                  })
                }
                className="cm-button-primary disabled:opacity-60"
              >
                {pending ? "Importing..." : `Confirm import (${count("create") + count("update")} products)`}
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
                      <td className="px-4 py-2.5 text-muted-foreground">{r.name}</td>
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
