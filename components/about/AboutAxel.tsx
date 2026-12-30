"use client";

import { useEffect, useRef } from "react";
import { paintAxel } from "@/components/chat/paintAxel";

// About hero: the Axel robot from the chat intro, looping on the right (same matte video as the Ask Axel greeting).
export default function AboutAxel() {
  const root = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const surface = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const v = video.current;
    const c = surface.current;
    const el = root.current;
    if (!v || !c || !el) return;
    const draw = paintAxel(v, c);
    if (!draw) return;
    const ctx = c.getContext("2d");
    const tmp = document.createElement("canvas");
    tmp.width = c.width;
    tmp.height = c.height;
    const tctx = tmp.getContext("2d");
    // The clip starts with the robot larger than at the end (and ends with a speech bubble above it).
    // Keep the robot one size all the way through and drop the bubble, on this page only.
    let lastT = -1;
    const paint = () => {
      const t = v.currentTime;
      if (v.readyState < 2 || t === lastT) return;
      lastT = t;
      draw();
      if (!ctx || !tctx) return;
      if (t > 3.6) ctx.clearRect(0, 0, c.width, 104);
      const u = Math.min(1, Math.max(0, (t - 3.0) / 1.2));
      const k = u * u * (3 - 2 * u);
      const sc = 0.82 + 0.18 * k; // robot height 302 at start, 248 at end
      const bottom = 341 + 24 * k; // robot feet in the source frame
      tctx.clearRect(0, 0, c.width, c.height);
      tctx.drawImage(c, 0, 0);
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.drawImage(tmp, 0, 0, c.width, c.height, 205 - sc * 205, 365 - sc * bottom, sc * c.width, sc * c.height);
    };
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0, wait = 0, visible = true, alive = true;
    const tick = () => {
      paint();
      frame = requestAnimationFrame(tick);
    };
    const run = () => {
      if (!alive || reduced || !visible || document.hidden) return;
      v.play().catch(() => {});
      cancelAnimationFrame(frame);
      tick();
    };
    const stop = () => {
      v.pause();
      cancelAnimationFrame(frame);
    };
    const ended = () => {
      cancelAnimationFrame(frame);
      paint();
      wait = window.setTimeout(() => {
        v.currentTime = 0;
        run();
      }, 1800);
    };
    const loaded = () => {
      paint();
      run();
    };
    const sync = () => (visible && !document.hidden ? run() : stop());
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      sync();
    });
    io.observe(el);
    v.addEventListener("loadeddata", loaded);
    v.addEventListener("ended", ended);
    document.addEventListener("visibilitychange", sync);
    if (v.readyState >= 2) loaded();
    return () => {
      alive = false;
      io.disconnect();
      window.clearTimeout(wait);
      stop();
      v.removeEventListener("loadeddata", loaded);
      v.removeEventListener("ended", ended);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);

  return (
    <div ref={root} className="pointer-events-none relative z-0 flex items-center justify-center pb-10 md:absolute md:inset-y-0 md:right-0 md:mt-0 md:w-[42%] md:pb-0 md:pr-[4%]" aria-hidden="true">
      <div className="absolute left-1/2 top-1/2 aspect-square w-[min(70vw,380px)] -translate-x-1/2 -translate-y-1/2 md:left-auto md:right-[10%] md:w-[min(30vw,380px)] md:translate-x-0 rounded-full bg-[radial-gradient(circle,rgba(214,40,40,0.3),transparent_65%)]" />
      <video ref={video} src="/chat/axel-matte.mp4" muted playsInline preload="auto" disablePictureInPicture style={{ position: "absolute", width: 2, height: 4, opacity: 0 }} />
      <canvas ref={surface} width={392} height={392} className="relative -mt-14 block aspect-square w-[min(58vw,260px)] md:mt-0 md:w-[min(26vw,340px)] drop-shadow-[0_18px_30px_rgba(0,0,0,0.55)]" />
    </div>
  );
}
