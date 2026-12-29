"use client";
import { useEffect, useState } from "react";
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
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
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
        <div className="relative mx-auto h-28 w-28">
          <span className="cm-wp-pulse absolute inset-0 rounded-full bg-brand/15" />
          <span className="cm-wp-pulse cm-wp-pulse-2 absolute inset-0 rounded-full bg-brand/10" />
          <span className="cm-wp-ring absolute inset-2 rounded-full" />
          <span className="absolute inset-[18px] grid place-items-center rounded-full bg-white shadow-inner">
            <svg
              viewBox="0 0 24 24"
              className="cm-wp-shield h-9 w-9 text-brand"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 3l7 3v5c0 4.5-3 8.4-7 10-4-1.6-7-5.5-7-10V6l7-3z" />
              <path d="M9 12l2 2 4-4" className="cm-wp-check" />
            </svg>
          </span>
        </div>
        <h3 className="mt-6 text-lg font-black text-ink">
          Processing your submission
        </h3>
        <p className="mt-1 text-sm font-medium text-zinc-600">{message}</p>
        <div
          className="mt-5 h-2 overflow-hidden rounded-full bg-zinc-200"
          aria-hidden="true"
        >
          <div
            className="cm-wp-bar h-full rounded-full bg-brand transition-[width] duration-700"
            style={{ width: pct + "%" }}
          />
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
