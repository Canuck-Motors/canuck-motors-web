"use client";

import { useState, useEffect, type ReactNode } from "react";
import { PackagePlus, FileSpreadsheet, History } from "lucide-react";
import AddProductForm from "./AddProductForm";
import ProductImport from "./ProductImport";
import { Section } from "./ManualProductDetails";

const views = [
  { id: "product", label: "Add a product", short: "Add product", icon: PackagePlus },
  { id: "file", label: "Import stocks", short: "Import stocks", icon: FileSpreadsheet },
  { id: "history", label: "Past uploads", short: "History", icon: History },
] as const;
type View = (typeof views)[number]["id"];

export default function InventoryWorkspace({
  categories,
  job,
  children,
}: {
  categories: string[];
  job?: string;
  children: ReactNode;
}) {
  const [view, setView] = useState<View>(job ? "history" : "product");
  useEffect(() => {
    const sync = () => {
      const target = views.find((item) => location.hash === "#" + item.id);
      setView(target?.id ?? (job ? "history" : "product"));
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [job]);

  return (
    <>
      <nav
        aria-label="Inventory tasks"
        className="mb-6 grid grid-cols-3 border-b border-zinc-200 sm:flex sm:gap-6"
      >
        {views.map(({ id, label, short, icon: Icon }) => (
          <a
            key={id}
            href={"#" + id}
            aria-current={view === id ? "page" : undefined}
            onClick={() => setView(id)}
            className={`-mb-px flex flex-col items-center justify-center gap-1.5 border-b-2 px-1 py-3 text-center text-xs font-semibold transition sm:flex-row sm:gap-2 sm:px-2 sm:text-sm ${view === id ? "border-brand text-brand-dark" : "border-transparent text-zinc-600 hover:border-zinc-300 hover:text-ink"}`}
          >
            <Icon size={18} aria-hidden="true" />
            <span className="hidden sm:inline">{label}</span>
            <span className="sm:hidden">{short}</span>
          </a>
        ))}
      </nav>
      <p className="-mt-3 mb-5 text-sm text-zinc-600">
        {view === "product" && "Add one part with the form, or open the first panel to add many parts with a file."}
        {view === "file" && "Update the stock of many parts at once with an Excel or CSV file."}
        {view === "history" && "See your earlier file uploads and what each one changed."}
      </p>
      {/* Keep both forms mounted so a tab switch preserves input and file selections. */}
      <div hidden={view !== "product"} className="space-y-5">
        <Section title="Add many products with a file" icon={FileSpreadsheet}>
          <ProductImport newParts />
        </Section>
        <AddProductForm categories={categories} />
      </div>
      <div hidden={view !== "file"}>
        <ProductImport />
      </div>
      <div hidden={view !== "history"} className="space-y-5">
        {children}
      </div>
    </>
  );
}
