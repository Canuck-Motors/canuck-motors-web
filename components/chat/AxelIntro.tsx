"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

const seenKey = "cm-axel-intro-v1";

export default function AxelIntro({ onOpen, onActive }: { onOpen: () => void; onActive?: (on: boolean) => void }) {
  const path = usePathname() ?? "";
  const player = useRef<HTMLVideoElement>(null);
  const [show, setShow] = useState(false);
  const [ready, setReady] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const leaveTimer = useRef(0);
  const box = useRef<HTMLDivElement>(null);
  const close = () => {
    if (leaveTimer.current) return;
    const el = box.current;
    const btn = document.querySelector("[data-axel-launcher]");
    if (el && btn) {
      const a = el.getBoundingClientRect();
      const b = btn.getBoundingClientRect();
      el.style.setProperty("--gx", b.left + b.width / 2 - (a.left + a.width / 2) + "px");
      el.style.setProperty("--gy", b.top + b.height / 2 - (a.top + a.height / 2) + "px");
      el.style.setProperty("--gsx", String(Math.max(0.05, (b.width / a.width) * 0.6)));
      el.style.setProperty("--gsy", String(Math.max(0.05, (b.height / a.height) * 0.6)));
    }
    setLeaving(true);
    leaveTimer.current = window.setTimeout(() => {
      leaveTimer.current = 0;
      setShow(false);
      setLeaving(false);
    }, 620);
  };
  const closeRef = useRef(close);
  closeRef.current = close;

  const active = show && ready && !leaving;
  const activeRef = useRef(onActive);
  activeRef.current = onActive;
  useEffect(() => {
    activeRef.current?.(active);
  }, [active]);
  useEffect(() => () => activeRef.current?.(false), []);

  useEffect(() => {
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
    const dismiss = () => closeRef.current();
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
      timer = window.setTimeout(dismiss, 2200);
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
      ref={box}
      hidden={!ready}
      className={`fixed bottom-[max(0.5rem,env(safe-area-inset-bottom))] right-2 z-50 w-[min(64vw,15rem,44dvh)] motion-reduce:hidden sm:bottom-3 sm:right-3 ${leaving ? "cm-genie-out" : ""}`}
    >
      <button type="button" onClick={onOpen} aria-label="Hi! I'm Axel 👋 How can I help you today? Open chat"
        className="block w-full rounded-3xl focus-visible:outline-brand">
        <video
          ref={player}
          src="/chat/axel-intro.webm"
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
