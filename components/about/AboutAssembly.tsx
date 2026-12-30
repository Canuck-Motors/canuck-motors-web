"use client";

import { useEffect, useRef } from "react";

// About page hero: a Canuck Motors water pump assembles itself out of its real parts (pulley, bearing, housing,
// seal, gasket, impeller), turns slowly, then comes apart again. CSS 3D only, 10 s loop (see .cm-as-* in globals.css).
// Same exploded-view cut-outs and positions as the About > Product page (1024 x 1536 photo drawn at half size).
const F = 520 / 1024;
const MAX = 42; // the photo is one flat view, so the turn is limited to what still looks right
const SLICES = 14;
const PARTS = [
  { id: "impeller", box: [327, 1221, 372, 271], assembledY: 770, z: -60, ez: -120, depth: 30 },
  { id: "gasket", box: [259, 1001, 516, 222], assembledY: 800, z: -45, ez: -80, depth: 4 },
  { id: "seal", box: [422, 846, 182, 159], assembledY: 800, z: -30, ez: -40, depth: 20 },
  { id: "housing", box: [242, 429, 639, 440], assembledY: 649, z: 0, ez: 0, depth: 70 },
  { id: "bearing", box: [405, 292, 216, 141], assembledY: 500, z: 30, ez: 60, depth: 24 },
  { id: "pulley", box: [260, 23, 503, 271], assembledY: 440, z: 50, ez: 120, depth: 44 },
] as const;

export default function AboutAssembly() {
  const root = useRef<HTMLDivElement>(null);
  const spin = useRef<HTMLDivElement>(null);

  // Drag to turn the pump (limited to +/-42 degrees); it keeps a little momentum, then eases back to the front after a pause.
  useEffect(() => {
    const box = root.current?.querySelector<HTMLElement>(".cm-as-box");
    const el = spin.current;
    if (!box || !el) return;
    let angle = 0, vel = 0, dragging = false, lastX = 0, idleAt = 0, raf = 0;
    const draw = () => (el.style.transform = `rotateY(${angle}deg)`);
    const tick = (t: number) => {
      if (!dragging) {
        if (Math.abs(vel) > 0.05) {
          angle = Math.max(-MAX, Math.min(MAX, angle + vel));
          vel *= 0.95;
        } else if (angle !== 0 && t - idleAt > 2500) {
          angle = angle * 0.92;
          if (Math.abs(angle) < 0.2) angle = 0;
        }
        draw();
      }
      if (dragging || vel !== 0 || angle !== 0) raf = requestAnimationFrame(tick);
      else raf = 0;
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(tick); };
    const down = (e: PointerEvent) => {
      dragging = true; lastX = e.clientX; vel = 0;
      box.setPointerCapture(e.pointerId);
      root.current?.setAttribute("data-drag", "1");
      kick();
    };
    const move = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX; lastX = e.clientX;
      angle = Math.max(-MAX, Math.min(MAX, angle + dx * 0.5)); vel = dx * 0.5; draw();
    };
    const up = () => {
      if (!dragging) return;
      dragging = false; idleAt = performance.now();
      root.current?.removeAttribute("data-drag");
      kick();
    };
    box.addEventListener("pointerdown", down);
    box.addEventListener("pointermove", move);
    box.addEventListener("pointerup", up);
    box.addEventListener("pointercancel", up);
    return () => {
      cancelAnimationFrame(raf);
      box.removeEventListener("pointerdown", down);
      box.removeEventListener("pointermove", move);
      box.removeEventListener("pointerup", up);
      box.removeEventListener("pointercancel", up);
    };
  }, []);

  // Pause when off screen or the tab is hidden
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let visible = true;
    const apply = () => (visible && !document.hidden ? el.removeAttribute("data-paused") : el.setAttribute("data-paused", "1"));
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      apply();
    });
    io.observe(el);
    document.addEventListener("visibilitychange", apply);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", apply);
    };
  }, []);

  return (
    <div ref={root} className="cm-as-root pointer-events-none absolute inset-y-0 right-0 z-20 flex items-center justify-end" aria-hidden="true">
      <div className="cm-as-ring" />
      <div className="cm-as-box" title="Drag to rotate">
        <div className="cm-as-persp">
          <div ref={spin} className="cm-as-spin">
          <div className="cm-as-stage">
            {PARTS.map((p, i) => {
              const [x, y, w, h] = p.box;
              const dy = (y + h / 2 - p.assembledY) * F; // exploded offset from the assembled spot
              const common = {
                left: x * F,
                top: (p.assembledY - h / 2) * F,
                width: w * F,
                height: h * F,
                "--dy": `${dy}px`,
                "--z": `${p.z}px`,
                "--ez": `${p.ez}px`,
                animationDelay: `${i * 0.12}s`,
              } as React.CSSProperties;
              const src = `/about/pump/${p.id}.webp`;
              return (
                <div key={p.id} className="cm-as-part-wrap">
                  {Array.from({ length: SLICES }, (_, k) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={k}
                      src={src}
                      alt=""
                      decoding="async"
                      draggable={false}
                      className="cm-as-part cm-as-slice"
                      style={{ ...common, "--sz": `${-((k + 1) * p.depth) / SLICES}px`, filter: `brightness(${0.66 - k * 0.012})` } as React.CSSProperties}
                    />
                  ))}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" decoding="async" draggable={false} className="cm-as-part" style={common} />
                </div>
              );
            })}
          </div>
          </div>
        </div>
      </div>
    </div>
  );
}
