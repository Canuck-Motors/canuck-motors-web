export type DetailPair = { name: string; value: string };
export type PasteMode = "rows" | "lines" | "numbers" | "mixed";
export type PasteChoice = PasteMode | "auto";

function unquote(text: string) {
  return text.trim().replace(/^"(.*)"$/, "$1").replaceAll('""', '"').trim();
}

// Split only outside quoted cells. Keep punctuation and leading zeros intact.
function columns(line: string): string[] {
  if (line.includes("\t")) return line.split("\t");
  const sep = line.match(/[:=|]|\s+[–—-]\s+/) ?? line.match(/\s{2,}/);
  const comma = line.indexOf(",");
  if (sep && (comma < 0 || sep.index! < comma)) {
    return [line.slice(0, sep.index), line.slice(sep.index! + sep[0].length)];
  }
  if (comma < 0) return [line];
  const cells: string[] = [];
  let quoted = false, start = 0;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"' && (quoted || i === start)) quoted = !quoted;
    if (line[i] === "," && !quoted) {
      cells.push(line.slice(start, i));
      start = i + 1;
    }
  }
  return quoted ? [] : [...cells, line.slice(start)];
}

// A line like "Package Weight: 1.8 lb (0.80 kg)", "Package Weight = 1.8 lb", "Package Weight - 1.8 lb" or a tab pair.
// The text before the separator must contain a letter, so a value such as "2.11 - 2.50" or "12:30" is not a pair.
const SEP = /\t+|\s*[:=|]\s*|\s+[–—-]\s+/;
function isPairLine(line: string) {
  const m = line.match(SEP);
  if (!m || m.index === undefined) return false;
  const left = line.slice(0, m.index);
  const right = line.slice(m.index + m[0].length);
  return /[A-Za-z]/.test(left) && right.trim().length > 0;
}

// Mixed paste: "Name: value" lines and "Name" / "value" line pairs in any order.
function parseMixed(lines: { line: string; n: number }[], spec: boolean) {
  const rows: DetailPair[] = [];
  const errors: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const { line, n } = lines[i];
    if (isPairLine(line)) {
      const cells = columns(line).map(unquote);
      const [name = "", value = ""] = cells;
      if (cells.length !== 2 || !value || (spec && !name)) errors.push("Line " + n + " needs a name and value.");
      else rows.push({ name, value });
      continue;
    }
    const next = lines[i + 1];
    if (!next || isPairLine(next.line)) {
      errors.push("Line " + n + " needs a name and value.");
      continue;
    }
    rows.push({ name: unquote(line), value: unquote(next.line) });
    i++;
  }
  return { rows, errors };
}

export function parseDetails(text: string, spec: boolean, mode: PasteMode) {
  const rows: DetailPair[] = [];
  const errors: string[] = [];
  const lines = text.split(/\r\n?|\n/).map((line,i) => ({
    line: line.replace(/\u00a0/g," ").replace(/^ +| +$/g,""), n: i+1
  })).filter(x => x.line.trim());
  if (mode === "mixed") {
    const m = parseMixed(lines, spec);
    if (m.rows.some((r) => r.name.length > 160 || r.value.length > (spec ? 1000 : 160))) m.errors.push("A line is too long.");
    return m;
  }
  for (let i=0; i<lines.length; i++) {
    const {line,n} = lines[i];
    let cells: string[];
    if (mode === "lines") cells = [line,lines[++i]?.line || ""];
    else if (mode === "numbers") cells = ["",line];
    else {
      cells = columns(line);
      if (cells.length === 1 && !spec) {
        const match = line.match(/^(.+)\s+(\S+)$/);
        cells = match ? [match[1],match[2]] : ["",line];
      }
    }
    const [name="",value=""] = cells.map(unquote);
    if (!i && cells.length===2 && (spec
      ? /^(name|specification|attribute|key|spec name)$/i.test(name) && /^(value|spec value)$/i.test(value)
      : /^(brand|manufacturer|make)$/i.test(name) && /^(number|part number|oe number|oe part number|part #)$/i.test(value))) continue;
    if (cells.length!==2 || !value || (spec && !name)) {
      errors.push("Line " + n + " needs " + (spec ? "a name and value." : "a brand and part number, or just a number."));
    } else if (name.length > 160 || value.length > (spec ? 1000 : 160)) {
      errors.push("Line " + n + " is too long.");
    } else {
      rows.push({name,value});
    }
  }
  return {rows,errors};
}

// "auto": try one pair per line / two columns first; if that fails, try name and value on alternating lines.
export function parseAuto(text: string, spec: boolean): ReturnType<typeof parseDetails> & { mode: PasteMode } {
  const rows = parseDetails(text, spec, "rows");
  if (!rows.errors.length) return { ...rows, mode: "rows" };
  const mixed = parseDetails(text, spec, "mixed");
  if (!mixed.errors.length && mixed.rows.length) return { ...mixed, mode: "mixed" };
  const lines = parseDetails(text, spec, "lines");
  if (!lines.errors.length && lines.rows.length) return { ...lines, mode: "lines" };
  return { ...rows, mode: "rows" };
}
