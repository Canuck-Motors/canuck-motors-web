"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { deleteOffer, generateOffers, saveOffer, stopOffer } from "@/app/admin/offers/actions";
import PromoMotif from "@/components/promo/PromoMotif";
import PromoBanner from "@/components/promo/PromoBanner";
import { eventLook, offerName, bannerPercents, FALL_KEYS, FALLS, LAYOUT_KEYS, LAYOUTS, LIMITS, parseContent, PATTERN_KEYS, PATTERNS, THEME_KEYS, THEMES, type AdminPromo, type FallKey, type LayoutKey, type PatternKey, type PromoContent, type ThemeKey } from "@/lib/promo";

const input = "w-full rounded-xl border border-black/10 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20";
const label = "mb-1 block text-xs font-bold uppercase tracking-wide text-ink/60";
const card = "rounded-[26px] border border-black/5 bg-white p-6 shadow-[0_16px_46px_rgba(0,0,0,0.06)]";

const FIELDS: [keyof typeof LIMITS, string][] = [
  ["badge", "Event name"],
  ["headline", "Headline"],
  ["subline", "Text under the headline"],
  ["cta", "Button"],
  ["sign_top", "Short name (bar and picture)"],
  ["sign_big", "Big text (picture)"],
];

type Form = { id: number | null; content: PromoContent; link: string; show_sign: boolean; show_home: boolean; discount: string; starts: string; ends: string };

// <input type="datetime-local"> uses the admin's own clock
const toLocal = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const toIso = (v: string) => {
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString();
};

export default function OffersManager({ offers }: { offers: AdminPromo[] }) {
  const [prompt, setPrompt] = useState("");
  const shown = useRef<PromoContent[]>([]); // so the AI does not repeat itself
  const [options, setOptions] = useState<PromoContent[]>([]);
  const [form, setForm] = useState<Form | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [now, setNow] = useState<number | null>(null);
  const [generating, startGenerate] = useTransition();
  const [saving, startSave] = useTransition();
  const editor = useRef<HTMLDivElement>(null);
  const status = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const openEditor = (next: Form) => {
    setForm(next);
    setMsg(null);
    requestAnimationFrame(() => editor.current?.scrollIntoView({ block: "start" }));
  };

  const generate = () =>
    startGenerate(async () => {
      setMsg(null);
      try {
        const res = await generateOffers(prompt, shown.current.map(({ headline, theme }) => ({ headline, theme })));
        if (res.ok) {
          setOptions(res.data);
          shown.current = [...shown.current, ...res.data].slice(-20);
          setForm(null);
        } else setMsg({ ok: false, text: res.error });
      } catch {
        setMsg({ ok: false, text: "Something went wrong. Please try again." });
      }
    });

  const run = <T,>(work: () => Promise<{ ok: true; data: T } | { ok: false; error: string }>, done: string | ((data: T) => string), after?: () => void) =>
    startSave(async () => {
      try {
        const res = await work();
        setMsg(res.ok ? { ok: true, text: typeof done === "string" ? done : done(res.data) } : { ok: false, text: res.error });
        if (res.ok) after?.();
      } catch {
        setMsg({ ok: false, text: "Something went wrong. Please try again." });
      }
      requestAnimationFrame(() => status.current?.scrollIntoView({ block: "center" }));
    });

  const putLive = (f: Form) => {
    const { starts, ends, discount, ...rest } = f;
    const later = new Date(starts).getTime() > Date.now();
    run(
      () => saveOffer({ ...rest, discount_percent: discount.trim() ? Number(discount) : null, starts_at: toIso(starts), ends_at: toIso(ends) }),
      (stopped) => `${later ? "Scheduled. It goes live by itself at the start time." : "It is live now."}${stopped.length ? ` ${stopped.join(" and ")} was stopped, because only one offer can be live at a time.` : ""}`,
      () => {
        setForm(null);
        setOptions([]);
        setPrompt("");
      },
    );
  };

  // Fill in the checkout discount when the banner clearly names one
  const suggested = (content: PromoContent) => {
    const found = bannerPercents(content);
    return found.length === 1 && Number.isInteger(found[0]) ? String(found[0]) : "";
  };

  const setText = (patch: Partial<PromoContent>) => setForm((f) => f && { ...f, content: { ...f.content, ...patch } });

  const toForm = (o: AdminPromo): Form => ({ id: o.id, content: parseContent(o.content) ?? o.content, link: o.link, show_sign: o.show_sign, show_home: o.show_home, discount: o.discount_percent ? String(o.discount_percent) : suggested(o.content), starts: toLocal(new Date(o.starts_at)), ends: toLocal(new Date(o.ends_at)) });

  // A stopped offer whose end date has passed needs new dates first
  const bringBack = (o: AdminPromo) => {
    if (new Date(o.ends_at).getTime() > Date.now()) return putLive(toForm(o));
    openEditor({ ...toForm(o), starts: toLocal(new Date()), ends: toLocal(new Date(Date.now() + 3 * 86400000)) });
    setMsg({ ok: false, text: "This offer has ended. Check the new dates below, then press Put live." });
  };

  const state = (o: AdminPromo) => {
    if (o.status === "draft") return "Stopped";
    if (now === null) return "Live";
    if (new Date(o.ends_at).getTime() <= now) return "Ended";
    return new Date(o.starts_at).getTime() > now ? "Scheduled" : "Live";
  };

  return (
    <div className="mt-8 space-y-8">
      <section className={card}>
        <label className={label} htmlFor="offer-prompt">Describe the offer</label>
        <textarea
          id="offer-prompt"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          maxLength={600}
          rows={3}
          placeholder="Boxing Day sale: 20% off all brake pads until January 2"
          className={input}
        />
        <div className="mt-4 flex flex-wrap items-center gap-4">
          <button type="button" onClick={generate} disabled={generating || prompt.trim().length < 5} className="cm-button-primary gap-2 disabled:opacity-60">
            {generating ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Sparkles className="h-4 w-4" aria-hidden="true" />}
            {generating ? "Making banners..." : options.length ? "Make 5 new banners" : "Make banners with AI"}
          </button>
          <p className="text-xs text-muted-foreground">Include the exact discount and what it applies to.</p>
        </div>
      </section>

      {msg && (
        <p ref={status} role="status" className={`rounded-2xl px-4 py-3 text-sm font-semibold ${msg.ok ? "bg-green-50 text-green-800" : "bg-red-50 text-red-700"}`}>{msg.text}</p>
      )}

      {!form && options.length > 0 && (
        <section className="space-y-6">
          <h2 className="text-xl font-black text-ink">Pick one</h2>
          {options.map((content, i) => (
            <div key={i}>
              <PromoBanner content={content} link="/products" endsAt={new Date((now ?? 0) + 3 * 86400000).toISOString().slice(0, 16) + ":00Z"} preview />
              <button
                type="button"
                className="cm-button-dark mt-3"
                onClick={() =>
                  openEditor({ id: null, content, link: "/products", show_sign: true, show_home: true, discount: suggested(content), starts: toLocal(new Date()), ends: toLocal(new Date(Date.now() + 3 * 86400000)) })
                }
              >
                Use this banner
              </button>
            </div>
          ))}
        </section>
      )}

      {form && (
        <div ref={editor} className={`${card} scroll-mt-24 space-y-6`}>
          <PromoBanner content={form.content} link={form.link} endsAt={toIso(form.ends) || new Date(0).toISOString()} preview />
          <div className="grid gap-4 sm:grid-cols-2">
            {FIELDS.map(([key, title]) => (
              <div key={key}>
                <label className={label} htmlFor={`offer-${key}`}>{title}</label>
                <input id={`offer-${key}`} value={form.content[key]} maxLength={LIMITS[key]} onChange={(e) => setText({ [key]: e.target.value })} className={input} />
              </div>
            ))}
            <div>
              <label className={label} htmlFor="offer-theme">Colours</label>
              <select id="offer-theme" value={form.content.theme} onChange={(e) => setText({ theme: e.target.value as ThemeKey })} className={input}>
                {THEME_KEYS.map((k) => <option key={k} value={k}>{THEMES[k].label}</option>)}
              </select>
            </div>
            <div>
              <label className={label} htmlFor="offer-layout">Style</label>
              <select id="offer-layout" value={form.content.layout} onChange={(e) => setText({ layout: e.target.value as LayoutKey })} className={input}>
                {LAYOUT_KEYS.map((k) => <option key={k} value={k}>{LAYOUTS[k]}</option>)}
              </select>
            </div>
            <div>
              <label className={label} htmlFor="offer-pattern">Background</label>
              <select id="offer-pattern" value={form.content.pattern} onChange={(e) => setText({ pattern: e.target.value as PatternKey })} className={input}>
                {PATTERN_KEYS.map((k) => <option key={k} value={k}>{PATTERNS[k]}</option>)}
              </select>
            </div>
            <div>
              <label className={label} htmlFor="offer-fall">Falling over the home page</label>
              <select id="offer-fall" value={form.content.fall} onChange={(e) => setText({ fall: e.target.value as FallKey })} className={input}>
                {FALL_KEYS.map((k) => <option key={k} value={k}>{FALLS[k]}</option>)}
              </select>
            </div>
            <div>
              <label className={label} htmlFor="offer-link">Page it opens</label>
              <input id="offer-link" value={form.link} onChange={(e) => setForm({ ...form, link: e.target.value })} placeholder="/products" className={input} />
            </div>
            <div className="sm:col-span-2">
              <label className={label} htmlFor="offer-discount">Discount taken off at checkout (%)</label>
              <input id="offer-discount" type="number" min={1} max={90} step={1} value={form.discount} onChange={(e) => setForm({ ...form, discount: e.target.value })} placeholder="Empty = no discount" className={input} />
              <p className="mt-1.5 text-xs text-muted-foreground">Applies to every part in the cart. It must match the percentage on the banner.</p>
            </div>
            <div>
              <label className={label} htmlFor="offer-starts">Starts</label>
              <input id="offer-starts" type="datetime-local" value={form.starts} onChange={(e) => setForm({ ...form, starts: e.target.value })} className={input} />
            </div>
            <div>
              <label className={label} htmlFor="offer-ends">Ends</label>
              <input id="offer-ends" type="datetime-local" value={form.ends} onChange={(e) => setForm({ ...form, ends: e.target.value })} className={input} />
            </div>
          </div>
          <div className="flex flex-wrap gap-6 text-sm font-semibold text-ink">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={form.show_sign} onChange={(e) => setForm({ ...form, show_sign: e.target.checked })} /> Bar at the top of every page
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={form.show_home} onChange={(e) => setForm({ ...form, show_home: e.target.checked })} /> Home page banner
            </label>
          </div>
          <div className="flex flex-wrap gap-3">
            <button type="button" disabled={saving} onClick={() => putLive(form)} className="cm-button-primary disabled:opacity-60">{saving ? "Saving..." : "Put live"}</button>
            <button type="button" disabled={saving} onClick={() => setForm(null)} className="px-3 text-sm font-semibold text-muted-foreground hover:text-ink">Cancel</button>
          </div>
        </div>
      )}

      {offers.length > 0 && (
        <section>
          <h2 className="text-xl font-black text-ink">Your offers</h2>
          <ul className="mt-4 divide-y divide-black/5 rounded-[26px] border border-black/5 bg-white shadow-[0_16px_46px_rgba(0,0,0,0.06)]">
            {offers.map((o) => {
              const s = state(o);
              return (
                <li key={o.id} className="flex flex-wrap items-center gap-4 px-6 py-4">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl" style={{ background: THEMES[o.content.theme]?.board ?? "#eee" }}>
                    <PromoMotif motif={eventLook(o.content).motif} a={THEMES[o.content.theme]?.ink ?? "#111"} b={THEMES[o.content.theme]?.board ?? "#eee"} className="h-7 w-7" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-bold text-ink">
                      {offerName(o.content)}
                      <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-bold text-ink/70">
                        {o.discount_percent ? `${o.discount_percent}% off at checkout` : "No checkout discount"}
                      </span>
                    </p>
                    <p className="mt-0.5 text-sm text-ink/70">{o.content.headline}</p>
                    <p className="text-xs text-muted-foreground" suppressHydrationWarning>
                      {now === null ? "" : `${new Date(o.starts_at).toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" })} to ${new Date(o.ends_at).toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" })}`}
                    </p>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-xs font-bold ${s === "Live" ? "bg-green-50 text-green-800" : s === "Scheduled" ? "bg-amber-50 text-amber-800" : "bg-secondary text-ink/60"}`}>{s}</span>
                  <button type="button" disabled={saving} className="text-sm font-bold text-brand hover:underline" onClick={() => openEditor(toForm(o))}>
                    Edit
                  </button>
                  {o.status === "live" ? (
                    <button type="button" disabled={saving} className="text-sm font-bold hover:text-brand" onClick={() => run(() => stopOffer(o.id), "Stopped. Press Put live to bring it back.")}>Stop</button>
                  ) : (
                    <>
                    <button type="button" disabled={saving} className="text-sm font-bold text-green-700 hover:underline" onClick={() => bringBack(o)}>Put live</button>
                    <button type="button" disabled={saving} className="text-sm font-bold hover:text-brand" onClick={() => run(() => deleteOffer(o.id), "Deleted.", () => setForm((f) => (f?.id === o.id ? null : f)))}>Delete</button>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
