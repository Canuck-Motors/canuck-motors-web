"use client";

import { useEffect, useState } from "react";

// Milliseconds left until `endsAt`. null until the page has loaded (the server's clock is not used).
export function useTimeLeft(endsAt: string) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, new Date(endsAt).getTime() - Date.now()));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [endsAt]);
  return left;
}

export default function Countdown({ left, accent }: { left: number | null; accent: string }) {
  const s = Math.floor((left ?? 0) / 1000);
  const parts: [string, number][] = [
    ["Days", Math.floor(s / 86400)],
    ["Hours", Math.floor(s / 3600) % 24],
    ["Mins", Math.floor(s / 60) % 60],
    ["Secs", s % 60],
  ];
  return (
    <div className="flex gap-1.5 sm:gap-2" role="timer" aria-label="Time left in this offer" aria-live="off">
      {parts.map(([label, value]) => (
        <div key={label} className="min-w-[3.1rem] rounded-xl px-1.5 py-2 text-center sm:min-w-14 sm:px-2" style={{ background: "color-mix(in srgb, currentColor 12%, transparent)" }}>
          <span className="block text-xl font-black tabular-nums" style={{ color: accent }}>
            {left === null ? "--" : String(value).padStart(2, "0")}
          </span>
          <span className="block text-[10px] font-bold uppercase tracking-wider opacity-75">{label}</span>
        </div>
      ))}
    </div>
  );
}
