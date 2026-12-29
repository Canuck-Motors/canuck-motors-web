"use client";
import { createPortal } from "react-dom";

// Full-screen "working on it" overlay shown while a warranty form is being processed.
export default function WarrantyProgress({
  steps,
  stage,
  message,
}: {
  steps: string[];
  stage: number;
  message: string;
}) {
  // Only rendered after the customer clicks submit, so it is always on the client.
  if (typeof document === "undefined") return null;
  const pct = Math.min(96, Math.round(((stage + 0.5) / steps.length) * 100));
  return createPortal(
    <div
      role="alertdialog"
      aria-modal="true"
      aria-live="polite"
      aria-label="Processing your submission"
      className="fixed inset-0 z-[200] flex items-center justify-center bg-ink/60 p-4 backdrop-blur-sm"
    >
      <div className="cm-wp-card w-full max-w-sm rounded-3xl bg-white p-7 text-center shadow-2xl">
        <svg
          viewBox="0 0 240 130"
          className="mx-auto h-32 w-60"
          role="img"
          aria-label="Wheel spinning on a road"
        >
          <g className="cm-wp-bob">
            <g className="cm-wp-wheel">
              <circle cx="60" cy="60" r="44" fill="#1f1f1f" />
              <circle cx="60" cy="60" r="31" fill="#d9d9d9" />
              <g stroke="#8a8a8a" strokeWidth="5" strokeLinecap="round">
                <line x1="60" y1="60" x2="60" y2="32" />
                <line x1="60" y1="60" x2="86.6" y2="51.3" />
                <line x1="60" y1="60" x2="76.5" y2="82.7" />
                <line x1="60" y1="60" x2="43.5" y2="82.7" />
                <line x1="60" y1="60" x2="33.4" y2="51.3" />
              </g>
              <circle cx="60" cy="60" r="9" fill="hsl(var(--brand))" />
              <circle cx="60" cy="60" r="3" fill="#fff" />
            </g>
          </g>
          <g stroke="#878787" strokeWidth="3" strokeLinecap="round" opacity=".6">
            <line x1="116" y1="40" x2="170" y2="40" />
            <line x1="126" y1="58" x2="196" y2="58" />
            <line x1="116" y1="76" x2="160" y2="76" />
          </g>
          <rect x="0" y="106" width="240" height="6" fill="#5e5e5e" />
          <g className="cm-wp-road" fill="#fff">
            {[0, 48, 96, 144, 192, 240].map((x) => (
              <rect key={x} x={x} y="108" width="24" height="2" />
            ))}
          </g>
        </svg>
        <h3 className="mt-2 text-lg font-black text-ink">
          Processing your submission
        </h3>
        <p className="mt-1 text-sm font-medium text-zinc-600">{message}</p>
        <div
          className="mt-4 grid grid-cols-10 gap-[3px]"
          aria-hidden="true"
        >
          {Array.from({ length: 10 }, (_, i) => {
            const lit = Math.ceil(pct / 10);
            const color = i < 5 ? "#3b6d11" : i < 8 ? "#ba7517" : "#d85a30";
            return (
              <span
                key={i}
                className={`h-2.5 rounded-sm transition-colors duration-500 ${i === lit - 1 ? "cm-wp-rev" : ""}`}
                style={{ background: i < lit ? color : "#e4e4e7" }}
              />
            );
          })}
        </div>
        <ul className="mt-5 space-y-2 text-left text-sm">
          {steps.map((s, i) => (
            <li key={s} className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className={
                  "grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-black " +
                  (i < stage
                    ? "bg-emerald-500 text-white"
                    : i === stage
                      ? "cm-wp-dot bg-brand text-white"
                      : "bg-zinc-200 text-zinc-400")
                }
              >
                {i < stage ? "✓" : ""}
              </span>
              <span
                className={
                  i === stage
                    ? "font-bold text-ink"
                    : i < stage
                      ? "text-zinc-500"
                      : "text-zinc-400"
                }
              >
                {s}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-5 text-xs text-zinc-500">
          Please keep this page open. This usually takes about 10 seconds.
        </p>
      </div>
    </div>,
    document.body,
  );
}
