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
  "appearance-none rounded-full border border-white/15 bg-white/5 py-1.5 pl-3.5 pr-8 text-xs font-bold text-white/90 outline-none transition hover:bg-white/15 focus:border-white/50 disabled:cursor-not-allowed disabled:opacity-50 [&>option]:bg-white [&>option]:text-ink";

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

function Field({ children }: { label?: string; children: React.ReactNode }) {
  return (
    <span className="relative block">
      {children}
      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/70" />
    </span>
  );
}

// "2017 Honda Civic 2L | L4 | 1996cc  3 compatible parts" as a drop-down that lets the
// customer change the year, make, model, engine or trim without going back to the home page.
export default function VehicleSwitcher({ initial, chips, count }: Props) {
  // labels of the vehicle on screen, shown until the full lists have loaded
  const label: Record<string, string> = {};
  let at = 0;
  (["year", "make", "model", "engine", "trim"] as const).forEach((k) => {
    if (initial[k]) label[k] = chips[at++] ?? "";
  });
  const supabase = useRef(createClient()).current;
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);

  const [years, setYears] = useState<Year[]>([]);
  const [makes, setMakes] = useState<Make[]>([]);
  const [models, setModels] = useState<Model[]>([]);
  const [engines, setEngines] = useState<EngineGroup[]>([]);
  const [trims, setTrims] = useState<TrimGroup[]>([]);
  const [sel, setSel] = useState<Sel>({ ...initial });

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
  async function cascade(want: Sel, from: "year" | "make" | "model" | "engine"): Promise<Sel> {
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
      return next;
    } finally {
      setBusy(false);
    }
  }

  // Load the lists for the vehicle on screen
  const loadedOnce = useRef(false);
  useEffect(() => {
    if (loadedOnce.current) return;
    loadedOnce.current = true;
    (async () => {
      setBusy(true);
      const { data } = await supabase.from("year").select("id, year").order("year", { ascending: false });
      setYears((data ?? []) as Year[]);
      await cascade({ ...initial }, "year");
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const go = (want: Sel) => {
    const parts: string[] = [];
    const y = years.find((x) => String(x.id) === want.year)?.year;
    const mk = makes.find((x) => String(x.id) === want.make)?.slug;
    const md = models.find((x) => String(x.id) === want.model)?.slug;
    for (const p of [y, mk, md, want.engine || undefined, want.trim || undefined]) {
      if (p === undefined || p === "") break;
      parts.push(String(p));
    }
    if (parts.length < 4) return; // wait until year, make, model and engine are chosen
    startTransition(() => {
      router.push(`/products/${parts.join("/")}`);
    });
  };

  // Year, make and model changes reload the lists below them, then open the page once an engine is set
  const change = async (want: Sel, from: "year" | "make" | "model" | "engine") => {
    const next = await cascade(want, from);
    go(next);
  };

  const opt = (key: keyof Sel, list: { value: string; text: string }[]) =>
    !list.some((o) => o.value === sel[key]) && sel[key] && label[key] ? (
      <option value={sel[key]}>{label[key]}</option>
    ) : null;

  const dis = busy || pending;
  return (
    <div className={`mt-6 inline-flex max-w-full flex-wrap items-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-3 py-2 ${pending ? "opacity-70" : ""}`}>
      <Field>
        <select aria-label="Year" className={select} value={sel.year} disabled={dis} onChange={(e) => change({ ...sel, year: e.target.value }, "year")}>
          <option value="">Year</option>
          {opt("year", years.map((y) => ({ value: String(y.id), text: String(y.year) })))}
          {years.map((y) => <option key={y.id} value={y.id}>{y.year}</option>)}
        </select>
      </Field>
      <Field>
        <select aria-label="Make" className={select} value={sel.make} disabled={dis || !sel.year} onChange={(e) => change({ ...sel, make: e.target.value, model: "", engine: "", trim: "" }, "make")}>
          <option value="">Make</option>
          {opt("make", makes.map((m) => ({ value: String(m.id), text: m.manufacturer_name })))}
          {makes.map((m) => <option key={m.id} value={m.id}>{m.manufacturer_name}</option>)}
        </select>
      </Field>
      <Field>
        <select aria-label="Model" className={select} value={sel.model} disabled={dis || !sel.make} onChange={(e) => change({ ...sel, model: e.target.value, engine: "", trim: "" }, "model")}>
          <option value="">Model</option>
          {opt("model", models.map((m) => ({ value: String(m.id), text: m.model_name })))}
          {models.map((m) => <option key={m.id} value={m.id}>{m.model_name}</option>)}
        </select>
      </Field>
      <Field>
        <select aria-label="Engine" className={select} value={sel.engine} disabled={dis || !sel.model} onChange={(e) => change({ ...sel, engine: e.target.value, trim: "" }, "engine")}>
          <option value="">Engine</option>
          {opt("engine", engines.map((en) => ({ value: en.slug, text: en.label })))}
          {engines.map((en) => <option key={en.key} value={en.slug}>{en.label}</option>)}
        </select>
      </Field>
      <Field>
        <select aria-label="Trim" className={select} value={sel.trim} disabled={dis || !sel.engine} onChange={(e) => { const next = { ...sel, trim: e.target.value }; setSel(next); go(next); }}>
          <option value="">All trims</option>
          {opt("trim", trims.map((t) => ({ value: t.slug, text: t.name })))}
          {trims.map((t) => <option key={t.slug} value={t.slug}>{t.name}</option>)}
        </select>
      </Field>
      <span className="rounded-full bg-brand px-3.5 py-1.5 text-xs font-black text-white">
        {count} compatible {count === 1 ? "part" : "parts"}
      </span>
    </div>
  );
}
