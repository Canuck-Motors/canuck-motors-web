"use client";

import Link from "next/link";
import { useTimeLeft } from "@/components/promo/Countdown";
import FallingScene from "@/components/promo/FallingScene";
import PromoMotif from "@/components/promo/PromoMotif";
import { XmasScene } from "@/components/promo/XmasArt";
import { bannerPercents, eventLook, offerName, shortTime, THEMES, type Promo } from "@/lib/promo";

// While an offer runs, the chat wears the event's colours. Null = the normal look.
export function useChatEvent(promo: Promo | null) {
  const left = useTimeLeft(promo?.ends_at ?? "9999-12-31T00:00:00Z");
  if (!promo || left === 0) return null;
  const { motif } = eventLook(promo.content);
  return { promo, left, t: THEMES[promo.content.theme], motif, xmas: motif === "ornament" };
}
export type ChatEvent = NonNullable<ReturnType<typeof useChatEvent>>;

// A Santa hat on Axel at Christmas, a small badge with the event's drawing otherwise
export function AxelHat({ event }: { event: ChatEvent | null }) {
  if (!event) return null;
  const { motif, t, xmas } = event;
  return xmas ? (
    <PromoMotif motif={motif} variant={3} a="" b="" className="pointer-events-none absolute -right-[20%] -top-[58%] w-[88%] rotate-[14deg]" style={{ filter: "drop-shadow(0 0 1px #fff) drop-shadow(0 0 1px #fff)" }} />
  ) : (
    <span className="pointer-events-none absolute -right-1.5 -top-1.5 grid h-[58%] w-[58%] place-items-center rounded-full shadow ring-2 ring-white" style={{ background: t.board }}>
      <PromoMotif motif={motif} a={t.ink} b={t.board} className="h-[72%] w-[72%]" />
    </span>
  );
}

// [left %, top %, size, tilt] of the drawings behind the conversation
const SPOTS = [[82, 10, 40, 12], [66, 33, 32, -12], [84, 46, 44, -10], [4, 76, 40, 10], [72, 74, 38, 14]] as const;

// Behind the messages: the event's background, its drawings, and whatever falls for it
export function ChatScene({ event }: { event: ChatEvent }) {
  const { promo, t, motif, xmas } = event;
  const dark = t.text === "#ffffff";
  const fall = promo.content.fall;
  const black = t.bg === "#0a0a0b"; // a strong glow would turn black into brown or grey
  return (
    <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" style={{ background: t.bg }} aria-hidden="true">
      <span className="absolute -right-24 -top-24 h-72 w-72 rounded-full blur-3xl" style={{ opacity: black ? 0.14 : 0.3, background: xmas && dark ? "#2f9a5f" : t.neon }} />
      <span className="absolute -bottom-24 -left-24 h-72 w-72 rounded-full blur-3xl" style={{ opacity: black ? 0.08 : 0.2, background: xmas && dark ? "#2f9a5f" : t.accent }} />
      {SPOTS.map(([x, y, size, tilt], i) => (
        <span key={x} className="cm-motif absolute" style={{ left: `${x}%`, top: `${y}%`, width: `${size / 16}rem`, rotate: `${tilt}deg`, opacity: xmas ? 0.75 : 0.22, animationDelay: `${-i * 0.7}s` }}>
          <PromoMotif motif={motif} variant={[0, 1, 5, 2, 4][i]} a={t.accent} b={t.bg} />
        </span>
      ))}
      {xmas && <XmasScene />}
      {/* White snow can't be seen on a light background */}
      {fall !== "none" && (dark || fall !== "snow") && <FallingScene kind={fall} endsAt={promo.ends_at} fromMenu={false} />}
    </div>
  );
}

// The offer in one line under Axel's name
export function ChatOffer({ event }: { event: ChatEvent }) {
  const { promo, left, t, motif } = event;
  const [percent] = bannerPercents(promo.content);
  return (
    <Link href={promo.link} className="relative z-10 flex min-h-9 items-center justify-center gap-2 px-3 py-1.5 text-center text-xs font-bold leading-tight" style={{ background: t.ink, color: t.board }}>
      <PromoMotif motif={motif} variant={5} a={t.board} b={t.ink} className="h-5 w-5 shrink-0" />
      <span>
        {percent ? <><span>{offerName(promo.content)}</span> · <span>{`${percent}% off`}</span></> : <span>{promo.content.headline}</span>}
        {left !== null && <span className="font-medium"> · <span>Ends in</span> <span className="tabular-nums" data-no-translate>{shortTime(left)}</span></span>}
      </span>
    </Link>
  );
}
