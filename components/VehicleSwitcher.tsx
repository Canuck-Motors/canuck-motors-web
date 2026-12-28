"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { groupEngines, groupTrims, type EngineGroup, type TrimGroup } from "@/lib/engine-groups";

type Year = { id: number; year: number };
type Make = { id: number; manufacturer_name: string; slug: string };
type Model = { id: number; model_name: string; slug: string };

type Sel = { year: string; make: string; model: string; engine: string; trim: string };

type Props = {
  initial: Sel; // year/make/model are ids, engine is the group's slug, trim is the trim slug
  chips: string[];
  count: number;
};

const select =
  "w-full [color-scheme:light] [&>option]:bg-white [&>option]:text-ink appearance-none rounded-xl border-2 border-black/20 bg-white py-2.5 pl-3 pr-9 text-sm font-semibold text-ink outline-none transition hover:border-black/40 focus:border-brand/60 focus:ring-4 focus:ring-brand/10 disabled:cursor-not-allowed disabled:opacity-60";

// Supabase returns at most 1000 rows per request, so read every page.
async function fetchAll(
  page: (from: number, to: number) => PromiseLike<{ data: any[] | null; error: unknown }>,
): Promise<any[]> {
  const all: any[] = [];
  for (let from = 0; from < 100000; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error || !data) break;
    all.push(...data);
    if (data.length < 1000) break;
  }
  return all;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-bold text-white/70">{label}</span>
      <span className="relative block">
        {children}
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/60" />
      </span>
    </label>
  );
}

// "2017 Honda Civic 2L | L4 | 1996cc  3 compatible parts" as a drop-down that lets the
// customer change the year, make, model, engine or trim without going back to the home page.
export default function VehicleSwitcher({ initial, chips, count }: Props) {
  const supabase = useRef(createClient()).current;
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const [years, setYears] = useState<Year[]>([]);
  const [makes, setMakes] = useState<Make[]>([]);
  const [models, setModels] = useState<Model[]>([]);
  const [engines, setEngines] = useState<EngineGroup[]>([]);
  const [trims, setTrims] = useState<TrimGroup[]>([]);
  const [sel, setSel] = useState<Sel>({ year: initial.year, make: initial.make, model: initial.model, engine: "", trim: "" });

  const loaders = {
    makes: async (y: string): Promise<Make[]> => {
      const rows = await fetchAll((f, t) =>
        supabase.from("vehicle_fitments").select("manufacturer_id, manufacturer(id, manufacturer_name, slug)").eq("year_id", Number(y)).order("id").range(f, t),
      );
      const m = new Map<number, Make>();
      rows.forEach((r) => r.manufacturer && m.set(r.manufacturer.id, r.manufacturer));
      return [...m.values()].sort((a, b) => a.manufacturer_name.localeCompare(b.manufacturer_name));
    },
    models: async (y: string, mk: string): Promise<Model[]> => {
      const rows = await fetchAll((f, t) =>
        supabase.from("vehicle_fitments").select("model_id, models(id, model_name, slug)").eq("year_id", Number(y)).eq("manufacturer_id", Number(mk)).order("id").range(f, t),
      );
      const m = new Map<number, Model>();
      rows.forEach((r) => r.models && m.set(r.models.id, r.models));
      return [...m.values()].sort((a, b) => a.model_name.localeCompare(b.model_name));
    },
    engines: async (y: string, mk: string, md: string): Promise<EngineGroup[]> => {
      const rows = await fetchAll((f, t) =>
        supabase.from("vehicle_fitments").select("engine_size_id, engine_sizes(id, engine_name, slug)").eq("year_id", Number(y)).eq("manufacturer_id", Number(mk)).eq("model_id", Number(md)).order("id").range(f, t),
      );
      const m = new Map<number, any>();
      rows.forEach((r) => r.engine_sizes && m.set(r.engine_sizes.id, r.engine_sizes));
      return groupEngines([...m.values()]);
    },
    trims: async (y: string, mk: string, md: string, ids: number[]): Promise<TrimGroup[]> => {
      const rows = await fetchAll((f, t) =>
        supabase.from("vehicle_fitments").select("trim_id, trim(id, trim_name, slug)").eq("year_id", Number(y)).eq("manufacturer_id", Number(mk)).eq("model_id", Number(md)).in("engine_size_id", ids).order("id").range(f, t),
      );
      const m = new Map<number, any>();
      rows.forEach((r) => r.trim && m.set(r.trim.id, r.trim));
      return groupTrims([...m.values()]);
    },
  };

  // Loads each list down the chain and keeps what the customer already picked when it still exists
  async function cascade(want: Sel, from: "year" | "make" | "model" | "engine") {
    setBusy(true);
    const next: Sel = { ...want };
    try {
      if (from === "year") {
        // keep the lists loaded from the start
      }
      let mk = makes, md = models, en = engines, tr = trims;
      if (from === "year") {
        mk = want.year ? await loaders.makes(want.year) : [];
        if (!mk.some((x) => String(x.id) === next.make)) next.make = "";
      }
      if (from === "year" || from === "make") {
        md = next.make ? await loaders.models(next.year, next.make) : [];
        if (!md.some((x) => String(x.id) === next.model)) next.model = "";
      }
      if (from !== "engine") {
        en = next.model ? await loaders.engines(next.year, next.make, next.model) : [];
        if (!en.some((x) => x.slug === next.engine)) next.engine = "";
      }
      const eng = en.find((x) => x.slug === next.engine);
      tr = eng ? await loaders.trims(next.year, next.make, next.model, eng.ids) : [];
      if (!tr.some((x) => x.slug === next.trim)) next.trim = "";
      setMakes(mk); setModels(md); setEngines(en); setTrims(tr);
      setSel(next);
    } finally {
      setBusy(false);
    }
  }

  // First open: load the lists for the vehicle on screen
  const loadedOnce = useRef(false);
  useEffect(() => {
    if (!open || loadedOnce.current) return;
    loadedOnce.current = true;
    (async () => {
      setBusy(true);
      const { data } = await supabase.from("year").select("id, year").order("year", { ascending: false });
      setYears((data ?? []) as Year[]);
      await cascade({ ...initial }, "year");
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const go = () => {
    const parts: string[] = [];
    const y = years.find((x) => String(x.id) === sel.year)?.year;
    const mk = makes.find((x) => String(x.id) === sel.make)?.slug;
    const md = models.find((x) => String(x.id) === sel.model)?.slug;
    for (const p of [y, mk, md, sel.engine || undefined, sel.trim || undefined]) {
      if (p === undefined || p === "") break;
      parts.push(String(p));
    }
    if (!parts.length) return;
    startTransition(() => {
      router.push(`/products/${parts.join("/")}`);
      setOpen(false);
    });
  };

  return (
    <div className="mt-6">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="group inline-flex max-w-full flex-wrap items-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-3 py-2 text-left transition hover:border-white/40 hover:bg-white/15"
      >
        <span className="flex flex-wrap gap-2">
          {chips.map((c) => (
            <span key={c} className="rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-bold text-white/90">
              {c}
            </span>
          ))}
        </span>
        <span className="rounded-full bg-brand px-3.5 py-1.5 text-xs font-black text-white">
          {count} compatible {count === 1 ? "part" : "parts"}
        </span>
        <span className="flex items-center gap-1 pl-1 text-xs font-bold text-white/80">
          Change vehicle
          <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
        </span>
      </button>

      {open && (
        <div className="mt-3 max-w-4xl rounded-2xl border border-white/15 bg-white/5 p-4 backdrop-blur">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <Field label="Year">
              <select className={select} value={sel.year} disabled={busy} onChange={(e) => cascade({ ...sel, year: e.target.value }, "year")}>
                <option value="">Select year</option>
                {years.map((y) => <option key={y.id} value={y.id}>{y.year}</option>)}
              </select>
            </Field>
            <Field label="Make">
              <select className={select} value={sel.make} disabled={busy || !sel.year} onChange={(e) => cascade({ ...sel, make: e.target.value, model: "", engine: "", trim: "" }, "make")}>
                <option value="">Select make</option>
                {makes.map((m) => <option key={m.id} value={m.id}>{m.manufacturer_name}</option>)}
              </select>
            </Field>
            <Field label="Model">
              <select className={select} value={sel.model} disabled={busy || !sel.make} onChange={(e) => cascade({ ...sel, model: e.target.value, engine: "", trim: "" }, "model")}>
                <option value="">Select model</option>
                {models.map((m) => <option key={m.id} value={m.id}>{m.model_name}</option>)}
              </select>
            </Field>
            <Field label="Engine">
              <select className={select} value={sel.engine} disabled={busy || !sel.model} onChange={(e) => cascade({ ...sel, engine: e.target.value, trim: "" }, "engine")}>
                <option value="">Select engine</option>
                {engines.map((en) => <option key={en.key} value={en.slug}>{en.label}</option>)}
              </select>
            </Field>
            <Field label="Trim">
              <select className={select} value={sel.trim} disabled={busy || !sel.engine} onChange={(e) => setSel({ ...sel, trim: e.target.value })}>
                <option value="">All trims</option>
                {trims.map((t) => <option key={t.slug} value={t.slug}>{t.name}</option>)}
              </select>
            </Field>
          </div>
          <div className="mt-4 flex items-center gap-3">
            <button
              type="button"
              onClick={go}
              disabled={busy || pending || !sel.year}
              className="rounded-full bg-brand px-6 py-2.5 text-sm font-black text-white transition hover:bg-brand/90 disabled:opacity-50"
            >
              {pending ? "Loading…" : "Show parts"}
            </button>
            {busy && <span className="text-xs font-semibold text-white/60">Loading options…</span>}
          </div>
        </div>
      )}
    </div>
  );
}
