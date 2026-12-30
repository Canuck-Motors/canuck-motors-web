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
    // The clip ends with a "Hi! I'm Axel" speech bubble above the robot; keep the robot only on this page.
    const paint = () => {
      draw();
      if (v.currentTime > 3.6) ctx?.clearRect(0, 0, c.width, 104);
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
    <div ref={root} className="pointer-events-none absolute inset-y-0 right-0 z-0 hidden w-[42%] items-center justify-center pr-[4%] md:flex" aria-hidden="true">
      <div className="absolute right-[10%] top-1/2 aspect-square w-[min(30vw,380px)] -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(214,40,40,0.3),transparent_65%)]" />
      <video ref={video} src="/chat/axel-matte.mp4" muted playsInline preload="auto" disablePictureInPicture style={{ position: "absolute", width: 2, height: 4, opacity: 0 }} />
      <canvas ref={surface} width={392} height={392} className="relative block aspect-square w-[min(26vw,340px)] drop-shadow-[0_18px_30px_rgba(0,0,0,0.55)]" />
    </div>
  );
}
