"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { useTimeLeft } from "@/components/promo/Countdown";
import PromoMotif from "@/components/promo/PromoMotif";
import { bannerPercents, eventLook, offerName, shortTime, THEMES, type Promo } from "@/lib/promo";

// Decorations on both sides of the text: [distance from the edge in %, top in px, size, tilt, wide screens only]
const DECOR = [[1, 8, 34, -14, 0], [6, 22, 22, 12, 0], [10.5, 4, 28, 8, 0], [16, 20, 30, -10, 1], [21.5, 6, 20, 16, 1], [26, 24, 18, -8, 1]] as const;

// The bar above the header: event, discount, time left, button
export default function PromoBar({ promo }: { promo: Promo }) {
  const pathname = usePathname();
  const left = useTimeLeft(promo.ends_at);
  if (left === 0 || pathname.startsWith("/admin") || pathname.startsWith("/checkout")) return null;

  const { content } = promo;
  const t = THEMES[content.theme];
  const { motif } = eventLook(content);
  const [percent] = bannerPercents(content);

  return (
    <Link href={promo.link} className="cm-promo-bar group relative block overflow-hidden print:hidden" style={{ background: t.board, color: t.ink }}>
      <span className="cm-promo-shine absolute inset-y-0 left-0 w-40" aria-hidden="true" />
      {(["left", "right"] as const).map((side) =>
        DECOR.map(([edge, top, size, tilt, wide], i) => (
          <span
            key={`${side}${i}`}
            className={`cm-motif absolute ${wide ? "hidden xl:block" : "hidden md:block"}`}
            style={{ [side]: `${edge}%`, top: `${top / 16}rem`, width: `${size / 16}rem`, height: `${size / 16}rem`, animationDelay: `${-i * 0.7}s`, rotate: `${side === "left" ? tilt : -tilt}deg`, opacity: i % 2 && motif !== "ornament" ? 0.45 : 0.9 }}
            aria-hidden="true"
          >
            <PromoMotif motif={i % 3 === 1 && motif !== "ornament" ? "star" : motif} variant={i} a={t.ink} b={t.board} />
          </span>
        ))
      )}
      {/* Phones: one small drawing in each corner, clear of the text */}
      {(["left-1 top-1", "right-1 bottom-1"] as const).map((corner) => (
        <span key={corner} className={`cm-motif absolute h-5 w-5 opacity-60 md:hidden ${corner}`} aria-hidden="true">
          <PromoMotif motif={motif} a={t.ink} b={t.board} />
        </span>
      ))}
      <span className="cm-container relative flex min-h-14 items-center justify-center gap-3 py-2 text-sm sm:gap-5">
        <span className="flex flex-wrap items-baseline justify-center gap-x-2 leading-tight">
          <span className="font-bold">{percent ? offerName(content) : content.headline}</span>
          {/* The checkout discount always covers every part, so this stays true */}
          {percent && <><span className="text-xl font-black tracking-[-0.03em] sm:text-2xl">{`${percent}% off`}</span> <span className="font-semibold">every part</span></>}
          <span className="w-full text-center text-xs tabular-nums sm:hidden">
            <span>Ends in</span> <span className="font-bold" data-no-translate>{left === null ? "…" : shortTime(left)}</span>
          </span>
        </span>
        <span className="hidden whitespace-nowrap tabular-nums sm:inline">
          <span>Ends in</span> <span className="font-bold" data-no-translate>{left === null ? "…" : shortTime(left)}</span>
        </span>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold" style={{ background: t.ink, color: t.board }}>
          <span>Shop now</span>
          <ArrowRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-1" aria-hidden="true" />
        </span>
      </span>
    </Link>
  );
}
