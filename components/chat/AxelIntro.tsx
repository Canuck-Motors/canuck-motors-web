"use client";

import { useEffect, useRef, useState } from "react";
import { drawGenie } from "./drawGenie";
import { usePathname } from "next/navigation";

const seenKey = "cm-axel-intro-v2";

export default function AxelIntro({ onOpen, onActive }: { onOpen: () => void; onActive?: (on: boolean) => void }) {
  const path = usePathname() ?? "";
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
    const video = player.current;
    const gear = document.querySelector<HTMLElement>("[data-axel-gear]");
    const done = () => setShow(false);
    if (!video || !gear) return done();
    return drawGenie(video, gear, done);
  }, [leaving, show]);

  useEffect(() => {
    setLeaving(false);
    setShow(false);
    setReady(false);
    if (/^\/(admin|checkout|auth|login|register)(\/|$)/.test(path)) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduced.matches) return;
    try {
      if (sessionStorage.getItem(seenKey)) return;
    } catch {
      return;
    }
    const cancel = () => setShow(false);
    reduced.addEventListener("change", cancel);
    const timer = window.setTimeout(() => {
      if (!reduced.matches) setShow(true);
    }, 650);
    return () => {
      window.clearTimeout(timer);
      reduced.removeEventListener("change", cancel);
    };
  }, [path]);

  useEffect(() => {
    const video = player.current;
    if (!show || !video) return;
    let active = true;
    const dismiss = () => setShow(false);
    let timer = window.setTimeout(dismiss, 10000);
    const playing = () => {
      setReady(true);
      try {
        sessionStorage.setItem(seenKey, "1");
      } catch {
        // Storage can become unavailable after the first check.
      }
    };
    const holdGreeting = () => {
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
      window.clearTimeout(timer);
      video.removeEventListener("playing", playing);
      video.removeEventListener("ended", holdGreeting);
      document.removeEventListener("keydown", escape);
      video.pause();
    };
  }, [show]);

  if (!show) return null;
  return (
    <div
      hidden={!ready}
      className={`fixed bottom-[calc(max(1rem,env(safe-area-inset-bottom))+3.5rem)] right-2 z-50 w-[min(64vw,15rem,44dvh)] motion-reduce:hidden sm:bottom-[calc(max(1.25rem,env(safe-area-inset-bottom))+3.5rem)] sm:right-3 ${leaving ? "pointer-events-none" : "cm-axel-arrive"}`}
    >
      <button disabled={leaving} type="button" onClick={onOpen} aria-label="Hi! I'm Axel 👋 How can I help you today? Open chat"
        className="block w-full rounded-3xl focus-visible:outline-brand">
        <video
          ref={player}
          src="/chat/axel-intro.webm?v=2"
          muted
          playsInline
          disablePictureInPicture
          aria-hidden="true"
          onError={() => setShow(false)}
          className="pointer-events-none aspect-square w-full rounded-3xl object-contain drop-shadow-lg"
        />
      </button>
    </div>
  );
}
