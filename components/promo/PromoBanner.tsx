"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import Countdown, { useTimeLeft } from "@/components/promo/Countdown";
import PromoMotif from "@/components/promo/PromoMotif";
import PromoVisual from "@/components/promo/PromoVisual";
import { XmasScene } from "@/components/promo/XmasArt";
import { eventLook, THEMES, type PromoContent } from "@/lib/promo";

// Big banner for the home and Deals pages. `preview` turns the links off (admin page).
export default function PromoBanner({ content, link, endsAt, preview = false }: { content: PromoContent; link: string; endsAt: string; preview?: boolean }) {
  const left = useTimeLeft(endsAt);
  const t = THEMES[content.theme];
  const { motif } = eventLook(content);
  const xmas = motif === "ornament";
  if (left === 0 && !preview) return null;

  const button = (
    <>
      {content.cta} <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" aria-hidden="true" />
    </>
  );
  const buttonClass = "group mt-7 inline-flex items-center gap-2 rounded-full px-7 py-3.5 text-sm font-black transition hover:-translate-y-0.5";

  const buttonStyle = { background: t.btn, color: t.btnInk };

  return (
    <section aria-label={content.badge || "Current offer"} className="relative isolate overflow-clip rounded-[30px] shadow-[0_24px_70px_rgba(0,0,0,0.22)]" style={{ background: t.bg, color: t.text }}>
      <div className="absolute inset-0 -z-10" aria-hidden="true">
        {content.pattern === "rays" && (
          <span
            className={`cm-promo-spin absolute top-1/2 aspect-square w-[170%] opacity-15 ${content.flip ? "right-[20%]" : "left-[20%]"}`}
            style={{ marginTop: "-85%", background: `repeating-conic-gradient(${t.bits[0]} 0deg 7deg, transparent 7deg 15deg)`, WebkitMask: "radial-gradient(closest-side,#000,transparent)", mask: "radial-gradient(closest-side,#000,transparent)" }}
          />
        )}
        {content.pattern === "stripes" && (
          <span className={`cm-promo-stripes absolute -inset-x-24 inset-y-0 ${xmas ? "opacity-[0.09]" : "opacity-[0.04]"}`} style={{ background: `repeating-linear-gradient(115deg, ${t.bits[0]} 0 22px, transparent 22px 60px)` }} />
        )}
        {content.pattern === "orbs" && xmas &&
          [[1, 78, 40], [26, 74, 44], [38, 66, 30], [54, 62, 48], [60, 14, 40], [66, 74, 60], [90, 14, 46], [94, 60, 62]].map(([x, y, size], i) => (
            <span key={x} className="absolute rounded-full blur-[3px]" style={{ [content.flip ? "right" : "left"]: `${x}%`, top: `${y}%`, width: `${size / 16}rem`, height: `${size / 16}rem`, opacity: 0.28, background: ["#f3c14b", "#d3222b", "#2f9a5f"][i % 3] }} />
          ))}
        {content.pattern === "orbs" && !xmas &&
          [[8, 55, 260], [38, -20, 200], [62, 45, 320], [88, -10, 240]].map(([x, y, size], i) => (
            <span key={x} className="cm-smoke absolute rounded-full blur-3xl" style={{ left: `${x}%`, top: `${y}%`, width: `${size / 16}rem`, height: `${size / 16}rem`, opacity: 0.35, background: i % 2 ? t.neon : t.bits[0], animationDelay: `${-i * 1.7}s`, scale: "0.8" }} />
          ))}
        {content.pattern === "event" && xmas &&
          [[1.5, 76, 46, -14], [44, 14, 44, 12], [54, 70, 50, -10], [60, 16, 38, 14], [94, 14, 46, 10], [93, 72, 54, -8]].map(([x, y, size, tilt], i) => (
            <span key={x} className={`cm-motif absolute ${i ? "hidden md:block" : "md:hidden"}`} style={{ [content.flip ? "right" : "left"]: `${x}%`, top: `${y}%`, width: `${size / 16}rem`, rotate: `${tilt}deg`, animationDelay: `${-i * 0.6}s` }}>
              <PromoMotif motif={motif} variant={i + 1} a={t.accent} b={t.bg} />
            </span>
          ))}
        {content.pattern === "event" && !xmas &&
          [[3, 62, 74, -14], [17, 6, 46, 12], [33, 74, 54, 8], [47, 10, 40, -10], [58, 66, 66, 14], [71, 4, 58, -8], [84, 60, 80, 10], [93, 12, 50, -12]].map(([x, y, size, tilt], i) => (
            <span key={x} className="cm-motif absolute opacity-[0.16]" style={{ left: `${x}%`, top: `${y}%`, width: `${size / 16}rem`, rotate: `${tilt}deg`, animationDelay: `${-i * 0.6}s` }}>
              <PromoMotif motif={motif} a={t.accent} b={t.bg} />
            </span>
          ))}
        {content.pattern === "confetti" && Array.from({ length: 18 }, (_, i) => (
          <span
            key={i}
            className="cm-promo-bit absolute -top-4"
            style={{
              left: `${(i * 37 + 5) % 100}%`,
              width: 5 + (i % 3) * 2,
              height: t.round ? 5 + (i % 3) * 2 : 10 + (i % 3) * 3,
              borderRadius: t.round ? 99 : 2,
              background: xmas && t.text === "#ffffff" ? "#fff" : t.bits[i % t.bits.length],
              animationDelay: `${(i * 0.7) % 6}s`,
              animationDuration: `${6 + (i % 4)}s`,
            }}
          />
        ))}
        {xmas && <XmasScene />}
        <span className="cm-promo-sheen absolute inset-y-0 left-0 w-1/4 bg-white/15 blur-xl" />
      </div>
      <div className={`grid items-center gap-6 p-7 sm:p-10 md:p-12 ${content.flip ? "md:grid-cols-[1fr_1.5fr]" : "md:grid-cols-[1.5fr_1fr]"}`}>
        <div className="cm-hero-in">
          {content.badge && (
            <p className="text-xs font-black uppercase tracking-[0.22em]" style={{ color: t.accent }}>{content.badge}</p>
          )}
          <h2 className="mt-3 text-3xl font-black leading-[1.02] tracking-[-0.04em] sm:text-5xl">{content.headline}</h2>
          {content.subline && <p className="mt-4 max-w-xl text-base leading-7 opacity-85">{content.subline}</p>}
          <div className="mt-6">
            <Countdown left={left} accent={t.accent} />
          </div>
          {preview ? <span className={buttonClass} style={buttonStyle}>{button}</span> : <Link href={link} className={buttonClass} style={buttonStyle}>{button}</Link>}
        </div>
        <PromoVisual content={content} className={`mx-auto w-56 sm:w-64 md:w-full ${content.flip ? "md:order-first" : ""} ${
            // The board hangs from the banner's own top edge
            content.layout === "sign" ? "md:-mt-14 md:max-w-sm md:self-start" : "md:max-w-xs"
          }`} />
      </div>
    </section>
  );
}
