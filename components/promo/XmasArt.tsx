import type { ReactNode } from "react";
import { THEMES, type PromoContent } from "@/lib/promo";

// Christmas offers get full-colour artwork instead of the two-colour drawings other events use.
const [GREEN, PINE, RED, CREAM, GOLD] = ["#2f9a5f", "#14573a", "#d3222b", "#fff7ec", "#f3c14b"];

const holly = (
  <>
    <path d="M19 22C15 19 14 14 9 14 7 11 4 10 2 11c1 3 0 5 2 8-1 4 2 6 5 6 3 2 7 1 10-3Z" fill={GREEN} />
    <path d="M21 22c4-3 5-8 10-8 2-3 5-4 7-3-1 3 0 5-2 8 1 4-2 6-5 6-3 2-7 1-10-3Z" fill={PINE} />
    <path d="M4 13 18 22M36 13 22 22" stroke={CREAM} strokeWidth="1" opacity=".6" />
    <circle cx="16" cy="25" r="4.4" fill={RED} /><circle cx="24" cy="25" r="4.4" fill={RED} /><circle cx="20" cy="31" r="4.4" fill={RED} />
    <circle cx="14.7" cy="23.7" r="1.2" fill="#fff" /><circle cx="22.7" cy="23.7" r="1.2" fill="#fff" /><circle cx="18.7" cy="29.7" r="1.2" fill="#fff" />
  </>
);

// Tree, candy cane, holly, Santa hat, bell, gift. Each on a 40 x 40 grid.
const ART: ReactNode[] = [
  <g key="tree">
    <rect x="17.5" y="33" width="5" height="6" rx="1" fill="#7a4a26" />
    <path d="M20 17 34.5 34.5h-29Z" fill={PINE} /><path d="M20 10.5 31.5 25h-23Z" fill="#1f7a4a" /><path d="M20 5 28 16.5H12Z" fill={GREEN} />
    <path d="M13.5 14.8q6.5 4.5 12.5-1M10.5 23q9.5 5.5 18-1M7.8 32.200q12.5 5 23.5-1.5" stroke={GOLD} strokeWidth="1.3" fill="none" strokeLinecap="round" />
    {[[17, 13, RED], [23, 20, RED], [14.5, 21.5, CREAM], [12, 30, RED], [20.5, 29, GOLD], [28, 30, CREAM]].map(([x, y, c]) => <circle key={`${x}`} cx={x} cy={y} r="1.7" fill={String(c)} />)}
    <path d="M20 .5l1.7 3.4 3.8.6-2.7 2.7.6 3.800L20 9.2 16.6 11l.6-3.8-2.7-2.7 3.8-.6Z" fill={GOLD} />
  </g>,
  <g key="cane" fill="none" strokeWidth="7" transform="rotate(10 20 20)">
    <path d="M13 35V14a7.5 7.5 0 0 1 15 0v3" stroke={CREAM} strokeLinecap="round" />
    <path d="M13 35V14a7.5 7.5 0 0 1 15 0v3" stroke={RED} strokeDasharray="4 4.5" />
  </g>,
  <g key="holly">{holly}</g>,
  <g key="hat">
    <path d="M6 30C7 14 17 4 27 8c6 2.5 8 8 8 15l-5-6 1 13Z" fill={RED} />
    <circle cx="35" cy="25" r="4.5" fill={CREAM} /><rect x="3" y="27" width="30" height="8.5" rx="4.2" fill={CREAM} />
  </g>,
  <g key="bell">
    <circle cx="20" cy="33.5" r="3.5" fill="#c98a1c" />
    <path d="M20 9c8 0 10 6 10.5 13 .3 4 2 6 4 8.500h-29c2-2.5 3.7-4.5 4-8.500C10 15 12 9 20 9Z" fill={GOLD} stroke="#c98a1c" strokeWidth="1" />
    <path d="M20 9C15 3 9 3 9 7s6 5 11 2ZM20 9c5-6 11-6 11-2s-6 5-11 2Z" fill={RED} /><circle cx="20" cy="8.5" r="2.5" fill="#a5161d" />
  </g>,
  <g key="gift">
    <rect x="6" y="18" width="28" height="19" rx="2" fill="#1f7a4a" /><rect x="4" y="12" width="32" height="8" rx="2" fill={GREEN} />
    <path d="M17 12h6v25h-6z" fill={RED} /><path d="M20 12C14 12 8 9 10 5s9 0 10 7ZM20 12c6 0 12-3 10-7s-9 0-10 7Z" fill={RED} /><circle cx="20" cy="11.5" r="2.5" fill="#a5161d" />
  </g>,
];
export const xmasDrawing = (variant = 0) => ART[variant % ART.length];

// Holly for the corner of a sign or ticket
export const Holly = ({ className = "" }: { className?: string }) => <svg viewBox="0 0 40 40" className={className} aria-hidden="true">{holly}</svg>;

const fit = (text: string, max: number, room: number) => `${Math.min(max, room / Math.max(text.length, 1))}cqw`;

// Wreath ("burst" layout) or a big glass bauble ("neon" layout) with the offer written inside
export function XmasRound({ content, wreath, className = "" }: { content: PromoContent; wreath: boolean; className?: string }) {
  const t = THEMES[content.theme];
  const [face, ink] = wreath ? [CREAM, "#a5161d"] : [t.board, t.ink];
  return (
    <div className={`${wreath ? "cm-promo-pop" : "cm-float"} relative aspect-square ${className}`} style={{ containerType: "inline-size" }}>
      <svg viewBox="0 0 200 200" className="absolute inset-0 h-full w-full overflow-visible drop-shadow-2xl" aria-hidden="true">
        {wreath ? (
          <>
            <circle cx="100" cy="100" r="70" fill={face} />
            {Array.from({ length: 64 }, (_, i) => (
              <path key={i} d="M0-13Q10 0 0 15-10 0 0-13Z" fill={[GREEN, PINE, "#1f7a4a"][i % 3]} transform={`rotate(${(360 / 32) * i + (i > 31 ? 5 : 0)} 100 100) translate(100 ${i > 31 ? 28 : 15}) rotate(${i % 2 ? 48 : -48})`} />
            ))}
            {Array.from({ length: 12 }, (_, i) => <circle key={i} cx="100" cy={i % 2 ? 26 : 16} r="5" fill={i % 3 ? RED : GOLD} transform={`rotate(${30 * i + 14} 100 100)`} />)}
            <path d="M100 178C80 160 58 164 62 180s26 12 38-2ZM100 178c20-18 42-14 38 2s-26 12-38-2Z" fill={RED} stroke={CREAM} strokeWidth="2" />
            <path d="m97 180-16 24 10-1 5 8 7-29ZM103 180l16 24-10-1-5 8-7-29Z" fill={RED} stroke={CREAM} strokeWidth="2" strokeLinejoin="round" /><circle cx="100" cy="179" r="8" fill={RED} />
          </>
        ) : (
          <>
            <defs>
              <radialGradient id={`xb-${content.theme}`} cx="34%" cy="28%" r="80%"><stop offset="0" stopColor="#fff" stopOpacity=".55" /><stop offset=".35" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".3" /></radialGradient>
              <clipPath id={`xc-${content.theme}`}><circle cx="100" cy="112" r="84" /></clipPath>
            </defs>
            <path className="hidden md:block" d="M100 14V-60" stroke={GOLD} strokeWidth="2.5" /><circle cx="100" cy="15" r="8" fill="none" stroke={GOLD} strokeWidth="4" />
            <rect x="84" y="20" width="32" height="16" rx="4" fill={GOLD} />
            <circle cx="100" cy="112" r="84" fill={face} />
            <g clipPath={`url(#xc-${content.theme})`} fill="none" stroke={t.ink} strokeWidth="4" opacity=".45">
              <path d="M10 66h180M10 160h180" /><path d="M10 58 25 46l15 12 15-12 15 12 15-12 15 12 15-12 15 12 15-12 15 12 15-12 15 12M10 168l15 12 15-12 15 12 15-12 15 12 15-12 15 12 15-12 15 12 15-12 15 12 15-12" />
            </g>
            <circle cx="100" cy="112" r="84" fill={`url(#xb-${content.theme})`} />
          </>
        )}
      </svg>
      <div className={`absolute inset-0 flex flex-col items-center justify-center text-center font-black uppercase leading-none ${wreath ? "" : "pt-[12%]"}`} style={{ color: ink }}>
        {content.sign_top && <span className="whitespace-nowrap" style={{ fontSize: fit(content.sign_top, 7.5, 78) }}>{content.sign_top}</span>}
        <span className="mt-[2cqw] whitespace-nowrap tracking-[-0.04em]" style={{ fontSize: fit(content.sign_big, 17, wreath ? 94 : 112) }}>{content.sign_big}</span>
      </div>
    </div>
  );
}

const BULBS = [RED, GOLD, GREEN, "#4aa3df"];

// Coloured lights along the top of the banner and snow lying along the bottom
export function XmasScene() {
  return (
    <>
      <div className="absolute inset-x-0 -top-1 flex overflow-hidden">
        {Array.from({ length: 20 }, (_, s) => (
          <svg key={s} viewBox="0 0 84 36" className="w-[84px] shrink-0">
            <path d="M0 4Q42 24 84 4" fill="none" stroke="#0b2d1f" strokeWidth="2" />
            {[[14, 9.5], [42, 14], [70, 9.5]].map(([x, y], i) => {
              const color = BULBS[(s * 3 + i) % 4];
              return (
                <g key={x} className={(s + i) % 2 ? "cm-lights-a" : "cm-lights-b"}>
                  <ellipse cx={x} cy={y + 9} rx="10" ry="11" fill={color} opacity=".25" />
                  <rect x={x - 2.5} y={y - 1} width="5" height="5" rx="1" fill="#0b2d1f" />
                  <path d={`M${x} ${y + 17}q-6-5-4-11 1-3 4-3t4 3q2 6-4 11Z`} fill={color} />
                </g>
              );
            })}
          </svg>
        ))}
      </div>
      <svg viewBox="0 0 1200 60" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-6 w-full sm:h-9">
        <path d="M0 30C200 0 400 8 600 26S1000 40 1200 12V60H0Z" fill="#dcebf3" /><path d="M0 40C220 14 420 24 640 40S1040 48 1200 26V60H0Z" fill="#fff" />
      </svg>
    </>
  );
}
