"use client";

import PromoMotif from "@/components/promo/PromoMotif";
import PromoSign from "@/components/promo/PromoSign";
import { Holly, XmasRound } from "@/components/promo/XmasArt";
import { eventLook, THEMES, type PromoContent } from "@/lib/promo";

const fit = (text: string, max: number, room: number) => `${Math.min(max, room / Math.max(text.length, 1))}cqw`;

// 24-point star for the "burst" layout
const STAR = Array.from({ length: 48 }, (_, i) => {
  const r = i % 2 ? 84 : 99;
  const a = (Math.PI * i) / 24;
  return `${(100 + r * Math.cos(a)).toFixed(1)},${(100 + r * Math.sin(a)).toFixed(1)}`;
}).join(" ");

// The eye-catcher beside the text: event drawing, hanging sign, spinning star, sale ticket or neon light
export default function PromoVisual({ content, className = "" }: { content: PromoContent; className?: string }) {
  const t = THEMES[content.theme];
  const { layout, sign_top: top, sign_big: big } = content;

  const xmas = eventLook(content).motif === "ornament";

  if (xmas && (layout === "burst" || layout === "neon")) return <XmasRound content={content} wreath={layout === "burst"} className={className} />;

  if (layout === "burst") {
    return (
      <div className={`relative aspect-square ${className}`} style={{ containerType: "inline-size" }}>
        <svg viewBox="0 0 200 200" className="cm-promo-spin absolute inset-0 h-full w-full drop-shadow-2xl" aria-hidden="true">
          <polygon points={STAR} fill={t.board} stroke={t.big} strokeWidth="2.5" strokeLinejoin="round" />
          <circle cx="100" cy="100" r="74" fill="none" stroke={t.big} strokeWidth="1.5" strokeDasharray="4 5" />
        </svg>
        <div className="cm-promo-pop absolute inset-0 flex -rotate-6 flex-col items-center justify-center text-center font-black uppercase leading-none" style={{ color: t.ink }}>
          {top && <span className="whitespace-nowrap" style={{ fontSize: fit(top, 8, 84) }}>{top}</span>}
          <span className="mt-[2cqw] whitespace-nowrap tracking-[-0.04em]" style={{ fontSize: fit(big, 19, 108), color: t.big }}>{big}</span>
        </div>
      </div>
    );
  }

  if (layout === "ticket") {
    const notch = "radial-gradient(circle at 0 50%, transparent 6cqw, #000 6.2cqw) left / 51% 100% no-repeat, radial-gradient(circle at 100% 50%, transparent 6cqw, #000 6.2cqw) right / 51% 100% no-repeat";
    return (
      <div className={`cm-float relative ${className}`} style={{ containerType: "inline-size", filter: "drop-shadow(0 18px 24px rgba(0,0,0,.4))" }}>
        <div className="aspect-[16/9] -rotate-6" style={{ background: t.board, color: t.ink, WebkitMask: notch, mask: notch }}>
          <div className="flex h-full flex-col items-center justify-center px-[11cqw] text-center font-black uppercase leading-none">
            {top && <span className="whitespace-nowrap" style={{ fontSize: fit(top, 7.5, 105) }}>{top}</span>}
            <span className="my-[2.5cqw] w-full border-t-2 border-dashed border-current opacity-40" aria-hidden="true" />
            <span className="whitespace-nowrap tracking-[-0.04em]" style={{ fontSize: fit(big, 21, 122), color: t.big }}>{big}</span>
          </div>
        </div>
        {xmas && <Holly className="absolute -top-[9cqw] left-[1cqw] w-[30cqw] -rotate-12" />}
      </div>
    );
  }

  if (layout === "event") {
    return (
      <div className={`relative aspect-square ${className}`} style={{ containerType: "inline-size" }}>
        <PromoMotif motif={eventLook(content).motif} a={t.board} b={t.ink} className="cm-motif absolute inset-x-[11%] top-0 h-[78%] w-[78%] drop-shadow-2xl" />
        <div className="absolute inset-x-0 bottom-0 flex -rotate-3 flex-col items-center">
          <div className="rounded-[4cqw] px-[6cqw] py-[3.5cqw] text-center font-black uppercase leading-none shadow-xl" style={{ background: t.ink, color: t.board }}>
            {top && <span className="block whitespace-nowrap" style={{ fontSize: fit(top, 6.5, 100) }}>{top}</span>}
            <span className="mt-[1.5cqw] block whitespace-nowrap tracking-[-0.04em]" style={{ fontSize: fit(big, 16, 100) }}>{big}</span>
          </div>
        </div>
      </div>
    );
  }

  if (layout === "neon") {
    const glow = `0 0 1cqw #fff, 0 0 4cqw ${t.neon}, 0 0 9cqw ${t.neon}`;
    return (
      <div className={`cm-promo-neon ${className}`} style={{ containerType: "inline-size" }}>
        <div className="flex aspect-[4/3] flex-col items-center justify-center rounded-[9cqw] bg-[#0d0b0f] text-center font-black uppercase leading-none text-white" style={{ border: "1.2cqw solid #fff", boxShadow: `0 0 5cqw ${t.neon}, 0 0 14cqw ${t.neon}, inset 0 0 6cqw ${t.neon}` }}>
          {top && <span className="whitespace-nowrap" style={{ fontSize: fit(top, 8.5, 115), textShadow: glow }}>{top}</span>}
          <span className="mt-[4cqw] whitespace-nowrap tracking-[-0.03em]" style={{ fontSize: fit(big, 22, 125), textShadow: glow }}>{big}</span>
        </div>
      </div>
    );
  }

  return <PromoSign content={content} className={className} />;
}
