"use client";

import { useEffect, useRef, useState } from "react";

// Add to Cart with a clear confirmation: the button turns green, a check mark draws itself,
// "Added to cart" pops in and a small burst of sparks plays around it. The cart in the
// header also bumps (through the "cm-cart-added" event). Respects reduced motion.
export default function AddToCartButton({
  action,
  label = "Add to Cart",
}: {
  action: () => void | { error?: string } | Promise<void | { error?: string }>;
  label?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const sparks = Array.from({ length: 12 }, (_, i) => {
    const ang = (Math.PI * 2 * i) / 12;
    return { x: Math.cos(ang) * 46, y: Math.sin(ang) * 30, c: ["#22c55e", "#fbbf24", "#ffffff", "#16a34a"][i % 4], d: i * 12 };
  });

  return (
    <form
      action={async () => {
        setBusy(true);
        setMessage(null);
        const result = await action();
        const err = result && typeof result === "object" && result.error ? result.error : null;
        setBusy(false);
        setMessage(err);
        if (!err) {
          window.dispatchEvent(new Event("cm-cart-added"));
          setAdded(true);
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => setAdded(false), 2200);
        }
      }}
    >
      <style>{`
        @keyframes cm-added-pop { 0% { transform: scale(1); } 35% { transform: scale(1.12); } 65% { transform: scale(0.97); } 100% { transform: scale(1); } }
        @keyframes cm-added-check { from { stroke-dashoffset: 24; } to { stroke-dashoffset: 0; } }
        @keyframes cm-added-text { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes cm-added-spark { 0% { transform: translate(0,0) scale(1); opacity: 1; } 100% { transform: translate(var(--sx), var(--sy)) scale(0.2); opacity: 0; } }
        @media (prefers-reduced-motion: reduce) { .cm-added, .cm-added * { animation: none !important; } }
      `}</style>
      <div className="relative inline-block">
        <button
          type="submit"
          disabled={busy || added}
          aria-live="polite"
          className={`cm-button-primary relative overflow-visible transition-colors duration-300 disabled:opacity-100 ${added ? "cm-added !border-green-600 !bg-green-600 !text-white" : ""} ${busy ? "opacity-80" : ""}`}
          style={added ? { animation: "cm-added-pop 0.5s ease-out" } : undefined}
        >
          {added ? (
            <span className="inline-flex items-center gap-2">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 12.5l5 5L20 6.5" strokeDasharray="24" strokeDashoffset="24" style={{ animation: "cm-added-check 0.45s 0.1s ease-out forwards" }} />
              </svg>
              <span style={{ animation: "cm-added-text 0.35s 0.1s ease-out both" }}>Added to cart</span>
            </span>
          ) : busy ? (
            "Adding..."
          ) : (
            label
          )}
        </button>
        {added && (
          <span aria-hidden="true" className="cm-added pointer-events-none absolute inset-0">
            {sparks.map((s, i) => (
              <span
                key={i}
                className="absolute left-1/2 top-1/2 h-1.5 w-1.5 rounded-full"
                style={{
                  background: s.c,
                  ["--sx" as string]: `${s.x * 1.6}px`,
                  ["--sy" as string]: `${s.y * 1.6}px`,
                  animation: `cm-added-spark 0.7s ${s.d}ms ease-out both`,
                }}
              />
            ))}
          </span>
        )}
      </div>
      {message && (
        <p role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700">
          {message}
        </p>
      )}
    </form>
  );
}
