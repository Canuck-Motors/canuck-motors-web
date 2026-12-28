"use client";

import { useRef, useState } from "react";
import { Plus, Search, X } from "lucide-react";
import { findManualVehicles, type ManualVehicle } from "@/app/admin/inventory/import/product-actions";

const field = "mt-1 w-full min-w-0 rounded-xl border border-black/10 bg-white px-3 py-2.5 text-sm font-normal text-ink";
const add = "inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-bold text-brand hover:bg-brand-tint disabled:opacity-50";
const remove = "self-end rounded-lg p-3 text-muted-foreground hover:bg-red-50 hover:text-brand";
const panel = "min-w-0 rounded-2xl border border-black/10 p-4";

function Pairs({ title, group, hint }: { title: string; group: string; hint: string }) {
  const [rows, setRows] = useState<number[]>([]);
  const sequence = useRef(0);
  const spec = group === "specs";
  return (
    <section className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold text-ink">{title}</h3>
        <button type="button" className={add} disabled={rows.length >= 500}
          onClick={() => setRows([...rows, sequence.current++])}>
          <Plus size={16} />{spec ? "Add specification" : group === "oe" ? "Add OE number" : "Add other number"}
        </button>
      </div>
      {!rows.length && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
      {rows.map((id, i) => (
        <div key={id} className="mt-3 grid grid-cols-[1fr_auto] gap-2 text-xs font-semibold sm:grid-cols-[1fr_1fr_auto]">
          <label className="col-span-2 min-w-0 sm:col-span-1">{spec ? "Name" : "Brand (optional)"}
            <input className={field} name={group + "Name"} required={spec} maxLength={160} placeholder={spec ? "Material" : "Brand name"} />
          </label>
          <label className="min-w-0">{spec ? "Value" : "Part number"}
            <input className={field} name={group + "Value"} required maxLength={spec ? 1000 : 160} placeholder={spec ? "Ceramic" : "Include any leading zeros"} />
          </label>
          <button type="button" className={remove} aria-label={`Remove ${title} row ${i+1}`} onClick={() => setRows(rows.filter(r => r !== id))}><X size={18} /></button>
        </div>
      ))}
    </section>
  );
}

function Vehicles() {
  const [selected, setSelected] = useState<ManualVehicle[]>([]);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ManualVehicle[]>([]);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const select = (vehicle: ManualVehicle) => {
    setSelected(old => old.length >= 500 || old.some(v => v.id === vehicle.id) ? old : [...old, vehicle]);
  };
  async function search() {
    if (busy || query.trim().length < 2) return;
    setBusy(true);
    setResults([]);
    setNotice("");
    try {
      const matches = await findManualVehicles(query.trim());
      setResults(matches.slice(0,60));
      setNotice(matches.length > 60 ? "Showing 60 matches. Include a year, engine or trim to narrow the list."
        : matches.length ? "Select each compatible vehicle below." : "No matching vehicles. Try a different year, make or model.");
    } catch {
      setNotice("Could not load vehicles. Please retry your search.");
    } finally { setBusy(false); }
  }
  return (
    <section className={panel}>
      <h3 className="font-bold text-ink">Vehicle Compatibility ({selected.length})</h3>
      <p className="my-2 text-xs text-muted-foreground">Search the vehicle catalog by year, make, model, engine or trim. You can select multiple vehicles.</p>
      <div className="flex items-center gap-2">
        <input type="search" aria-label="Search vehicle catalog" placeholder="2020 Ford F-150" className={field} value={query} maxLength={100} readOnly={busy}
          onChange={e => { setQuery(e.target.value); setResults([]); setNotice(""); }}
          onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); void search(); } }} />
        <button type="button" className={add} disabled={busy || query.trim().length < 2} onClick={search}>
          <Search size={16} />{busy ? "Searching…" : "Search"}
        </button>
      </div>
      <p role="status" className="mt-2 text-xs text-muted-foreground">{selected.length >= 500 ? "500 vehicles selected." : notice}</p>
      {results.length > 0 && <div className="mt-2 max-h-56 overflow-y-auto rounded-xl border border-black/10">
        {results.map(v => {
          const chosen = selected.some(s => s.id === v.id);
          return <button type="button" key={v.id} className="flex w-full justify-between gap-3 border-b border-black/5 px-3 py-2 text-left text-sm hover:bg-brand-tint disabled:bg-secondary/50"
            disabled={chosen || selected.length >= 500} onClick={() => select(v)}>
            <span>{v.label}</span><span className="font-bold text-brand">{chosen ? "Added" : "Add"}</span>
          </button>;
        })}
      </div>}
      {selected.map(v => <div key={v.id} className="mt-3 rounded-xl bg-secondary/50 p-3 text-sm">
        <input type="hidden" name="vehicleId" value={v.id} />
        <div className="flex items-center justify-between gap-2">
          <strong>{v.label}</strong>
          <button type="button" className={remove} aria-label={"Remove " + v.label} onClick={() => setSelected(selected.filter(s => s.id !== v.id))}><X size={18} /></button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label>Body type (optional)<input name="vehicleBody" className={field} maxLength={120} /></label>
          <label>Fitment note (optional)<input name="vehicleNote" className={field} maxLength={500} /></label>
        </div>
      </div>)}
    </section>
  );
}

export default function ManualProductDetails() {
  return <div className="min-w-0 space-y-3 md:col-span-2">
    <label className="block text-sm font-semibold text-ink">Amazon product link (optional)
      <input type="url" className={field} name="amazon" maxLength={2048} placeholder="https://www.amazon.ca/dp/…" />
      <span className="mt-1 block text-xs font-normal text-muted-foreground">Used by Buy on Amazon when Amazon checkout is enabled. Accepts amazon.ca, amazon.com, a.co and amzn.to.</span>
    </label>
    <h3 className="pt-2 text-sm font-semibold text-ink">Product page details (optional)</h3>
    <Pairs group="specs" title="Specification" hint="Add attributes such as material, finish or dimensions." />
    <Vehicles />
    <Pairs group="oe" title="OE Parts Number" hint="Original equipment references from the vehicle manufacturer." />
    <Pairs group="other" title="Other Part Numbers" hint="Interchange and equivalent part numbers from other brands." />
  </div>;
}
