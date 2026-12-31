"use client";

import { useEffect, useRef } from "react";
import { useTimeLeft } from "@/components/promo/Countdown";
import type { FallKey } from "@/lib/promo";
import { EGGS, paintEgg } from "@/components/promo/paintEgg";
import { remScale } from "@/lib/rem";

type Piece = { x: number; y: number; size: number; speed: number; sway: number; phase: number; turn: number; sprite: number; alpha: number };

// A carved pumpkin with a lit face, about 56 x 54 around 0,0
function paintPumpkin(c: CanvasRenderingContext2D) {
  c.fillStyle = "#5f8f2e";
  c.fill(new Path2D("M-4-15C-5-21-3-26 4-29L9-25C5-22 4-19 5-15Z"));
  const skin = c.createRadialGradient(-7, -9, 3, 0, 3, 32);
  skin.addColorStop(0, "#ffb54a"); skin.addColorStop(0.5, "#ff8a1f"); skin.addColorStop(1, "#c24e08");
  c.strokeStyle = "rgba(150,55,5,.55)"; c.lineWidth = 1.6;
  for (const [x, w] of [[-16, 12], [16, 12], [-8, 12], [8, 12], [0, 10]]) {
    c.beginPath(); c.ellipse(x, 5, w, 20 - Math.abs(x) * 0.18, 0, 0, 7);
    c.fillStyle = skin; c.fill(); c.stroke();
  }
  c.fillStyle = "#ffe45c"; c.strokeStyle = "#5b1d02"; c.lineWidth = 2.2; c.lineJoin = "round";
  for (const part of ["M-17 1-10-9-4 2Z", "M17 1 10-9 4 2Z", "M-2.6 7 0 2.6 2.6 7Z", "M-18 9-12 12-9 9.5-5 13.5 0 11 5 13.5 9 9.5 12 12 18 9C15 19 8 22 0 22S-15 19-18 9Z"]) {
    const cut = new Path2D(part); c.stroke(cut); c.fill(cut);
  }
}

// Each shape is drawn once, then stamped, so many pieces stay cheap to move
function sprites(kind: Exclude<FallKey, "none">) {
  const make = (draw: (c: CanvasRenderingContext2D) => void) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const c = canvas.getContext("2d")!;
    c.translate(32, 32);
    draw(c);
    return canvas;
  };
  if (kind === "snow") {
    const dot = make((c) => {
      const g = c.createRadialGradient(0, 0, 2, 0, 0, 28);
      g.addColorStop(0, "#fff");
      g.addColorStop(0.45, "rgba(255,255,255,.85)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = g;
      c.fillRect(-32, -32, 64, 64);
    });
    const flake = make((c) => {
      c.strokeStyle = "#fff";
      c.lineWidth = 4;
      c.lineCap = "round";
      for (let i = 0; i < 6; i++) {
        c.stroke(new Path2D("M0 0V-27M-8 -23 0 -15 8 -23M-6 -12 0 -6 6 -12"));
        c.rotate(Math.PI / 3);
      }
    });
    return [dot, dot, flake];
  }
  const shape = (path: string, scale: number, colors: string[]) =>
    colors.map((color) => make((c) => {
      c.scale(scale, scale);
      c.fillStyle = color;
      c.fill(new Path2D(path));
    }));
  if (kind === "eggs") return Array.from({ length: EGGS }, (_, design) => make((c) => paintEgg(c, design)));
  if (kind === "leaves") return shape("M0-10 2.4-5.6 5-7 4.2-1.8 7-4 7.6-2.2 10-2 8.4 1.6 9.4 2.6 4.6 6 5 7.6.7 7V11h-1.4V7L-5 7.6-4.6 6-9.4 2.6-8.4 1.6-10-2-7.6-2.2-7-4-4.2-1.8-5-7-2.4-5.6Z", 2.7, ["#e23b3b", "#f0803c", "#f5b34c"]);
  if (kind === "hearts") return shape("M0 8C-13-1-7-10 0-4 7-10 13-1 0 8Z", 2.9, ["#f26d85", "#f8b4c0", "#ffffff"]);
  if (kind === "bats") return [...shape("M0-2 2-6 3-3C6-7 10-7 13-2 9-2 8 1 7 3 5 1 3 2 0 7-3 2-5 1-7 3-8 1-9-2-13-2-10-7-6-7-3-3L-2-6Z", 2.2, ["#9a73d9", "#ff8a1f", "#7d7d8c"]), make(paintPumpkin)];
  return shape("M0-11Q1.5-1.5 11 0 1.5 1.5 0 11-1.5 1.5-11 0-1.5-1.5 0-11Z", 2.7, ["#ffd98a", "#ffb84d", "#fff3d1"]);
}

// Snow (or leaves, hearts, sparkles, bats and pumpkins, Easter eggs) from the menu bar down to the "Search Parts" row of the hero.
// `more` = a fuller, brighter scene (at least 12 pieces clearly in view), used on the reviews panel.
// It never catches clicks, stops when out of view, and is off for people who prefer less motion.
export default function FallingScene({ kind, endsAt, fromMenu = true, more = false }: { kind: FallKey; endsAt: string; fromMenu?: boolean; more?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const over = useTimeLeft(endsAt) === 0;

  useEffect(() => {
    const canvas = ref.current;
    const host = canvas?.parentElement;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !host || !ctx || over || kind === "none" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const stamps = sprites(kind);
    const scale = remScale();
    let width = 0;
    let height = 0;
    let pieces: Piece[] = [];
    let frame = 0;
    let last = 0;
    let visible = true;

    const piece = (anywhere: boolean, index: number): Piece => {
      const depth = Math.random(); // far pieces are smaller, slower and fainter
      // At Halloween every second piece is a pumpkin (the last stamp), so there is always a mix
      const pumpkin = kind === "bats" && index % 2 === 1;
      const sprite = pumpkin ? stamps.length - 1 : Math.floor(Math.random() * (kind === "bats" ? stamps.length - 1 : stamps.length));
      const base = kind === "snow" ? (sprite === 2 ? 11 : 5) : kind === "bats" ? 17 : kind === "eggs" ? 16 : 13;
      return {
        x: Math.random() * width,
        y: anywhere ? Math.random() * height : -20,
        size: (base + depth * base) * scale,
        speed: (22 + depth * 38) * scale,
        sway: (8 + Math.random() * 18) * scale,
        phase: Math.random() * 6.3,
        turn: (Math.random() - 0.5) * 1.2,
        sprite,
        alpha: more || kind === "eggs" || pumpkin ? 0.6 + depth * 0.35 : 0.35 + depth * 0.5,
      };
    };

    const measure = () => {
      const box = host.getBoundingClientRect();
      if (!fromMenu) return resizeTo(host.offsetWidth, host.offsetHeight, 0); // true size, also while the host is being animated
      const start = document.querySelector("[data-fall-start]")?.getBoundingClientRect().top ?? box.top;
      const end = host.querySelector("[data-fall-end]")?.getBoundingClientRect().top ?? box.bottom;
      resizeTo(Math.round(box.width), Math.max(0, Math.round(end - start)), start - box.top);
    };
    const resizeTo = (nextWidth: number, nextHeight: number, top: number) => {
      if (nextWidth === width && nextHeight === height) return;
      width = nextWidth;
      height = nextHeight;
      const ratio = Math.min(devicePixelRatio || 1, 2);
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      canvas.style.top = `${top}px`;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const count = kind === "snow" ? Math.min(32, Math.max(14, Math.round(width / 48))) : more ? (width < 640 ? 13 : 18) : Math.min(16, Math.max(11, Math.round(width / 110), Math.round(height / 65)));
      pieces = Array.from({ length: count }, (_, i) => piece(true, i));
    };

    const draw = (time: number) => {
      const dt = Math.min(0.05, (time - last) / 1000 || 0);
      last = time;
      ctx.clearRect(0, 0, width, height);
      pieces.forEach((p, i) => {
        p.y += p.speed * dt;
        p.phase += dt;
        if (p.y > height + 10) pieces[i] = p = piece(false, i);
        ctx.save();
        ctx.globalAlpha = p.alpha * Math.min(1, Math.max(0, (height - p.y) / 70)); // melts away at the end
        ctx.translate(p.x + Math.sin(p.phase) * p.sway, p.y);
        ctx.rotate(kind === "bats" /* and pumpkins: rock, never upside down */ ? Math.sin(p.phase * 1.6) * 0.35 : p.phase * p.turn);
        ctx.drawImage(stamps[p.sprite], -p.size / 2, -p.size / 2, p.size, p.size);
        ctx.restore();
      });
      frame = requestAnimationFrame(draw);
    };
    const run = () => {
      cancelAnimationFrame(frame);
      if (visible && !document.hidden) {
        last = performance.now();
        frame = requestAnimationFrame(draw);
      }
    };

    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(host);
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      run();
    });
    seen.observe(canvas);
    document.addEventListener("visibilitychange", run);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      seen.disconnect();
      document.removeEventListener("visibilitychange", run);
      ctx.clearRect(0, 0, width, height);
    };
  }, [kind, over, fromMenu, more]);

  return <canvas ref={ref} className="pointer-events-none absolute left-0 z-20" aria-hidden="true" />;
}
