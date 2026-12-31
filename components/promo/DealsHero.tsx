"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import PageLine from "@/components/PageLine";
import FallingScene from "@/components/promo/FallingScene";
import PromoMotif from "@/components/promo/PromoMotif";
import { useTimeLeft } from "@/components/promo/Countdown";
import { bannerPercents, eventLook, offerName, shortTime, THEMES, type Promo } from "@/lib/promo";

// Top of the Deals page: the running offer, or the normal header (children) when there is none
export default function DealsHero({ promo, children }: { promo: Promo | null; children: ReactNode }) {
  const left = useTimeLeft(promo?.ends_at ?? "9999-12-31T00:00:00Z");
  const offer = left === 0 ? null : promo;
  const content = offer?.content;
  const t = content ? THEMES[content.theme] : null;
  const percent = content ? bannerPercents(content)[0] : undefined;

  return (
    <section className="relative isolate overflow-hidden bg-ink text-white">
      {offer && content && t ? (
        <>
          <div className="absolute -right-20 top-1/2 -z-10 h-96 w-96 -translate-y-1/2 rounded-full opacity-25 blur-[90px]" style={{ background: t.neon }} aria-hidden="true" />
          <div className="cm-container flex items-center justify-between gap-10 py-14 md:py-20">
            <div className="cm-hero-in">
              <p className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-black" style={{ background: t.board, color: t.ink }}>
                <PromoMotif motif={eventLook(content).motif} a={t.ink} b={t.board} className="h-5 w-5" />
                <span>{offerName(content)}</span>
              </p>
              <h1 className="mt-5 max-w-3xl text-4xl font-black tracking-[-0.045em] md:text-6xl">{percent ? `${percent}% off every part` : content.headline}</h1>
              {(percent ? content.headline : content.subline) && <p className="mt-4 max-w-2xl text-lg text-white/70">{percent ? content.headline : content.subline}</p>}
              <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-4">
                <Link href={offer.link === "/deals" ? "/products" : offer.link} className="group inline-flex items-center gap-2 rounded-full px-7 py-3.5 text-sm font-black transition hover:-translate-y-0.5" style={{ background: t.board, color: t.ink }}>
                  <span>{content.cta}</span>
                  <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" aria-hidden="true" />
                </Link>
                <p className="text-sm tabular-nums text-white/75">
                  <span>Ends in</span> <span className="font-bold text-white" data-no-translate>{left === null ? "…" : shortTime(left)}</span>
                </p>
              </div>
            </div>
            <div className="hidden shrink-0 rotate-6 rounded-[36px] p-9 shadow-2xl md:block" style={{ background: t.board }} aria-hidden="true">
              <PromoMotif motif={eventLook(content).motif} a={t.ink} b={t.board} className="cm-motif h-36 w-36 lg:h-44 lg:w-44" />
            </div>
          </div>
        </>
      ) : (
        children
      )}
      <PageLine />
      {offer && content && content.fall !== "none" && <FallingScene kind={content.fall} endsAt={offer.ends_at} fromMenu={false} />}
    </section>
  );
}
