"use client";

import { useState } from "react";
import { eventLook, parseContent, THEMES, type Promo, type ThemeKey } from "@/lib/promo";

// Local site only (see ChatLauncher): tries each event's colours on the chat without publishing an offer.
const EVENTS = ["Canada Day", "New Year", "Thanksgiving", "Christmas", "Boxing Day", "Halloween", "Black Friday", "BC Day", "Easter", "Valentine's Day"];

const light = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);

function sample(name: string, theme: ThemeKey): Promo {
  const content = parseContent({ badge: name, headline: "20% off", subline: "", cta: "Shop", sign_top: name, sign_big: "20% off", theme, layout: "event", pattern: "event" })!;
  return { id: 0, content, link: "/products", show_sign: true, show_home: true, starts_at: new Date().toISOString(), ends_at: new Date(Date.now() + 3 * 86400000).toISOString() };
}

export default function EventPreview({ onPick }: { onPick: (promo: Promo | null) => void }) {
  const [now, setNow] = useState<{ name: string; theme: ThemeKey } | null>(null);
  const pick = (name: string, theme: ThemeKey) => {
    setNow({ name, theme });
    onPick(sample(name, theme));
  };
  const t = now && THEMES[now.theme];
  const themes = now ? eventLook({ sign_top: now.name }).themes : [];
  return (
    <aside aria-label="Event preview" data-no-translate className="fixed bottom-5 right-[430px] z-50 hidden w-56 rounded-3xl border border-black/10 bg-white p-4 text-ink shadow-2xl lg:block">
      <p className="text-sm font-black">Try an event</p>
      <p className="mt-0.5 text-xs text-ink/70">Only on your local site</p>
      <div className="mt-3 flex flex-col gap-1">
        {EVENTS.map((name) => (
          <button key={name} type="button" aria-pressed={now?.name === name} onClick={() => pick(name, eventLook({ sign_top: name }).themes[0])} className={`rounded-xl px-3 py-1.5 text-left text-sm font-semibold transition ${now?.name === name ? "bg-ink text-white" : "hover:bg-black/5"}`}>
            {name}
          </button>
        ))}
      </div>
      {now && t && (
        <div className="mt-3 border-t border-black/10 pt-3">
          <div className="flex gap-1.5">
            {themes.map((key) => (
              <button key={key} type="button" title={THEMES[key].label} aria-label={THEMES[key].label} aria-pressed={key === now.theme} onClick={() => pick(now.name, key)} className={`h-7 w-7 rounded-full border-2 ${key === now.theme ? "border-ink" : "border-black/15"}`} style={{ background: `linear-gradient(135deg, ${THEMES[key].board} 50%, ${THEMES[key].bg} 50%)` }} />
            ))}
          </div>
          <p className="mt-2 text-xs font-semibold">{t.label}</p>
          <p className="mt-1 text-xs text-ink/80">Your messages: {contrast(t.board, t.ink).toFixed(1)} to 1</p>
          <p className="text-xs text-ink/80">Background text: {contrast(t.bg, t.text).toFixed(1)} to 1</p>
          <p className="mt-1 text-xs text-ink/70">4.5 or more is easy to read</p>
        </div>
      )}
      <button type="button" onClick={() => { setNow(null); onPick(null); }} className="mt-3 text-xs font-bold text-brand hover:underline">Back to the live offer</button>
    </aside>
  );
}
