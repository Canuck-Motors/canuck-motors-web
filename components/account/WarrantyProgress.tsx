"use client";
import { createPortal } from "react-dom";
import LoadingAnimation from "@/components/LoadingAnimation";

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
        <LoadingAnimation variant="inline" message={message} className="!py-0" />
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
