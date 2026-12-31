// Offers shown on the website: shared by the admin page, the AI step and the banners.
// Two colours per offer: a bar colour and its ink, on one calm background. Nothing else competes.
const pair = (label: string, bar: string, ink: string, ground: string, text: string, accent = bar) => ({
  label, bg: ground, text, accent, board: bar, ink, big: ink, edge: "#1a1a1a", neon: text === "#ffffff" ? bar : accent, bits: [bar, text], round: true, btn: bar, btnInk: ink,
});

export const THEMES = {
  midnight: pair("Warm gold", "#fac775", "#412402", "#1a120a", "#ffffff"),
  boxing: pair("Burgundy and cream", "#8f1d22", "#fff3e6", "#f7ede2", "#3b0d10"),
  brand: pair("Canuck red", "#d62828", "#ffffff", "#141416", "#ffffff", "#ff8a8a"),
  winter: pair("Ice blue", "#cfe6f7", "#0b2c4a", "#0b2440", "#ffffff"),
  canada: pair("Red and white", "#c22626", "#ffffff", "#ffffff", "#1a1a1a"),
  summer: pair("Soft apricot", "#ffd9b8", "#6b2a08", "#7a3210", "#ffffff"),
  forest: pair("Pine and cream", "#14523a", "#f3ecd8", "#f4efe2", "#0f3a29"),
  violet: pair("Lavender", "#ddd3fb", "#34205f", "#2a1a4d", "#ffffff"),
  teal: pair("Sea green", "#c5ebe3", "#0b423d", "#0b3a36", "#ffffff"),
  steel: pair("Slate", "#2b3440", "#f2f4f7", "#eef0f3", "#1b222b"),
  sunrise: pair("Sunny yellow", "#ffd65c", "#2b2003", "#1d1a10", "#ffffff"),
  rose: pair("Blush", "#f6cdd6", "#5c1228", "#4a1022", "#ffffff"),
  pumpkin: pair("Pumpkin night", "#ff8a1f", "#1b0d02", "#140b14", "#ffffff"),
  witch: pair("Witch purple", "#c7a4ff", "#23103f", "#170a2b", "#ffffff"),
  slime: pair("Slime green", "#b7e34a", "#18240a", "#10160c", "#ffffff"),
  crimson: pair("Crimson night", "#b3171c", "#ffffff", "#120607", "#ffffff", "#ff8f8f"),
  candy: pair("Candy corn", "#1c1420", "#ff9d3c", "#fff1e0", "#1c1420", "#b84a00"),
  marigold: pair("Marigold", "#ffa62e", "#3a1500", "#3b0f33", "#ffffff"),
  holly: pair("Holly", "#c2232a", "#ffffff", "#0f3a29", "#ffffff", "#ffc9c4"),
  pacific: pair("Pacific blue and gold", "#ffc72c", "#0a2550", "#0b2f6b", "#ffffff"),
  coast: pair("Coast blue", "#1f4e9e", "#ffffff", "#eef4fc", "#12294d"),
  blackred: pair("Black and red", "#d3202a", "#ffffff", "#0a0a0b", "#ffffff", "#ff8a8a"),
  blackyellow: pair("Black and yellow", "#ffe11a", "#0a0a0b", "#0a0a0b", "#ffffff"),
  blackwhite: pair("Black and white", "#ffffff", "#0a0a0b", "#0a0a0b", "#ffffff"),
  blackblue: pair("Black and electric blue", "#4fd8ff", "#04202a", "#0a0a0b", "#ffffff"),
  blacktag: pair("White and black", "#111113", "#ffe11a", "#f3f3f4", "#111113"),
  santa: pair("Santa red", "#fff6ea", "#a5161d", "#a5161d", "#ffffff", "#ffe2a8"),
  evergreen: pair("Evergreen and gold", "#efc65c", "#3a1f05", "#0d3a29", "#ffffff"),
  candycane: pair("Candy cane", "#c2232a", "#ffffff", "#fff3ec", "#7a1016"),
  noel: pair("Wine and gold", "#efc65c", "#4a0b12", "#5e0f17", "#ffffff"),
  wrapping: pair("Cream and pine", "#17603f", "#ffffff", "#f8efdc", "#143a28", "#b01c23"),
  silver: pair("Silver", "#dfe3ea", "#1a2233", "#10141f", "#ffffff"),
  champagne: pair("Champagne", "#efe0c2", "#3a2c12", "#17161c", "#ffffff"),
  maple: pair("Maple red", "#ffe9e6", "#a31515", "#a31515", "#ffffff"),
  harvest: pair("Harvest", "#a84a14", "#fff4e6", "#fbf0e0", "#3d1d08"),
  valentine: pair("Rose petal", "#be3455", "#ffffff", "#fff0f2", "#4a1022"),
  shamrock: pair("Shamrock", "#8fd694", "#0d2a19", "#0d2a19", "#ffffff"),
  spring: pair("Spring green", "#3f7d53", "#ffffff", "#f3f8ee", "#1d3a27"),
};

export type ThemeKey = keyof typeof THEMES;
export const THEME_KEYS = Object.keys(THEMES) as ThemeKey[];

// How a banner is arranged and what moves behind it
export const LAYOUTS = { sign: "Hanging sign", burst: "Spinning star", ticket: "Sale ticket", neon: "Neon light", event: "Event drawing" } as const;
export const PATTERNS = { confetti: "Falling confetti", rays: "Sun rays", stripes: "Moving stripes", orbs: "Soft lights", event: "Event drawings" } as const;
export type LayoutKey = keyof typeof LAYOUTS;
export type PatternKey = keyof typeof PATTERNS;
export const LAYOUT_KEYS = Object.keys(LAYOUTS) as LayoutKey[];
export const PATTERN_KEYS = Object.keys(PATTERNS) as PatternKey[];

// What falls over the top of the home page, and the little drawing used for each event
export const FALLS = { none: "Nothing", snow: "Snow", leaves: "Maple leaves", hearts: "Hearts", sparkles: "Gold sparkles", bats: "Bats and pumpkins", eggs: "Easter eggs" } as const;
export type FallKey = keyof typeof FALLS;
export const FALL_KEYS = Object.keys(FALLS) as FallKey[];
export type MotifKey = "gift" | "star" | "flake" | "ornament" | "leaf" | "diya" | "pumpkin" | "heart" | "flower" | "clover" | "sun" | "tag";

type EventLook = { fall: FallKey; motif: MotifKey; themes: ThemeKey[] };

// Each event: how to recognise it, what falls, its drawing, and the colours that belong to it
const EVENTS: [RegExp, FallKey, MotifKey, ThemeKey[]][] = [
  [/diwali|deepavali/i, "sparkles", "diya", ["marigold", "midnight", "violet", "rose", "sunrise", "crimson"]],
  [/halloween/i, "bats", "pumpkin", ["pumpkin", "witch", "slime", "crimson", "candy"]],
  [/new year/i, "snow", "star", ["midnight", "champagne", "silver", "violet", "winter", "sunrise"]],
  [/boxing/i, "snow", "gift", ["boxing", "holly", "winter", "midnight", "forest", "silver"]],
  [/christmas|xmas|holiday/i, "snow", "ornament", ["holly", "santa", "evergreen", "candycane", "noel", "wrapping"]],
  [/winter|snow/i, "snow", "flake", ["winter", "silver", "teal", "steel", "violet"]],
  [/black friday|cyber/i, "none", "tag", ["blackred", "blackyellow", "blackwhite", "blackblue", "blacktag"]],
  [/canada day/i, "leaves", "leaf", ["canada", "maple", "brand", "crimson", "boxing"]],
  [/\bb\.?\s?c\.? day|british columbia/i, "none", "sun", ["pacific", "coast", "sunrise", "summer", "teal"]],
  [/thanksgiving|autumn/i, "leaves", "leaf", ["harvest", "marigold", "summer", "boxing", "forest", "sunrise"]],
  [/valentine/i, "hearts", "heart", ["valentine", "rose", "crimson", "canada", "maple"]],
  [/mother|father/i, "hearts", "heart", ["valentine", "rose", "violet", "teal", "champagne"]],
  [/patrick/i, "none", "clover", ["shamrock", "forest", "spring", "slime", "midnight"]],
  [/easter/i, "eggs", "flower", ["spring", "violet", "rose", "teal", "sunrise"]],
  [/spring/i, "none", "flower", ["spring", "violet", "rose", "teal", "sunrise"]],
  [/summer|victoria day|labou?r day|long weekend/i, "none", "tag", ["summer", "sunrise", "teal", "marigold", "winter"]],
];

// Recognises a well-known event from the offer's own name. No themes = not a known event.
export function eventLook(c: { sign_top?: string; badge?: string; headline?: string }): EventLook {
  for (const words of [c.sign_top, c.badge, c.headline]) {
    const found = EVENTS.find(([pattern]) => pattern.test(words ?? ""));
    if (found) return { fall: found[1], motif: found[2], themes: found[3] };
  }
  return { fall: "none", motif: "tag", themes: [] };
}

// "2d 23h 51m", then minutes and seconds in the last hour
export function shortTime(ms: number) {
  const s = Math.floor(ms / 1000);
  const [d, h, m] = [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60];
  return d > 0 ? `${d}d ${h}h ${m}m` : h > 0 ? `${h}h ${m}m` : `${m}m ${s % 60}s`;
}

export type PromoContent = {
  badge: string;
  headline: string;
  subline: string;
  cta: string;
  sign_top: string;
  sign_big: string;
  theme: ThemeKey;
  layout: LayoutKey;
  pattern: PatternKey;
  fall: FallKey;
  flip: boolean; // picture on the left
};

export const LIMITS = { badge: 24, headline: 50, subline: 120, cta: 22, sign_top: 18, sign_big: 9 } as const;

export type Promo = {
  id: number;
  content: PromoContent;
  link: string;
  show_sign: boolean;
  show_home: boolean;
  starts_at: string;
  ends_at: string;
  updated_at?: string;
};
export type AdminPromo = Promo & { status: "draft" | "live"; discount_percent?: number | null };

type Dates = { starts_at: string; ends_at: string };

/** Only one offer can be live at a time. One starting now replaces the running one; any other overlap is refused. */
export function liveClash<T extends Dates>(next: Dates, others: T[], now: number): { replace: T[]; blocked: T | null } {
  const at = (v: string) => new Date(v).getTime();
  const clash = others.filter((o) => at(o.starts_at) < at(next.ends_at) && at(o.ends_at) > at(next.starts_at) && at(o.ends_at) > now);
  const running = (o: Dates) => at(o.starts_at) <= now;
  const replace = running(next) ? clash.filter(running) : [];
  return { replace, blocked: clash.find((o) => !replace.includes(o)) ?? null };
}

// Checks untrusted text (from the AI or the form). Returns null when something needed is missing.
export function parseContent(raw: unknown): PromoContent | null {
  const input = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const out = {} as Record<keyof typeof LIMITS, string>;
  for (const key of Object.keys(LIMITS) as (keyof typeof LIMITS)[]) {
    const text = typeof input[key] === "string" ? (input[key] as string).replace(/\s+/g, " ").trim() : "";
    if (text.length > LIMITS[key]) return null;
    out[key] = text;
  }
  if (!out.headline || !out.cta || !out.sign_big) return null;
  const theme = THEME_KEYS.find((k) => k === input.theme) ?? "brand";
  // Offers saved before layouts existed keep the hanging sign
  const layout = LAYOUT_KEYS.find((k) => k === input.layout) ?? "sign";
  const pattern = PATTERN_KEYS.find((k) => k === input.pattern) ?? "confetti";
  const usual = eventLook(out).fall;
  // Easter offers saved before the eggs existed say "none": they get the eggs too
  const fall = FALL_KEYS.find((k) => k === input.fall && !(k === "none" && usual === "eggs")) ?? usual;
  return { ...out, theme, layout, pattern, fall, flip: input.flip === true };
}

// Only pages on our own site
export function safeLink(raw: unknown) {
  const link = typeof raw === "string" ? raw.trim().slice(0, 200) : "";
  return /^\/(?![/\\])[^\s\\]*$/.test(link) ? link : null;
}

const numbers = (text: string) => (text.match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(/,/g, ""));

// "twenty five percent" and "half price" count as 25 and 50
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const SMALL: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15, half: 50 };
function spelledNumbers(text: string) {
  const words = text.toLowerCase().match(/[a-z]+/g) ?? [];
  return words.flatMap((w, i) => {
    const small = SMALL[words[i + 1]];
    return TENS[w] ? [String(TENS[w]), ...(small < 10 ? [String(TENS[w] + small)] : [])] : SMALL[w] ? [String(SMALL[w])] : [];
  });
}

// The numbers (a discount, price or date) in a text that the admin never gave
export function inventedNumbers(prompt: string, text: string) {
  const given = new Set([...numbers(prompt), ...spelledNumbers(prompt)]);
  return numbers(text).filter((n) => !given.has(n));
}

// Cleans one AI banner. Small slips are fixed (a long name is cut at a word, an extra line with a made-up
// number is dropped); a wrong or too long main text is refused, with the reason so the AI can correct it.
export function tidyBanner(prompt: string, raw: unknown): { content: PromoContent } | { problem: string } {
  const input = { ...(raw && typeof raw === "object" ? raw : {}) } as Record<string, unknown>;
  for (const key of Object.keys(LIMITS) as (keyof typeof LIMITS)[]) {
    let text = typeof input[key] === "string" ? (input[key] as string).replace(/\s+/g, " ").trim() : "";
    const optional = key === "badge" || key === "subline" || key === "sign_top";
    const invented = inventedNumbers(prompt, text);
    if (invented.length) {
      if (!optional) return { problem: `${key} "${text}" uses ${invented.join(", ")}, which the admin did not give` };
      text = "";
    }
    if (text.length > LIMITS[key]) {
      if (key === "subline") text = "";
      else if (optional) text = text.slice(0, LIMITS[key] + 1).replace(/\s*\S*$/, "");
      else return { problem: `${key} "${text}" is ${text.length} characters, the maximum is ${LIMITS[key]}` };
    }
    input[key] = text;
  }
  const content = parseContent(input);
  return content ? { content } : { problem: "headline, cta and sign_big must not be empty" };
}

// The event name, e.g. "New Year sale". database/promo_discount.sql picks it the same way.
export const offerName = (c: Partial<PromoContent>) => c.sign_top || c.badge || c.headline || "Offer";

export type Discount = { percent: number; name: string; ends_at: string };

// One item's price during an offer, in cents. Rounds the same way as apply_order_discount in the database.
export const discountedCents = (cents: number, percent: number) => Math.round((cents * (100 - percent)) / 100);

// Every "30%" written on a banner, so it can't promise something checkout doesn't give
export function bannerPercents(content: PromoContent) {
  const written = (Object.keys(LIMITS) as (keyof typeof LIMITS)[]).map((key) => content[key]).join(" ");
  return [...new Set((written.match(/\d+(?:\.\d+)?(?=\s*%)/g) ?? []).map(Number))];
}

export function shuffle<T>(list: readonly T[], random = Math.random): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// Gives each option its own look: a different layout, background and colour set. A known event only
// ever gets its own colours; otherwise the AI's suggestions come first. Colours already shown go last.
export function dressOptions(options: PromoContent[], suited: ThemeKey[], seen: ThemeKey[], random = Math.random): PromoContent[] {
  if (!options.length) return [];
  const own = eventLook(options[0]).themes;
  const pool = own.length ? shuffle(own, random) : [...new Set([...shuffle(suited, random), ...shuffle(THEME_KEYS, random)])].slice(0, Math.max(10, suited.length));
  const themes = [...pool.filter((k) => !seen.includes(k)), ...pool.filter((k) => seen.includes(k)).sort((a, b) => seen.lastIndexOf(a) - seen.lastIndexOf(b))];
  const layouts = shuffle(LAYOUT_KEYS, random);
  const patterns = shuffle(PATTERN_KEYS, random);
  return options.map((o, i) => ({
    ...o,
    theme: themes[i % themes.length],
    layout: layouts[i % layouts.length],
    pattern: patterns[i % patterns.length],
    flip: random() < 0.4,
  }));
}
