"use client";

import { useEffect, useRef, useState } from "react";

// 3D product layer for the home hero (CSS 3D, no extra libraries).
// Real transparent cut-outs: the water pump housing and the Canuck Motors brake pad.
// Each product is drawn twice: once BEHIND the finder card (dim, seen through the glass) and once IN FRONT of
// it. The two copies cross-fade while the product travels toward the viewer, so it really comes out of the panel.
// Animation: 14 s loop, pump 0-7 s, brake pad 7-14 s (see .cm-hp-* in globals.css).
// The layer never takes clicks (pointer-events: none) and fades back while the finder is hovered or focused.

const PUMP = "/about/pump/housing.webp";
const PAD = "/about/pad/under.webp";
const SLICES = 12;

function Product({ kind, front }: { kind: "pump" | "pad"; front: boolean }) {
  const src = kind === "pump" ? PUMP : PAD;
  const mask = { WebkitMaskImage: `url(${src})`, maskImage: `url(${src})` };
  return (
    <div className={`cm-hp-item cm-hp-${kind}-item`}>
      {front && <i className={`cm-hp-sh cm-hp-sh-${kind}`} />}
      <div className={`cm-hp-mv cm-hp-${kind}-mv`}>
        <div className="cm-hp-persp">
          <div className={`cm-hp-stage cm-hp-${kind}-stage`}>
            {kind === "pad" &&
              Array.from({ length: front ? SLICES : 1 }, (_, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={i}
                  src={src}
                  alt=""
                  decoding="async"
                  draggable={false}
                  className="cm-hp-slice"
                  style={{ transform: `translateZ(${-(i + 1) * 3.4}px)`, filter: "brightness(0.32)" }}
                />
              ))}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="" decoding="async" draggable={false} className="cm-hp-face" />
            <i className="cm-hp-sheen" style={mask} />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function HeroProducts({ className = "", calmOn }: { className?: string; calmOn?: string }) {
  const root = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  // Lazy: only start loading the pictures once the page is idle
  useEffect(() => {
    const go = () => setReady(true);
    const w = window as unknown as {
      requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(go, { timeout: 1500 });
      return () => w.cancelIdleCallback?.(id);
    }
    const t = window.setTimeout(go, 600);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    const el = root.current;
    const host = el?.parentElement; // the wrapper around the finder card
    if (!el || !host) return;

    // Calm mode: fade the products back while the finder is hovered, touched or focused (resumes 2 s later, see CSS)
    const set = (name: string, on: boolean) => (on ? host.setAttribute(name, "") : host.removeAttribute(name));
    // calmOn: only these elements (for example the category cards) calm the products; default is the whole host
    const inside = (t: EventTarget | null) => !calmOn || Boolean((t as Element | null)?.closest?.(calmOn));
    const enter = (e: Event) => inside(e.target) && set("data-hp-hover", true);
    const leave = (e: Event) => inside(e.target) && set("data-hp-hover", false);
    const focusIn = (e: Event) => inside(e.target) && set("data-hp-focus", true);
    const focusOut = (e: FocusEvent) => {
      if (!inside(e.target)) return;
      const next = e.relatedTarget as Element | null;
      if (!next || !host.contains(next) || !inside(next)) set("data-hp-focus", false);
    };
    const evIn = calmOn ? "pointerover" : "pointerenter";
    const evOut = calmOn ? "pointerout" : "pointerleave";
    host.addEventListener(evIn, enter);
    host.addEventListener(evOut, leave);
    host.addEventListener("focusin", focusIn);
    host.addEventListener("focusout", focusOut);

    // Pause when the hero is off screen or the tab is hidden
    let visible = true;
    const apply = () => (visible && !document.hidden ? el.removeAttribute("data-paused") : el.setAttribute("data-paused", "1"));
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      apply();
    });
    io.observe(el);
    document.addEventListener("visibilitychange", apply);

    return () => {
      host.removeEventListener(evIn, enter);
      host.removeEventListener(evOut, leave);
      host.removeEventListener("focusin", focusIn);
      host.removeEventListener("focusout", focusOut);
      io.disconnect();
      document.removeEventListener("visibilitychange", apply);
    };
  }, [calmOn]);

  return (
    <div ref={root} className={`cm-hp-root pointer-events-none absolute inset-x-0 bottom-0 ${className}`} aria-hidden="true">
      {ready && (
        <>
          <div className="cm-hp-set cm-hp-back">
            <Product kind="pump" front={false} />
            <Product kind="pad" front={false} />
          </div>
          <div className="cm-hp-set cm-hp-front">
            <Product kind="pump" front />
            <Product kind="pad" front />
          </div>
        </>
      )}
    </div>
  );
}
