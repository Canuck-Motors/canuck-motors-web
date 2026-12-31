"use client";

import { useId } from "react";
import { Holly } from "@/components/promo/XmasArt";
import { eventLook, THEMES, type PromoContent } from "@/lib/promo";

// Letters shrink so the text always fits the board (cqw = % of the sign's own width)
const fit = (text: string, max: number) => `${Math.min(max, 92 / Math.max(text.length, 1))}cqw`;

// Marquee bulbs around the edge of the board; every second one belongs to the other blinking group
const BULBS = (() => {
  const [left, right, top, bottom, across, down] = [-84, 1067, 48, 688, 13, 7];
  const points: [number, number][] = [];
  for (let i = 0; i < across; i++) points.push([left + ((right - left) * i) / across, top]);
  for (let i = 0; i < down; i++) points.push([right, top + ((bottom - top) * i) / down]);
  for (let i = 0; i < across; i++) points.push([right - ((right - left) * i) / across, bottom]);
  for (let i = 0; i < down; i++) points.push([left, bottom - ((bottom - top) * i) / down]);
  return points.map(([x, y]) => [Math.round(x), Math.round(y)]);
})();

// Hanging shop sign with running lights (shape: Openclipart). The colours come from the offer's theme.
export default function PromoSign({ content, className = "" }: { content: PromoContent; className?: string }) {
  const id = useId();
  const t = THEMES[content.theme];
  const xmas = eventLook(content).motif === "ornament";
  const lights = (odd: number) =>
    BULBS.filter((_, i) => i % 2 === odd).map(([x, y]) => (
      <g key={`${x},${y}`}>
        <circle cx={x} cy={y} r="34" fill="#ffd94a" opacity=".35" />
        <circle cx={x} cy={y} r="17" fill="#fff7d1" />
      </g>
    ));
  return (
    <div className={`cm-sign relative aspect-[704/618] ${className}`} style={{ containerType: "inline-size" }}>
      <svg viewBox="0 0 704.08 618.54" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
        <defs>
          <filter id={`${id}s`} x="-20%" y="-20%" width="140%" height="150%">
            <feDropShadow dx="0" dy="14" stdDeviation="12" floodOpacity="0.5" />
          </filter>
          <radialGradient id={`${id}b`} cx="50%" cy="35%" r="75%">
            <stop offset="0" stopColor="#fff" stopOpacity=".28" />
            <stop offset=".6" stopColor="#fff" stopOpacity="0" />
            <stop offset="1" stopColor="#000" stopOpacity=".28" />
          </radialGradient>
        </defs>
        <g stroke="#b98a3a" strokeWidth="6" strokeLinecap="round">
          <path d="M345 40 98 262" />
          <path d="M345 40 560 186" />
        </g>
        <g transform="translate(143.95 216.02) scale(.43612) matrix(.986 -.16674 .16674 .986 -68.542 89.932)">
          <rect x="-125.7" y="3.8" width="1234.3" height="725.7" rx="52" fill="#b98a3a" filter={`url(#${id}s)`} />
          <rect x="-113" y="17" width="1209" height="700" rx="46" fill={xmas ? "#0f4a32" : t.edge} />
          <rect x="-52" y="80" width="1087" height="574" rx="26" fill={t.board} />
          <rect x="-52" y="80" width="1087" height="574" rx="26" fill={`url(#${id}b)`} />
          <g className="cm-lights-a">{lights(0)}</g>
          <g className="cm-lights-b">{lights(1)}</g>
        </g>
        <circle cx="344" cy="41" r="17" fill="#666" />
        <circle cx="348" cy="34" r="12" fill="#4d4d4d" />
        <circle cx="354" cy="28" r="12" fill="#999" />
      </svg>
      {xmas && <Holly className="absolute left-[3%] top-[34%] w-[21%] -rotate-[24deg]" />}
      <div
        className="absolute left-1/2 top-[61%] flex w-[62%] -translate-x-1/2 -translate-y-1/2 -rotate-[9.6deg] flex-col items-center text-center font-black uppercase leading-none"
        style={{ color: t.ink }}
      >
        {content.sign_top && (
          <span className="whitespace-nowrap tracking-tight" style={{ fontSize: fit(content.sign_top, 7.4) }}>{content.sign_top}</span>
        )}
        <span
          className="mt-[1.6cqw] whitespace-nowrap tracking-[-0.03em]"
          style={{ fontSize: fit(content.sign_big, 15.5), color: t.big }}
        >
          {content.sign_big}
        </span>
        <span className="mt-[2cqw] rounded-full px-[3.4cqw] py-[1.2cqw] text-[4.6cqw] tracking-wide" style={{ background: t.ink, color: t.board }}>Shop now</span>
      </div>
    </div>
  );
}
