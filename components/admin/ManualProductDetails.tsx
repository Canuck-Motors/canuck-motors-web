"use client";

import type { ReactNode } from "react";
import { useRef, useState } from "react";
import { parseAuto, parseDetails, type DetailPair, type PasteChoice, type PasteMode } from "@/lib/parse-product-pairs";
import {
  Car,
  ChevronDown,
  Download,
  FileSpreadsheet,
  ClipboardPaste,
  Hash,
  Link2,
  ListChecks,
  Tags,
  type LucideIcon,
  Plus,
  Search,
  X,
} from "lucide-react";
import {
  findManualVehicles,
  previewVehicleFile,
  type ManualVehicle,
} from "@/app/admin/inventory/import/product-actions";
import type { VehicleFileRow } from "@/lib/inventory-import";
import { parseVehiclePaste } from "@/lib/vehicle-paste";

export type ExistingVehicle = { fitId: number; label: string; body: string; note: string };
export type DetailsInitial = {
  amazon: string;
  specs: DetailPair[];
  oe: DetailPair[];
  other: DetailPair[];
  vehicles: ExistingVehicle[];
};

const field =
  "mt-1 w-full min-w-0 rounded-xl border border-black/10 bg-white px-3 py-2.5 text-sm font-normal text-ink";
const add =
  "inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-bold text-brand hover:bg-brand-tint disabled:opacity-50";
const remove = "self-end rounded-lg p-3 text-muted-foreground hover:bg-red-50 hover:text-brand";
export function Section({
  title,
  icon: Icon,
  children,
  count,
  issue = false,
  defaultOpen = false,
}: {
  title: string;
  icon: LucideIcon;
  children: ReactNode;
  count?: number;
  issue?: boolean;
  defaultOpen?: boolean;
}) {
  return (
    <details open={defaultOpen} className="group min-w-0 overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm transition open:border-brand open:shadow-md open:ring-2 open:ring-brand/15">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-4 text-sm font-bold hover:bg-zinc-50 group-open:bg-brand-tint group-open:text-brand-dark sm:px-6 [&::-webkit-details-marker]:hidden">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-zinc-100 text-zinc-600 transition group-open:bg-brand group-open:text-white">
          <Icon size={18} />
        </span>
        {title}
        {issue ? (
          <span className="text-xs text-red-700">Check rows</span>
        ) : (
          !!count && <span className="rounded-md bg-zinc-100 px-2">{count}</span>
        )}
        <span className="ml-auto flex shrink-0 items-center gap-1.5 text-xs font-semibold text-zinc-500 group-open:text-brand-dark">
          <span className="group-open:hidden">Open</span>
          <span className="hidden group-open:inline">Close</span>
          <ChevronDown size={17} className="group-open:rotate-180" />
        </span>
      </summary>
      <div className="min-w-0 px-4 pb-5 pt-4 sm:px-6">{children}</div>
    </details>
  );
}

function Pairs({
  title,
  group,
  hint,
  initial = [],
}: {
  title: string;
  group: string;
  hint: string;
  initial?: DetailPair[];
}) {
  const [rows, setRows] = useState<(DetailPair & { id: number })[]>(() =>
    initial.map((pair, i) => ({ ...pair, id: i })),
  );
  const sequence = useRef(initial.length);
  const [open, setOpen] = useState(false);
  const [raw, setRaw] = useState("");
  const [choice, setChoice] = useState<PasteChoice>("auto");
  const spec = group === "specs";
  const parsed =
    choice === "auto" ? parseAuto(raw, spec) : { ...parseDetails(raw, spec, choice), mode: choice as PasteMode };
  const mode: PasteMode = parsed.mode;
  const count = rows.length + parsed.rows.length;
  const errors = [...parsed.errors];
  if (count > 500) errors.unshift("Use up to 500 entries per section.");
  const seen = new Set<string>();
  for (const row of [...rows, ...parsed.rows]) {
    const key = JSON.stringify([row.name.trim().toLowerCase(), spec ? "" : row.value.trim().toLowerCase()]);
    if (!row.value.trim()) continue;
    if (seen.has(key)) errors.push("Duplicate entry: " + (spec ? row.name : row.name + " " + row.value));
    seen.add(key);
  }
  function append(pairs: DetailPair[]) {
    setRows([...rows, ...pairs.map((pair) => ({ ...pair, id: sequence.current++ }))]);
  }
  return (
    <Section
      title={title}
      icon={spec ? ListChecks : group === "oe" ? Hash : Tags}
      count={count}
      issue={errors.length > 0}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1">
          <button type="button" className={add} aria-expanded={open} onClick={() => setOpen(!open)}>
            <ClipboardPaste size={16} />
            {open ? "Hide paste area" : "Paste multiple"}
          </button>
          <button
            type="button"
            className={add}
            disabled={count >= 500}
            onClick={() => append([{ name: "", value: "" }])}
          >
            <Plus size={16} />
            {spec ? "Add specification" : group === "oe" ? "Add OE number" : "Add other number"}
          </button>
        </div>
      </div>
      {!count && !open && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
      {open && (
        <div className="mt-3 rounded-xl bg-secondary/40 p-3">
          <label className="block text-xs font-semibold">
            Paste format
            <select className={field} value={choice} onChange={(e) => setChoice(e.target.value as PasteChoice)}>
              <option value="auto">Detect automatically (recommended)</option>
              <option value="rows">Two columns or one pair per line</option>
              <option value="lines">
                {spec ? "Name and value on alternating lines" : "Brand and number on alternating lines"}
              </option>
              {!spec && <option value="numbers">Part numbers only, one per line</option>}
            </select>
          </label>
          <p className="mt-3 text-sm">
            {choice === "auto"
              ? "Just paste it. Two columns from Excel, \"Name: value\" lines, or a name on one line and its value on the next all work."
              : mode === "rows"
              ? "Paste two columns from Excel or Sheets, or separate each pair with a colon, pipe, equals sign or comma."
              : mode === "lines"
                ? "Paste the first field on one line, then its value on the next. Repeat for each pair."
                : "Keep spaces and hyphens inside each number."}
          </p>
          <textarea
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            rows={5}
            spellCheck={false}
            maxLength={600000}
            aria-label={"Paste " + title}
            className={field + " font-mono"}
            placeholder={
              mode === "numbers"
                ? "00123-A\n00456-B"
                : (spec ? "Material: Ceramic\nPosition: Front" : "Ford: 00123-A\nFord: 00456-B").replaceAll(
                    ": ",
                    mode === "lines" ? "\n" : ": ",
                  )
            }
          />
        </div>
      )}
      {raw && (
        <div className="mt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium" role="status">
              {parsed.rows.length} pasted rows · Included when you save
              {choice === "auto" && parsed.rows.length > 0 && (
                <span className="ml-2 text-xs font-normal text-zinc-500">
                  (detected: {mode === "lines" ? "name and value on alternating lines" : mode === "mixed" ? "mixed lines" : "one pair per line"})
                </span>
              )}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                className={add}
                disabled={!parsed.rows.length || !!parsed.errors.length || count > 500}
                onClick={() => {
                  append(parsed.rows);
                  setRaw("");
                  setOpen(false);
                }}
              >
                Edit as rows
              </button>
              <button type="button" className={add} onClick={() => setRaw("")}>
                Clear paste
              </button>
            </div>
          </div>
          {parsed.rows.length > 0 && (
            <div className="max-h-56 overflow-auto rounded-lg border border-black/10">
              <table className="w-full table-fixed text-left text-sm">
                <thead className="sticky top-0 bg-white">
                  <tr>
                    <th className="p-2">{spec ? "Name" : "Brand"}</th>
                    <th className="p-2">{spec ? "Value" : "Part number"}</th>
                  </tr>
                </thead>
                <tbody>
                  {parsed.rows.slice(0, 500).map((r, i) => (
                    <tr key={i} className="border-t border-black/5">
                      <td className="break-words p-2">{r.name || "—"}</td>
                      <td className="break-words p-2">{r.value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <input type="hidden" name={group + "Paste"} value={raw} />
          <input type="hidden" name={group + "Mode"} value={mode} />
        </div>
      )}
      {errors.length > 0 && (
        <p data-import-error="true" tabIndex={-1} role="alert" className="mt-2 text-sm text-red-700">
          {errors.slice(0, 3).join(" ")}
          {errors.length > 3 && " More rows need review."}
        </p>
      )}
      {rows.map((row, i) => (
        <div
          key={row.id}
          className="mt-3 grid grid-cols-[1fr_auto] gap-2 text-xs font-semibold sm:grid-cols-[1fr_1fr_auto]"
        >
          <label className="col-span-2 min-w-0 sm:col-span-1">
            {spec ? "Name" : "Brand (optional)"}
            <input
              className={field}
              name={group + "Name"}
              required={spec}
              maxLength={160}
              value={row.name}
              onChange={(e) =>
                setRows(rows.map((r) => (r.id === row.id ? { ...r, name: e.target.value } : r)))
              }
              placeholder={spec ? "Material" : "Brand name"}
            />
          </label>
          <label className="min-w-0">
            {spec ? "Value" : "Part number"}
            <input
              className={field}
              name={group + "Value"}
              required
              maxLength={spec ? 1000 : 160}
              value={row.value}
              onChange={(e) =>
                setRows(rows.map((r) => (r.id === row.id ? { ...r, value: e.target.value } : r)))
              }
              placeholder={spec ? "Ceramic" : "Include any leading zeros"}
            />
          </label>
          <button
            type="button"
            className={remove}
            aria-label={`Remove ${title} row ${i + 1}`}
            onClick={() => setRows(rows.filter((r) => r.id !== row.id))}
          >
            <X size={18} />
          </button>
        </div>
      ))}
    </Section>
  );
}

function NewVehicle({ index, onRemove }: { index: number; onRemove: () => void }) {
  const maxYear = new Date().getFullYear() + 2;
  return (
    <fieldset className="mt-4 rounded-xl border border-black/10 bg-secondary/40 p-3">
      <legend className="px-1 text-sm font-bold">New vehicle {index + 1}</legend>
      <div className="grid gap-3 text-sm sm:grid-cols-2">
        <label>
          Year
          <input
            className={field}
            name="newYear"
            type="number"
            min={1886}
            max={maxYear}
            required
            placeholder="2024"
          />
        </label>
        <label>
          Through year (optional)
          <input
            className={field}
            name="newEndYear"
            type="number"
            min={1886}
            max={maxYear}
            placeholder="2026"
          />
        </label>
        <label>
          Make
          <input className={field} name="newMake" required maxLength={150} placeholder="Ford" />
        </label>
        <label>
          Model
          <input className={field} name="newModel" required maxLength={150} placeholder="F-150" />
        </label>
        <label>
          Engine
          <input className={field} name="newEngine" required maxLength={150} placeholder="2.7L | V6" />
        </label>
        <label>
          Fuel (optional)
          <select className={field} name="newFuel">
            <option value="">Unspecified</option>
            {["GAS", "DIESEL", "ELECTRIC", "HYBRID", "ALL"].map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </label>
        <label>
          Trim
          <input className={field} name="newTrim" required maxLength={150} placeholder="XLT" />
        </label>
        <label>
          Body type (optional)
          <input className={field} name="newBody" maxLength={120} placeholder="Crew cab" />
        </label>
        <label className="sm:col-span-2">
          Fitment note (optional)
          <input className={field} name="newNote" maxLength={500} placeholder="Front axle only" />
        </label>
      </div>
      <button type="button" className={add + " mt-2"} onClick={onRemove}>
        <X size={16} />
        Remove vehicle
      </button>
    </fieldset>
  );
}

function Vehicles({ existing = [] }: { existing?: ExistingVehicle[] }) {
  const [removed, setRemoved] = useState<Set<number>>(new Set());
  const [filter, setFilter] = useState("");
  const [manual, setManual] = useState<number[]>([]);
  const serial = useRef(0);
  const [selected, setSelected] = useState<ManualVehicle[]>([]);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ManualVehicle[]>([]);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploaded, setUploaded] = useState<VehicleFileRow[]>([]);
  const [fileInfo, setFileInfo] = useState<{ ok: boolean; text: string; problems: string[] } | null>(null);
  const [fileBusy, setFileBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const [pasteText, setPasteText] = useState("");
  const pasted = parseVehiclePaste(pasteText);
  const vkey = (v: VehicleFileRow) => [v.year, v.endYear, v.make, v.model, v.engine, v.trim].join("|").toLowerCase();
  // Rows still sitting in the paste box are saved too, so the count and the save never disagree.
  const queued = (() => {
    const seen = new Set(uploaded.map(vkey));
    return pasted.rows.filter((r) => !seen.has(vkey(r)) && seen.add(vkey(r)));
  })();
  const allVehicles = [...uploaded, ...queued].slice(0, 500);
  function addPasted() {
    setUploaded((old) => {
      const seen = new Set(old.map(vkey));
      const fresh = pasted.rows.filter((r) => !seen.has(vkey(r)) && seen.add(vkey(r)));
      return [...old, ...fresh].slice(0, 500);
    });
    setPasteText("");
  }
  async function uploadFile(file: File) {
    setFileBusy(true);
    setFileInfo(null);
    try {
      const fd = new FormData();
      fd.set("file", file);
      const r = await previewVehicleFile(fd);
      if (!r.ok) {
        setFileInfo({ ok: false, text: r.error || "Could not read the file.", problems: r.problems ?? [] });
        return;
      }
      setUploaded(r.rows ?? []);
      setFileInfo({
        ok: true,
        text: `${r.rows?.length ?? 0} vehicles from ${r.fileName} will be added when you save the product.`,
        problems: r.problems ?? [],
      });
    } catch {
      setFileInfo({ ok: false, text: "The upload failed. Check the file and try again.", problems: [] });
    } finally {
      setFileBusy(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }
  const select = (vehicle: ManualVehicle) => {
    setSelected((old) =>
      old.length >= 500 || old.some((v) => v.id === vehicle.id) ? old : [...old, vehicle],
    );
  };
  async function search() {
    if (busy || query.trim().length < 2) return;
    setBusy(true);
    setResults([]);
    setNotice("");
    try {
      const matches = await findManualVehicles(query.trim());
      setResults(matches.slice(0, 60));
      setNotice(
        matches.length > 60
          ? "Showing 60 matches. Include a year, engine or trim to narrow the list."
          : matches.length
            ? "Select each compatible vehicle below."
            : "No matches. Choose Add new vehicle to enter it manually.",
      );
    } catch {
      setNotice("Could not load vehicles. Please retry your search.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Section icon={Car} title="Vehicle compatibility" count={existing.length - removed.size + selected.length + manual.length + allVehicles.length}>
      {existing.length > 0 && (
        <div className="mb-4 rounded-xl border border-zinc-200 bg-zinc-50 p-4">
          <p className="text-sm font-bold">
            Currently fits {existing.length - removed.size} vehicle{existing.length - removed.size === 1 ? "" : "s"}
            {removed.size > 0 && <span className="font-normal text-amber-800"> · {removed.size} will be removed when you save</span>}
          </p>
          <input
            type="search"
            aria-label="Filter current vehicles"
            placeholder="Filter, e.g. Chrysler 2008"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className={field}
          />
          <div className="mt-2 max-h-64 overflow-y-auto rounded-lg border border-black/10 bg-white">
            {existing
              .filter((v) => {
                const t = filter.toLowerCase().split(/\s+/).filter(Boolean);
                return t.every((w) => v.label.toLowerCase().includes(w));
              })
              .slice(0, 400)
              .map((v) => {
                const gone = removed.has(v.fitId);
                return (
                  <div key={v.fitId} className="flex items-center justify-between gap-2 border-b border-black/5 px-3 py-1.5 text-xs">
                    <span className={gone ? "text-zinc-400 line-through" : ""}>
                      {v.label}
                      {v.note ? <span className="text-zinc-500"> · {v.note}</span> : null}
                    </span>
                    <button
                      type="button"
                      className="shrink-0 rounded px-2 py-1 font-bold text-brand hover:bg-brand-tint"
                      onClick={() =>
                        setRemoved((old) => {
                          const next = new Set(old);
                          if (!next.delete(v.fitId)) next.add(v.fitId);
                          return next;
                        })
                      }
                    >
                      {gone ? "Undo" : "Remove"}
                    </button>
                  </div>
                );
              })}
          </div>
          {existing.length > 400 && <p className="mt-1 text-xs text-zinc-500">Showing up to 400. Use the filter to find others.</p>}
          {[...removed].map((id) => (
            <input key={id} type="hidden" name="removeFitment" value={id} />
          ))}
        </div>
      )}
      <div className="mt-3 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-4">
        <p className="flex items-center gap-2 text-sm font-bold">
          <FileSpreadsheet size={18} className="text-brand" />
          Have many vehicles? Upload an Excel or CSV file
        </p>
        <p className="mt-1 text-xs text-zinc-600">
          Columns: Year, Make, Model, Engine, Trim (required). Through year, Fuel, Body type and Note are
          optional. Up to 500 vehicles.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <input
            ref={fileInput}
            type="file"
            accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
            disabled={fileBusy}
            aria-label="Upload vehicle list"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void uploadFile(f);
            }}
            className="block min-w-0 text-sm file:mr-3 file:cursor-pointer file:rounded-lg file:border file:border-zinc-200 file:bg-white file:px-3 file:py-2 file:font-semibold"
          />
          <button
            type="button"
            className={add}
            onClick={() => {
              const a = document.createElement("a");
              a.href = URL.createObjectURL(
                new Blob(
                  [
                    "Year,Through year,Make,Model,Engine,Trim,Fuel,Body type,Note\n2020,2022,Ford,F-150,2.7L | V6,XLT,GAS,Crew cab,\n",
                  ],
                  { type: "text/csv" },
                ),
              );
              a.download = "vehicle-compatibility-template.csv";
              a.click();
              URL.revokeObjectURL(a.href);
            }}
          >
            <Download size={16} />
            Download template
          </button>
        </div>
        {fileBusy && <p className="mt-2 text-xs text-zinc-600">Reading file…</p>}
        {fileInfo && (
          <div role="status" className="mt-2 text-sm">
            <p className={fileInfo.ok ? "font-semibold text-emerald-700" : "font-semibold text-red-700"}>
              {fileInfo.text}
            </p>
            {fileInfo.problems.length > 0 && (
              <p className="mt-1 text-xs text-amber-800">
                {fileInfo.problems.length} row{fileInfo.problems.length === 1 ? "" : "s"} skipped.{" "}
                {fileInfo.problems.slice(0, 3).join(" · ")}
                {fileInfo.problems.length > 3 && " …"}
              </p>
            )}
            {uploaded.length > 0 && (
              <button type="button" className={add} onClick={() => { setUploaded([]); setFileInfo(null); }}>
                <X size={16} />
                Remove uploaded vehicles
              </button>
            )}
          </div>
        )}
        <div className="mt-4 border-t border-zinc-200 pt-4">
          <p className="flex items-center gap-2 text-sm font-bold">
            <ClipboardPaste size={18} className="text-brand" />
            Or paste a table from Excel (any number of rows)
          </p>
          <p className="mt-1 text-xs text-zinc-600">
            Copy the cells from Excel or Google Sheets and paste them here. The columns are found
            automatically from the header names (Year, Brand/Make, Model, Engine, Fuel type, Trim, Body type,
            Comment). With no header, use that order.
          </p>
          <textarea
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            rows={5}
            spellCheck={false}
            aria-label="Paste vehicle table"
            placeholder={"Year\tBrand\tModel\tEngine\tFuel type\tTrim\tBody type\tComment\n2008\tChrysler\tTown & Country\t3.3L V6\tGAS\tLX\tAllTypes\tIncludes gasket"}
            className={field + " font-mono"}
          />
          {pasteText.trim() && (
            <div className="mt-2" role="status">
              <p className="text-sm font-semibold">
                {pasted.rows.length} vehicle{pasted.rows.length === 1 ? "" : "s"} recognised · included when you save
                {pasted.problems.length > 0 && (
                  <span className="text-amber-800"> · {pasted.problems.length} need a fix</span>
                )}
              </p>
              {pasted.rows.length > 0 && (
                <div className="mt-2 max-h-56 overflow-auto rounded-lg border border-black/10 bg-white">
                  <table className="w-full min-w-[640px] text-left text-xs">
                    <thead className="sticky top-0 bg-zinc-100">
                      <tr>
                        {["Year", "Make", "Model", "Engine", "Fuel", "Trim", "Body", "Note"].map((h) => (
                          <th key={h} className="p-2">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {pasted.rows.map((r) => (
                        <tr key={r.row_number} className="border-t border-black/5">
                          <td className="p-2">{r.year}{r.endYear ? "–" + r.endYear : ""}</td>
                          <td className="p-2">{r.make}</td>
                          <td className="p-2">{r.model}</td>
                          <td className="p-2">{r.engine}</td>
                          <td className="p-2">{r.fuel || "—"}</td>
                          <td className="p-2">{r.trim}</td>
                          <td className="p-2">{r.body || "—"}</td>
                          <td className="p-2">{r.note || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {pasted.problems.length > 0 && (
                <p className="mt-1 text-xs text-red-700">
                  {pasted.problems.slice(0, 3).join(" · ")}
                  {pasted.problems.length > 3 && " …"}
                </p>
              )}
              <div className="mt-2 flex gap-2">
                <button type="button" className={add + " bg-brand-tint"} disabled={!pasted.rows.length} onClick={addPasted}>
                  <Plus size={16} />
                  Move to list
                </button>
                <button type="button" className={add} onClick={() => setPasteText("")}>
                  Clear
                </button>
              </div>
            </div>
          )}
        </div>
        {uploaded.length > 0 && (
          <div className="mt-4 border-t border-zinc-200 pt-3">
            <p className="text-sm font-bold">{uploaded.length} vehicles will be added when you save</p>
            <div className="mt-2 max-h-48 overflow-auto rounded-lg border border-black/10 bg-white">
              {uploaded.map((v, i) => (
                <div key={vkey(v) + i} className="flex items-center justify-between gap-2 border-b border-black/5 px-3 py-1.5 text-xs">
                  <span>
                    {v.year}{v.endYear ? "–" + v.endYear : ""} {v.make} {v.model} · {v.engine} · {v.trim}
                  </span>
                  <button
                    type="button"
                    className="rounded p-1 text-muted-foreground hover:bg-red-50 hover:text-brand"
                    aria-label={"Remove " + v.make + " " + v.model}
                    onClick={() => setUploaded(uploaded.filter((_, j) => j !== i))}
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
        {allVehicles.map((v, i) => (
          <span key={vkey(v) + i} hidden>
            <input type="hidden" name="newYear" value={v.year} />
            <input type="hidden" name="newEndYear" value={v.endYear} />
            <input type="hidden" name="newMake" value={v.make} />
            <input type="hidden" name="newModel" value={v.model} />
            <input type="hidden" name="newEngine" value={v.engine} />
            <input type="hidden" name="newFuel" value={v.fuel} />
            <input type="hidden" name="newTrim" value={v.trim} />
            <input type="hidden" name="newBody" value={v.body} />
            <input type="hidden" name="newNote" value={v.note} />
          </span>
        ))}
      </div>
      <p className="mb-2 mt-4 text-xs text-muted-foreground">
        Or search the vehicle catalog by year, make, model, engine or trim and select the ones that fit.
      </p>
      <div className="flex items-center gap-2">
        <input
          type="search"
          aria-label="Search vehicle catalog"
          placeholder="2020 Ford F-150"
          className={field}
          value={query}
          maxLength={100}
          readOnly={busy}
          onChange={(e) => {
            setQuery(e.target.value);
            setResults([]);
            setNotice("");
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void search();
            }
          }}
        />
        <button type="button" className={add} disabled={busy || query.trim().length < 2} onClick={search}>
          <Search size={16} />
          {busy ? "Searching…" : "Search"}
        </button>
      </div>
      <p role="status" className="mt-2 text-xs text-muted-foreground">
        {selected.length >= 500 ? "500 vehicles selected." : notice}
      </p>
      {results.length > 0 && (
        <div className="mt-2 max-h-56 overflow-y-auto rounded-xl border border-black/10">
          {results.map((v) => {
            const chosen = selected.some((s) => s.id === v.id);
            return (
              <button
                type="button"
                key={v.id}
                className="flex w-full justify-between gap-3 border-b border-black/5 px-3 py-2 text-left text-sm hover:bg-brand-tint disabled:bg-secondary/50"
                disabled={chosen || selected.length >= 500}
                onClick={() => select(v)}
              >
                <span>{v.label}</span>
                <span className="font-bold text-brand">{chosen ? "Added" : "Add"}</span>
              </button>
            );
          })}
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={add + " bg-brand-tint"}
          disabled={manual.length + selected.length >= 500}
          onClick={() => setManual([...manual, serial.current++])}
        >
          <Plus size={16} />
          Add new vehicle
        </button>
        <p className="text-xs text-muted-foreground">
          New vehicles join the catalog when you save the product. Matching entries are reused.
        </p>
      </div>
      {manual.map((id, i) => (
        <NewVehicle key={id} index={i} onRemove={() => setManual(manual.filter((n) => n !== id))} />
      ))}
      {selected.map((v) => (
        <div key={v.id} className="mt-3 rounded-xl bg-secondary/50 p-3 text-sm">
          <input type="hidden" name="vehicleId" value={v.id} />
          <div className="flex items-center justify-between gap-2">
            <strong>{v.label}</strong>
            <button
              type="button"
              className={remove}
              aria-label={"Remove " + v.label}
              onClick={() => setSelected(selected.filter((s) => s.id !== v.id))}
            >
              <X size={18} />
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              Body type (optional)
              <input name="vehicleBody" className={field} maxLength={120} />
            </label>
            <label>
              Fitment note (optional)
              <input name="vehicleNote" className={field} maxLength={500} />
            </label>
          </div>
        </div>
      ))}
    </Section>
  );
}

export default function ManualProductDetails({ initial }: { initial?: DetailsInitial }) {
  const [url, setUrl] = useState(initial?.amazon ?? "");
  return (
    <div className="space-y-4">
      <Section title="Amazon product link" icon={Link2} count={url.trim() ? 1 : 0}>
        <label className="block text-sm font-semibold">
          Product URL
          <input
            type="url"
            className={field}
            name="amazon"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            maxLength={2048}
            placeholder="https://www.amazon.ca/dp/…"
          />
        </label>
        <p className="mt-2 text-xs text-zinc-600">
          Used when Amazon checkout is enabled. Paste an HTTPS link from amazon.ca, amazon.com, a.co or
          amzn.to.
        </p>
      </Section>
      <Pairs
        group="specs"
        initial={initial?.specs}
        title="Specifications"
        hint="Add attributes such as material, finish or dimensions."
      />
      <Vehicles existing={initial?.vehicles} />
      <Pairs
        group="oe"
        initial={initial?.oe}
        title="OE part numbers"
        hint="Original equipment references from the vehicle manufacturer."
      />
      <Pairs
        group="other"
        initial={initial?.other}
        title="Other part numbers"
        hint="Interchange and equivalent part numbers from other brands."
      />
    </div>
  );
}
