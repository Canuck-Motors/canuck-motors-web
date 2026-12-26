"use client";

import { useRef, useState } from "react";

// Flies a copy of the product photo into the header cart, bumps the cart,
// then submits the real "add to cart" action. Purely visual: the button works
// the same without JavaScript, and the animation is skipped for people who
// prefer reduced motion.
export default function AddToCartButton({
  action,
  label = "Add to Cart",
}: {
  action: () => void | { error?: string } | Promise<void | { error?: string }>;
  label?: string;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const ready = useRef(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  function fly() {
    const cart = document.querySelector<HTMLElement>("[data-cart-target]");
    // Inside Quick view, fly the photo that is in the window, not one from the page behind it
    const scope: ParentNode = formRef.current?.closest('[role="dialog"]') ?? document;
    const photo = scope.querySelector<HTMLImageElement>("[data-product-image] img");
    const button = formRef.current?.querySelector("button");
    const from = (photo ?? button)?.getBoundingClientRect();
    if (!cart || !from) return 0;

    const to = cart.getBoundingClientRect();
    const size = Math.min(from.width, 160);
    const startX = from.left + from.width / 2 - size / 2;
    const startY = from.top + from.height / 2 - size / 2;
    const endX = to.left + to.width / 2 - size / 2;
    const endY = to.top + to.height / 2 - size / 2;

    const ghost = document.createElement("div");
    ghost.setAttribute("aria-hidden", "true");
    Object.assign(ghost.style, {
      position: "fixed",
      left: `${startX}px`,
      top: `${startY}px`,
      width: `${size}px`,
      height: `${size}px`,
      zIndex: "9999",
      pointerEvents: "none",
      borderRadius: "16px",
      background: photo?.src
        ? `#fff url("${photo.src}") center / contain no-repeat`
        : "hsl(var(--brand))",
      boxShadow: "0 12px 30px rgba(0,0,0,0.25)",
      border: "2px solid hsl(var(--brand))",
    });
    document.body.appendChild(ghost);

    // Curved flight: the photo spins and shrinks along an arc, leaving a glowing trail,
    // then the cart pops with a ripple ring and a burst of sparks.
    const dur = 900;
    const sx = startX + size / 2;
    const sy = startY + size / 2;
    const ex = endX + size / 2;
    const ey = endY + size / 2;
    const cx = (sx + ex) / 2 - 40;
    const cy = Math.min(sy, ey) - 140;
    const t0 = performance.now();
    let lastDot = 0;

    const dot = (x: number, y: number, s2: number) => {
      const d = document.createElement("div");
      d.setAttribute("aria-hidden", "true");
      Object.assign(d.style, {
        position: "fixed",
        left: `${x - s2 / 2}px`,
        top: `${y - s2 / 2}px`,
        width: `${s2}px`,
        height: `${s2}px`,
        borderRadius: "50%",
        background: "hsl(var(--brand))",
        boxShadow: "0 0 14px 4px hsl(var(--brand) / 0.55)",
        zIndex: "9998",
        pointerEvents: "none",
      });
      document.body.appendChild(d);
      d.animate([{ opacity: 0.9, transform: "scale(1)" }, { opacity: 0, transform: "scale(0.1)" }], { duration: 450, easing: "ease-out" }).onfinish = () => d.remove();
    };

    const burst = () => {
      const c = cart.getBoundingClientRect();
      const x = c.left + c.width / 2;
      const y = c.top + c.height / 2;
      const ring = document.createElement("div");
      ring.setAttribute("aria-hidden", "true");
      Object.assign(ring.style, {
        position: "fixed",
        left: `${x - 20}px`,
        top: `${y - 20}px`,
        width: "40px",
        height: "40px",
        borderRadius: "50%",
        border: "3px solid hsl(var(--brand))",
        zIndex: "9999",
        pointerEvents: "none",
      });
      document.body.appendChild(ring);
      ring.animate([{ transform: "scale(0.4)", opacity: 1 }, { transform: "scale(2.6)", opacity: 0 }], { duration: 600, easing: "ease-out" }).onfinish = () => ring.remove();

      const colors = ["hsl(var(--brand))", "#fbbf24", "#ffffff", "#22c55e"];
      for (let i = 0; i < 16; i++) {
        const sp = document.createElement("div");
        sp.setAttribute("aria-hidden", "true");
        const ang = (Math.PI * 2 * i) / 16 + Math.random() * 0.3;
        const dist = 38 + Math.random() * 34;
        Object.assign(sp.style, {
          position: "fixed",
          left: `${x - 3}px`,
          top: `${y - 3}px`,
          width: "6px",
          height: "6px",
          borderRadius: i % 2 ? "50%" : "2px",
          background: colors[i % colors.length],
          zIndex: "9999",
          pointerEvents: "none",
        });
        document.body.appendChild(sp);
        sp.animate(
          [
            { transform: "translate(0,0) scale(1) rotate(0deg)", opacity: 1 },
            { transform: `translate(${Math.cos(ang) * dist}px, ${Math.sin(ang) * dist}px) scale(0.2) rotate(240deg)`, opacity: 0 },
          ],
          { duration: 650, easing: "cubic-bezier(0.2, 0.8, 0.3, 1)" },
        ).onfinish = () => sp.remove();
      }

      cart.animate(
        [
          { transform: "scale(1) rotate(0deg)" },
          { transform: "scale(1.35) rotate(-14deg)" },
          { transform: "scale(0.9) rotate(10deg)" },
          { transform: "scale(1.1) rotate(-4deg)" },
          { transform: "scale(1) rotate(0deg)" },
        ],
        { duration: 550, easing: "ease-out" },
      );
    };

    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / dur);
      const e = t * t * (3 - 2 * t); // smooth start and end
      const x = (1 - e) * (1 - e) * sx + 2 * (1 - e) * e * cx + e * e * ex;
      const y = (1 - e) * (1 - e) * sy + 2 * (1 - e) * e * cy + e * e * ey;
      const scale = 1 - 0.88 * e;
      ghost.style.transform = `translate(${x - sx}px, ${y - sy}px) scale(${scale}) rotate(${e * 540}deg)`;
      ghost.style.opacity = String(1 - 0.5 * e * e);
      if (now - lastDot > 28) {
        lastDot = now;
        dot(x, y, 10 + 10 * (1 - e));
      }
      if (t < 1) requestAnimationFrame(step);
      else {
        ghost.remove();
        burst();
      }
    };
    requestAnimationFrame(step);
    return dur + 20;
  }

  return (
    <form
      ref={formRef}
      action={async () => {
        const result = await action();
        const err = result && typeof result === "object" && result.error ? result.error : null;
        setMessage(err);
        if (!err) {
          window.dispatchEvent(new Event("cm-cart-added"));
        }
      }}
      onSubmit={(e) => {
        if (ready.current) return; // the real submit, after the animation
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

        const wait = fly();
        if (!wait) return;

        e.preventDefault();
        setBusy(true);
        setTimeout(() => {
          ready.current = true;
          formRef.current?.requestSubmit();
          ready.current = false;
          // Put the button back so it can be used again (the page does not reload).
          setTimeout(() => setBusy(false), 600);
        }, wait);
      }}
    >
      <button type="submit" disabled={busy} className="cm-button-primary disabled:opacity-80">
        {busy ? "Adding..." : label}
      </button>
      {message && (
        <p role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700">
          {message}
        </p>
      )}
    </form>
  );
}
