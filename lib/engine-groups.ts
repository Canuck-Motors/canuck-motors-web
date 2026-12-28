// The catalog stores one engine row per fuel variant ("2L | L4 | 1996cc | ALL" and
// "... | GAS"). Customers only care about the engine itself, so rows that differ only
// by "ALL" or "GAS" are shown (and searched) as one engine, like on canuckmotors.ca.
// Other fuels (diesel, hybrid, electric...) are real, different engines and stay separate.

export type EngineRow = { id: number; engine_name: string; slug: string };

export type EngineGroup = {
  key: string; // stable id for a dropdown
  label: string; // what the customer sees
  slug: string; // used in the page address
  ids: number[]; // every engine row this group covers
};

const FUELS = [
  "ALL",
  "GAS",
  "DIESEL",
  "ELECTRIC",
  "FLEX",
  "CNG",
  "LPG",
  "BI-FUEL",
  "BATTERY EV (EV/BEV)",
  "FUEL CELL EV (FCEV)",
  "FULL HYBRID EV-FLEX (FHEV)",
  "FULL HYBRID EV-GAS (FHEV)",
  "MILD HYBRID EV-GAS (MHEV)",
  "PLUG-IN HYBRID EV-GAS (PHEV)",
];

export function slugifyEngine(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function split(name: string): { base: string; fuel: string } {
  const parts = name.split(" | ");
  const last = parts[parts.length - 1]?.trim().toUpperCase();
  if (parts.length > 1 && FUELS.includes(last)) {
    return { base: parts.slice(0, -1).join(" | ").trim(), fuel: last };
  }
  return { base: name.trim(), fuel: "" };
}

// "ALL" and "GAS" are the same engine for the customer
const plainFuel = (fuel: string) => fuel === "" || fuel === "ALL" || fuel === "GAS";

const splitKey = (key: string) => {
  const i = key.lastIndexOf("|");
  return { base: key.slice(0, i), cls: key.slice(i + 1) };
};

const keyOf = (row: EngineRow) => {
  const { base, fuel } = split(row.engine_name);
  return base + "|" + (plainFuel(fuel) ? "" : fuel);
};

export function groupEngines(rows: EngineRow[]): EngineGroup[] {
  const groups = new Map<string, EngineGroup>();
  for (const r of rows) {
    const key = keyOf(r);
    if (!groups.has(key)) {
      const { base, cls } = splitKey(key);
      const label = cls ? `${base} | ${cls}` : base;
      groups.set(key, { key, label, slug: slugifyEngine(label), ids: [] });
    }
    groups.get(key)!.ids.push(r.id);
  }

  // A part marked "ALL" fuels also fits the diesel / hybrid version of that engine
  for (const g of groups.values()) {
    const { base, cls } = splitKey(g.key);
    if (!cls) continue;
    for (const r of rows) {
      const s = split(r.engine_name);
      if (s.base === base && s.fuel === "ALL" && !g.ids.includes(r.id)) g.ids.push(r.id);
    }
  }

  return Array.from(groups.values()).sort((a, b) =>
    a.label.localeCompare(b.label, undefined, { numeric: true }),
  );
}

// Finds the group for an address segment. Old links ("...-1996cc-all", "...-gas") still work.
export function findEngineGroup(rows: EngineRow[], slug: string): EngineGroup | null {
  const groups = groupEngines(rows);
  const direct = groups.find((g) => g.slug === slug);
  if (direct) return direct;
  const row = rows.find((r) => r.slug === slug);
  if (!row) return null;
  const key = keyOf(row);
  return groups.find((g) => g.key === key) ?? null;
}

export type TrimRow = { id: number; trim_name: string; slug: string };
export type TrimGroup = { name: string; slug: string; ids: number[] };

// The same trim can exist once per engine row, so list each trim name once.
export function groupTrims(rows: TrimRow[]): TrimGroup[] {
  const map = new Map<string, TrimGroup>();
  for (const t of rows) {
    if (t.trim_name === "Unknown") continue;
    const key = t.trim_name.trim().toLowerCase();
    if (!map.has(key)) map.set(key, { name: t.trim_name, slug: t.slug, ids: [] });
    map.get(key)!.ids.push(t.id);
  }
  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
}
