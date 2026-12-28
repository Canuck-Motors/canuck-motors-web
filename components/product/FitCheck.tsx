"use client";

import { useMemo, useState, useTransition } from "react";
import { lookupVin } from "@/app/vin-actions";
import { Check, ChevronDown, CircleAlert } from "lucide-react";

type Row = { year: number; make: string; model: string; engine: string; trim: string };

// "Does it fit my vehicle?" Pick year, make, model, engine and trim: answers from this part's own fitment list.
export default function FitCheck({ rows, count }: { rows: Row[]; count: number | null }) {
  const [year, setYear] = useState("");
  const [make, setMake] = useState("");
  const [model, setModel] = useState("");
  const [engine, setEngine] = useState("");
  const [trim, setTrim] = useState("");
  const [vin, setVin] = useState("");
  const [vinResult, setVinResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [vinPending, startVin] = useTransition();

  const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, "");
  const checkVin = () => {
    setVinResult(null);
    startVin(async () => {
      const res = await lookupVin(vin);
      if (!res.ok) {
        setVinResult({ ok: false, text: res.message });
        return;
      }
      const [y, mk, md, en] = res.url.replace(/^\/products\//, "").split("/");
      const hit = rows.some(
        (r) =>
          r.year === Number(y) &&
          norm(r.make) === norm(mk ?? "") &&
          norm(r.model) === norm(md ?? "") &&
          (!en || !r.engine || norm(en).startsWith(norm(r.engine))),
      );
      setVinResult({
        ok: hit,
        text: hit
          ? `Yes, it fits your ${res.label}.${res.note ? " " + res.note : ""}`
          : `Not listed for your ${res.label}. Check the full list below or ask us.`,
      });
    });
  };

  const years = useMemo(() => [...new Set(rows.map((r) => r.year))].sort((a, b) => b - a), [rows]);
  const makes = useMemo(() => [...new Set(rows.filter((r) => !year || r.year === Number(year)).map((r) => r.make))].sort(), [rows, year]);
  const models = useMemo(
    () => [...new Set(rows.filter((r) => (!year || r.year === Number(year)) && (!make || r.make === make)).map((r) => r.model))].sort(),
    [rows, year, make],
  );
  const upToModel = useMemo(
    () => rows.filter((r) => r.year === Number(year) && r.make === make && r.model === model),
    [rows, year, make, model],
  );
  const engines = useMemo(() => [...new Set(upToModel.map((r) => r.engine).filter(Boolean))].sort(), [upToModel]);
  const trims = useMemo(
    () => [...new Set(upToModel.filter((r) => !engine || r.engine === engine).map((r) => r.trim).filter((t) => t && t !== "Unknown"))].sort(),
    [upToModel, engine],
  );
  const haveModel = Boolean(year && make && model);
  // The answer only appears once the engine (and the trim, when there are trims) are chosen
  const ready = haveModel && engine && (trim || trims.length === 0);
  const fits =
    ready &&
    upToModel.some((r) => (!engine || r.engine === engine) && (!trim || r.trim === trim));
  const vehicle = [year, make, model, engine, trim].filter(Boolean).join(" ");

  const select =
    "w-full appearance-none bg-transparent py-2 pr-8 text-sm font-black text-ink outline-none disabled:cursor-not-allowed disabled:text-muted-foreground";

  return (
    <div className="mt-6 rounded-[24px] border border-brand/15 bg-brand-tint/55 p-5 shadow-sm">
      <h2 className="text-lg font-black text-ink">Does it fit your vehicle?</h2>
      <p className="mt-1 text-sm leading-6 text-muted-foreground">
        {count ? `Mapped to ${count.toLocaleString()} vehicle configurations. ` : ""}Pick yours to check.
      </p>

      {rows.length > 0 && (
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <label
            htmlFor="fit-year"
            className={`group rounded-2xl border bg-white px-4 py-2.5 shadow-sm transition focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/10 ${
              year ? "border-brand/25" : "border-black/10"
            }`}
          >
            <span className="block text-[10px] font-black uppercase tracking-[0.14em] text-brand">
              1 · Year
            </span>
            <span className="relative mt-0.5 block">
              <select
                id="fit-year"
                className={select}
                value={year}
                onChange={(e) => {
                  setYear(e.target.value);
                  setMake("");
                  setModel("");
                  setEngine("");
                  setTrim("");
                }}
              >
                <option value="">Select year</option>
                {years.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
              <ChevronDown className="pointer-events-none absolute right-0 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground transition group-focus-within:rotate-180 group-focus-within:text-brand" aria-hidden="true" />
            </span>
          </label>

          <label
            htmlFor="fit-make"
            className={`group rounded-2xl border px-4 py-2.5 shadow-sm transition focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/10 ${
              !year ? "border-black/5 bg-black/[0.03]" : make ? "border-brand/25 bg-white" : "border-black/10 bg-white"
            }`}
          >
            <span className="block text-[10px] font-black uppercase tracking-[0.14em] text-brand">
              2 · Make
            </span>
            <span className="relative mt-0.5 block">
              <select
                id="fit-make"
                className={select}
                value={make}
                disabled={!year}
                onChange={(e) => {
                  setMake(e.target.value);
                  setModel("");
                  setEngine("");
                  setTrim("");
                }}
              >
                <option value="">{year ? "Select make" : "Choose year first"}</option>
                {makes.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
              <ChevronDown className="pointer-events-none absolute right-0 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground transition group-focus-within:rotate-180 group-focus-within:text-brand" aria-hidden="true" />
            </span>
          </label>

          <label
            htmlFor="fit-model"
            className={`group rounded-2xl border px-4 py-2.5 shadow-sm transition focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/10 ${
              !make ? "border-black/5 bg-black/[0.03]" : model ? "border-brand/25 bg-white" : "border-black/10 bg-white"
            }`}
          >
            <span className="block text-[10px] font-black uppercase tracking-[0.14em] text-brand">
              3 · Model
            </span>
            <span className="relative mt-0.5 block">
              <select
                id="fit-model"
                className={select}
                value={model}
                disabled={!make}
                onChange={(e) => {
                  setModel(e.target.value);
                  setEngine("");
                  setTrim("");
                }}
              >
                <option value="">{make ? "Select model" : "Choose make first"}</option>
                {models.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
              <ChevronDown className="pointer-events-none absolute right-0 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground transition group-focus-within:rotate-180 group-focus-within:text-brand" aria-hidden="true" />
            </span>
          </label>

          <label
            htmlFor="fit-engine"
            className={`group rounded-2xl border px-4 py-2.5 shadow-sm transition focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/10 ${
              !model ? "border-black/5 bg-black/[0.03]" : engine ? "border-brand/25 bg-white" : "border-black/10 bg-white"
            }`}
          >
            <span className="block text-[10px] font-black uppercase tracking-[0.14em] text-brand">
              4 · Engine
            </span>
            <span className="relative mt-0.5 block">
              <select
                id="fit-engine"
                className={select}
                value={engine}
                disabled={!model}
                onChange={(e) => {
                  setEngine(e.target.value);
                  setTrim("");
                }}
              >
                <option value="">{!model ? "Choose model first" : "Select engine"}</option>
                {engines.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
              <ChevronDown className="pointer-events-none absolute right-0 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground transition group-focus-within:rotate-180 group-focus-within:text-brand" aria-hidden="true" />
            </span>
          </label>

          <label
            htmlFor="fit-trim"
            className={`group rounded-2xl border px-4 py-2.5 shadow-sm transition focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/10 ${
              !engine ? "border-black/5 bg-black/[0.03]" : trim ? "border-brand/25 bg-white" : "border-black/10 bg-white"
            }`}
          >
            <span className="block text-[10px] font-black uppercase tracking-[0.14em] text-brand">
              5 · Trim
            </span>
            <span className="relative mt-0.5 block">
              <select
                id="fit-trim"
                className={select}
                value={trim}
                disabled={!engine}
                onChange={(e) => {
                  setTrim(e.target.value);
                }}
              >
                <option value="">{!engine ? "Choose engine first" : "Select trim"}</option>
                {trims.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
              <ChevronDown className="pointer-events-none absolute right-0 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground transition group-focus-within:rotate-180 group-focus-within:text-brand" aria-hidden="true" />
            </span>
          </label>
        </div>
      )}

      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
        <span className="text-xs font-black uppercase tracking-[0.14em] text-brand sm:w-14">Or VIN</span>
        <input
          value={vin}
          onChange={(e) => setVin(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 17))}
          onKeyDown={(e) => e.key === "Enter" && vin.length === 17 && checkVin()}
          placeholder="Enter your 17-character VIN"
          aria-label="VIN"
          className="min-w-0 flex-1 rounded-2xl border border-black/10 bg-white px-4 py-2.5 text-sm font-black tracking-wider text-ink outline-none transition placeholder:font-semibold placeholder:tracking-normal focus:border-brand focus:ring-4 focus:ring-brand/10"
        />
        <button
          type="button"
          onClick={checkVin}
          disabled={vin.length !== 17 || vinPending}
          className="rounded-full bg-brand px-6 py-2.5 text-sm font-black text-white transition hover:bg-brand/90 disabled:opacity-50"
        >
          {vinPending ? "Checking..." : "Check VIN"}
        </button>
      </div>
      {vinResult && (
        <p
          role="status"
          className={`cm-fit-in mt-3 flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-sm font-bold ${
            vinResult.ok ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200" : "bg-amber-50 text-amber-800 ring-1 ring-amber-200"
          }`}
        >
          {vinResult.ok ? <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> : <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />}
          <span>{vinResult.text}</span>
        </p>
      )}

      {haveModel && !ready && (
        <p className="mt-3 text-sm font-semibold text-muted-foreground">
          {!engine ? "Now pick your engine" : "Now pick your trim"} to check your exact vehicle.
        </p>
      )}

      {ready && (
        <p
          role="status"
          className={`cm-fit-in mt-3 flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-sm font-bold ${
            fits ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200" : "bg-amber-50 text-amber-800 ring-1 ring-amber-200"
          }`}
        >
          {fits ? <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> : <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />}
          <span>
            {fits
              ? `Yes, it fits a ${vehicle}.`
              : `Not listed for a ${vehicle}. Check the full list below or ask us.`}
          </span>
        </p>
      )}

      <a href="#compatibility" data-open-tab="compatibility" className="mt-3 inline-flex text-sm font-semibold text-brand hover:underline">
        See the full compatibility list
      </a>
    </div>
  );
}
