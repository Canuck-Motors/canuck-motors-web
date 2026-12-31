import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CircleCheck, CircleAlert } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import InventoryWorkspace from "@/components/admin/InventoryWorkspace";
import { ArrowLeft } from "lucide-react";

export const instant = false;

export const metadata: Metadata = {
  title: "Add & import products",
  robots: { index: false, follow: false },
};

type PageProps = {
  searchParams: Promise<{ job?: string }>;
};

export default async function InventoryImportPage({ searchParams }: PageProps) {
  const { job } = await searchParams;
  const supabase = await createClient();
  const { data: role } = await supabase.rpc("current_user_staff_role");

  if (!role) {
    redirect("/");
  }

  const { data: cats } = await supabase
    .from("product_categories")
    .select("category_name")
    .eq("is_delete", false)
    .order("category_name");

  const { data: productJobs } = await supabase
    .from("product_import_jobs")
    .select("id, file_name, created_count, updated_count, error_count, created_on")
    .order("created_on", { ascending: false })
    .limit(10);

  const { data: stockJobs } = await supabase
    .from("inventory_import_jobs")
    .select("id, file_name, status, success_rows, failed_rows, created_on")
    .order("created_on", { ascending: false })
    .limit(10);

  let importJob: {
    id: string;
    file_name: string;
    import_mode: string;
    status: string;
    total_rows: number;
    success_rows: number;
    failed_rows: number;
    created_on: string;
    completed_on: string | null;
  } | null = null;

  let importRows: Array<{
    id: number;
    row_number: number;
    sku: string | null;
    quantity: number | null;
    status: string;
    error_message: string | null;
    previous_quantity: number | null;
    new_quantity: number | null;
  }> | null = null;

  if (job) {
    const { data } = await supabase
      .from("inventory_import_jobs")
      .select(
        "id, file_name, import_mode, status, total_rows, success_rows, failed_rows, created_on, completed_on",
      )
      .eq("id", job)
      .maybeSingle();

    importJob = data;

    if (importJob) {
      const { data: rows } = await supabase
        .from("inventory_import_rows")
        .select("id, row_number, sku, quantity, status, error_message, previous_quantity, new_quantity")
        .eq("import_job_id", importJob.id)
        .order("row_number")
        .limit(500);

      importRows = rows;
    }
  }

  return (
    <main className="min-h-screen bg-zinc-50 text-ink">
      <div className="w-full max-w-[1400px] px-4 pb-14 pt-6 sm:px-5 lg:pl-[var(--admin-menu-space,0.5rem)] lg:pr-4 lg:pt-8">
        <Link
          href="/admin/inventory"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-600 hover:text-brand"
        >
          <ArrowLeft size={15} />
          Inventory
        </Link>
        <h1 className="mt-3 text-2xl font-black tracking-tight sm:text-3xl">Add products &amp; update stock</h1>
        <p className="mb-4 mt-1 text-sm text-zinc-600">
          Add new parts one by one or with an Excel file, and update the stock of many parts at once.
        </p>
        <InventoryWorkspace categories={(cats ?? []).map((c) => c.category_name)} job={job}>
          {job && !importJob && <p role="alert">This stock update could not be found.</p>}
          {importJob && (
            <section className="min-w-0 break-words rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="cm-eyebrow">Import result</p>
                  <h2 className="mt-2 text-2xl font-black text-ink">{importJob.file_name}</h2>
                </div>
                <span className="rounded-full bg-brand-tint px-3 py-1.5 text-xs font-bold capitalize text-brand">
                  {importJob.status.replaceAll("_", " ")}
                </span>
              </div>

              <div className="mt-6 grid gap-4 sm:grid-cols-3">
                <div className="rounded-2xl bg-secondary/60 p-5">
                  <p className="text-sm text-muted-foreground">Total rows</p>
                  <p className="mt-1 text-3xl font-black text-ink">{importJob.total_rows}</p>
                </div>
                <div className="rounded-2xl bg-emerald-50 p-5">
                  <p className="text-sm text-emerald-700">Successful</p>
                  <p className="mt-1 text-3xl font-black text-emerald-900">{importJob.success_rows}</p>
                </div>
                <div className="rounded-2xl bg-red-50 p-5">
                  <p className="text-sm text-red-700">Failed</p>
                  <p className="mt-1 text-3xl font-black text-red-900">{importJob.failed_rows}</p>
                </div>
              </div>

              {(importRows ?? []).length > 0 && (
                <div className="mt-7 overflow-x-auto break-normal rounded-2xl border border-black/5">
                  <table className="w-full min-w-[760px] text-left text-sm">
                    <thead className="bg-secondary">
                      <tr>
                        <th className="px-4 py-3">Row</th>
                        <th className="px-4 py-3">SKU</th>
                        <th className="px-4 py-3">Input</th>
                        <th className="px-4 py-3">Previous</th>
                        <th className="px-4 py-3">New</th>
                        <th className="px-4 py-3">Result</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {(importRows ?? []).map((row) => (
                        <tr key={row.id}>
                          <td className="px-4 py-3">{row.row_number}</td>
                          <td className="px-4 py-3 font-semibold">{row.sku || "—"}</td>
                          <td className="px-4 py-3">{row.quantity ?? "—"}</td>
                          <td className="px-4 py-3">{row.previous_quantity ?? "—"}</td>
                          <td className="px-4 py-3">{row.new_quantity ?? "—"}</td>
                          <td className="px-4 py-3">
                            <span
                              className={
                                row.status === "success"
                                  ? "inline-flex items-center gap-2 font-bold text-emerald-700"
                                  : "inline-flex items-center gap-2 font-bold text-red-700"
                              }
                            >
                              {row.status === "success" ? (
                                <CircleCheck className="h-4 w-4" aria-hidden="true" />
                              ) : (
                                <CircleAlert className="h-4 w-4" aria-hidden="true" />
                              )}
                              {row.status === "success" ? "Updated" : row.error_message || "Failed"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          <section className="min-w-0 break-words rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-6">
            <h2 className="text-xl font-black text-ink">Past uploads</h2>
            <p className="mt-1 text-sm text-zinc-600">
              The last 10 entries in each group. Click a stock upload to see what changed.
            </p>
            <div className="mt-4 grid gap-6 lg:grid-cols-2">
              <div>
                <p className="text-sm font-bold text-ink">Products added or updated by file</p>
                {(productJobs ?? []).length === 0 ? (
                  <p className="mt-2 text-sm text-muted-foreground">None yet.</p>
                ) : (
                  <ul className="mt-2 divide-y text-sm">
                    {(productJobs ?? []).map((j) => (
                      <li key={j.id} className="py-2">
                        <span className="font-semibold text-ink">{j.file_name || "File"}</span>
                        <span className="ml-2 text-muted-foreground">
                          {j.created_count} new · {j.updated_count} updated · {j.error_count} errors
                        </span>
                        <div className="text-xs text-muted-foreground">
                          {new Date(j.created_on).toLocaleString("en-CA", {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <p className="text-sm font-bold text-ink">Stock uploads</p>
                {(stockJobs ?? []).length === 0 ? (
                  <p className="mt-2 text-sm text-muted-foreground">None yet.</p>
                ) : (
                  <ul className="mt-2 divide-y text-sm">
                    {(stockJobs ?? []).map((j) => (
                      <li key={j.id} className="py-2">
                        <Link
                          href={`/admin/inventory/import?job=${j.id}#history`}
                          className="font-semibold text-brand hover:underline"
                        >
                          {j.file_name || "File"}
                        </Link>
                        <span className="ml-2 text-muted-foreground">
                          {j.success_rows} updated · {j.failed_rows} failed
                        </span>
                        <div className="text-xs text-muted-foreground">
                          {new Date(j.created_on).toLocaleString("en-CA", {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </section>
        </InventoryWorkspace>
      </div>
    </main>
  );
}
