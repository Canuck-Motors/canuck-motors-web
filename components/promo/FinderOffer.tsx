"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useTimeLeft } from "@/components/promo/Countdown";
import PromoMotif from "@/components/promo/PromoMotif";
import { bannerPercents, eventLook, offerName, shortTime, THEMES, type Promo } from "@/lib/promo";

// The running offer inside the vehicle finder's title row
export default function FinderOffer({ promo }: { promo: Promo }) {
  const left = useTimeLeft(promo.ends_at);
  if (left === 0) return null;
  const { content } = promo;
  const t = THEMES[content.theme];
  const [percent] = bannerPercents(content);

  return (
    <Link
      href={promo.link}
      className="cm-finder-offer group relative flex w-full items-center gap-3 overflow-hidden rounded-2xl py-2 pl-3 pr-3.5 transition duration-300 hover:-translate-y-0.5 md:w-auto"
      style={{ background: t.board, color: t.ink }}
    >
      <span className="cm-promo-shine absolute inset-y-0 left-0 w-24" aria-hidden="true" />
      <PromoMotif motif={eventLook(content).motif} a={t.ink} b={t.board} className="cm-motif relative h-9 w-9 shrink-0" />
      <span className="relative leading-tight">
        <span className="block text-xs font-semibold">
          <span>{offerName(content)}</span>
          {left !== null && <> · <span>Ends in</span> <span className="tabular-nums" data-no-translate>{shortTime(left)}</span></>}
        </span>
        <span className="block text-lg font-black tracking-[-0.02em]">{percent ? `${percent}% off every part` : content.headline}</span>
      </span>
      <ArrowRight className="relative ml-auto h-4 w-4 shrink-0 transition-transform duration-300 group-hover:translate-x-1" aria-hidden="true" />
    </Link>
  );
}
