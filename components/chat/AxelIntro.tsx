"use client";

import { useEffect, useRef, useState } from "react";
import { paintAxel } from "./paintAxel";
import { drawGenie } from "./drawGenie";
import { usePathname } from "next/navigation";

import { shouldPlay, markPlayed } from "./introSession";

export default function AxelIntro({ onOpen, onActive, hasChat }: { hasChat: boolean; onOpen: () => void; onActive?: (on: boolean) => void }) {
  const path = usePathname() ?? "";
  const surface = useRef<HTMLCanvasElement>(null);
  const player = useRef<HTMLVideoElement>(null);
  const [show, setShow] = useState(false);
  const [ready, setReady] = useState(false);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    onActive?.(show && ready && !leaving);
  }, [show, ready, leaving, onActive]);
  useEffect(() => () => onActive?.(false), [onActive]);

  useEffect(() => {
    if (!leaving || !show) return;
    const still = surface.current;
    const gear = document.querySelector<HTMLElement>("[data-axel-gear]");
    const done = () => setShow(false);
    if (!still || !gear) return done();
    return drawGenie(still, gear, done);
  }, [leaving, show]);

  useEffect(() => {
    setLeaving(false);
    setShow(false);
    setReady(false);
    if (!shouldPlay(path, hasChat)) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduced.matches) return;
    const cancel = () => setShow(false);
    reduced.addEventListener("change", cancel);
    const timer = window.setTimeout(() => {
      if (!reduced.matches) setShow(true);
    }, 650);
    return () => {
      window.clearTimeout(timer);
      reduced.removeEventListener("change", cancel);
    };
  }, [path, hasChat]);

  useEffect(() => {
    const video = player.current;
    const canvas = surface.current;
    if (!show || !video || !canvas) return;
    const paint = paintAxel(video, canvas);
    if (!paint) {
      setShow(false);
      return;
    }
    let frame = 0;
    const tick = () => {
      paint();
      frame = requestAnimationFrame(tick);
    };
    let active = true;
    const dismiss = () => setShow(false);
    let timer = window.setTimeout(dismiss, 10000);
    const playing = () => {
      cancelAnimationFrame(frame);
      tick();
      setReady(true);
      markPlayed();
    };
    const holdGreeting = () => {
      cancelAnimationFrame(frame);
      paint();
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setLeaving(true), 1250);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss();
    };
    video.addEventListener("playing", playing);
    video.addEventListener("ended", holdGreeting);
    document.addEventListener("keydown", escape);
    video.play().catch(() => { if (active) dismiss(); });
    return () => {
      active = false;
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      video.removeEventListener("playing", playing);
      video.removeEventListener("ended", holdGreeting);
      document.removeEventListener("keydown", escape);
      video.pause();
    };
  }, [show]);

  if (!show || path !== "/") return null;
  return (
    <div
      style={{ opacity: ready ? 1 : 0 }}
      className={`fixed bottom-[calc(max(1rem,env(safe-area-inset-bottom))+3.5rem)] right-2 z-50 w-[min(42vw,15rem,44dvh)] motion-reduce:hidden sm:w-[min(64vw,15rem,44dvh)] sm:bottom-[calc(max(1.25rem,env(safe-area-inset-bottom))+3.5rem)] sm:right-3 ${leaving || !ready ? "pointer-events-none" : "cm-axel-arrive"}`}
    >
      <button disabled={leaving || !ready} type="button" onClick={onOpen} aria-label="Hi! I'm Axel 👋 How can I help you today? Open chat"
        className="block w-full rounded-3xl focus-visible:outline-brand">
        <video
          ref={player}
          src="/chat/axel-matte.mp4"
          muted
          playsInline
          disablePictureInPicture
          aria-hidden="true"
          onError={() => setShow(false)}
          style={{ position: "absolute", width: 2, height: 4, opacity: 0, pointerEvents: "none" }}
        />
        <canvas
          ref={surface}
          width={392}
          height={392}
          aria-hidden="true"
          className="block aspect-square w-full drop-shadow-lg"
        />
      </button>
    </div>
  );
}
