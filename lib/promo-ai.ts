import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { dressOptions, LIMITS, shuffle, tidyBanner, THEME_KEYS, THEMES, type PromoContent, type ThemeKey } from "@/lib/promo";

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const MODEL = process.env.BLOG_MODEL ?? "claude-sonnet-5-5";

const OPTIONS = 5;
const text = { type: "string" };
const schema = {
  type: "object",
  additionalProperties: false,
  required: ["options", "themes"],
  properties: {
    themes: { type: "array", items: { type: "string", enum: THEME_KEYS } },
    options: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: Object.keys(LIMITS),
        properties: Object.fromEntries(Object.keys(LIMITS).map((k) => [k, text])),
      },
    },
  },
};

// A different mix each time, so asking again gives new ideas instead of the same three
const ANGLES = [
  "very short and punchy, 2 to 4 words", "a question to the driver", "a light car or driving pun", "looking after your vehicle this season",
  "written like a friendly mechanic", "a treat for your car", "a thank-you to customers", "do-it-yourself pride",
  "ready for the road ahead", "last chance, act now", "plain and direct, offer first", "fix it now, that job you kept putting off",
];

const SYSTEM = `You write short sale banners for Canuck Motors, a Canadian online auto parts store (brake pads, water pumps, timing kits).
Write 7 clearly different banner options for the offer the admin describes.
Fields and maximum characters (stay well under): ${Object.entries(LIMITS).map(([k, n]) => `${k} ${n}`).join(", ")}.
- badge: the event name, never a date. headline: the offer, punchy. subline: one helpful sentence. cta: button text.
- sign_top is always the event name. sign_top and sign_big go on a small hanging shop sign, e.g. "Black Friday" and "20% off". sign_big must be very short.
- themes (for the whole set): the 6 colour themes that suit this event best. ${THEME_KEYS.map((k) => `${k} = ${THEMES[k].label}`).join(", ")}.
Rules: use ONLY facts the admin gave. Never invent a discount, price, date, promo code, product, free shipping, stock level or warranty, and copy numbers exactly as written. If no discount is given, don't mention one. Never name other parts brands. Normal sentence case, no emojis, no ALL CAPS.`;

export type Shown = { headlines: string[]; themes: ThemeKey[] };

export async function generatePromos(prompt: string, shown: Shown): Promise<PromoContent[]> {
  const angles = shuffle(ANGLES).slice(0, 7).map((a, i) => `Option ${i + 1}: ${a}.`).join("\n");
  const avoid = shown.headlines.length ? `\n\nAlready shown, so write something clearly different:\n${shown.headlines.map((h) => `- ${h}`).join("\n")}` : "";
  const ask = `The offer:\n${prompt}\n\nStyle for each option (style only, never a reason to add facts):\n${angles}${avoid}`;
  let suited: ThemeKey[] = [];
  let options: PromoContent[] = [];
  let problems: string[] = [];
  // A second try, told exactly what was wrong, when too few banners were usable
  for (let attempt = 0; attempt < 2 && options.length < 3; attempt++) {
    const fix = problems.length ? `\n\nYour last banners were refused. Fix this:\n${problems.slice(0, 7).map((p) => `- ${p}`).join("\n")}` : "";
    const res = await client.messages.create({
      model: MODEL,
      max_tokens: 8000,
      system: SYSTEM,
      messages: [{ role: "user", content: ask + fix }],
      output_config: { format: { type: "json_schema", schema } },
    });
    const json = res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    const reply = JSON.parse(json) as { options?: unknown[]; themes?: string[] };
    if (!suited.length) suited = THEME_KEYS.filter((k) => reply.themes?.includes(k));
    const checked = (reply.options ?? []).map((o) => tidyBanner(prompt, o));
    options = [...options, ...checked.flatMap((c) => ("content" in c ? [c.content] : []))].slice(0, OPTIONS);
    problems = checked.flatMap((c) => ("problem" in c ? [c.problem] : []));
    if (problems.length) console.warn("Offer banners refused:", problems);
  }
  // Still fewer than five? Show the good texts again in another style.
  for (let i = 0; options.length && options.length < OPTIONS; i++) options.push(options[i]);
  return dressOptions(options, suited, shown.themes);
}
