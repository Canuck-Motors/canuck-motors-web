"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { eventLook } from "@/lib/promo";
import { paintAxel } from "./paintAxel";
import { drawGenie } from "./drawGenie";
import { usePathname } from "next/navigation";

import { shouldPlay, markPlayed } from "./introSession";

import type { Holiday } from "./holidayScene";

// Each scene's canvas, its size on the page, how much of its height the greeting takes, and a picture of its last frame.
// That picture is what shrinks into the button, so save a new one if the end of a scene changes.
const SMALL = "w-[min(60vw,15rem,44dvh)]";
const STAGE = {
  axel: { width: 392, height: 392, shape: "aspect-square", size: SMALL, bubble: 0.275, picture: "/chat/axel-end.webp" },
  halloween: { width: 784, height: 960, shape: "aspect-[392/480]", size: SMALL, bubble: 0.225, picture: "/chat/halloween-end.webp" },
  christmas: { width: 1280, height: 1060, shape: "aspect-[640/530]", size: "w-[min(88vw,25rem,66dvh)]", bubble: 0.212, picture: "/chat/christmas-end.webp" },
  easter: { width: 860, height: 976, shape: "aspect-[430/488]", size: "w-[min(66vw,16.8rem,50dvh)]", bubble: 0.225, picture: "/chat/easter-end.webp" },
} as const;

// Root layouts can survive navigation after an offer is stopped. Check the
// public live-only promotions policy once, only when an intro is due.
async function currentHoliday(signal: AbortSignal): Promise<Holiday | null> {
  const { data } = await createClient()
    .from("promotions")
    .select("content, ends_at")
    .order("starts_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(1)
    .abortSignal(signal)
    .maybeSingle();
  if (!data?.content || !(Date.parse(data.ends_at) > Date.now() + 8000)) return null;
  const { sign_top, badge, headline } = data.content;
  const { motif } = eventLook(data.content);
  if (motif === "pumpkin") return "halloween";
  // Spring and Easter share a flower motif. Only Easter gets the bunny.
  if (motif === "flower" && [sign_top, badge, headline].some((s) => /\beaster\b/i.test(s ?? ""))) {
    return "easter";
  }
  // Generic "holiday" sales also use the ornament motif. Keep those on the car.
  if (motif === "ornament" && [sign_top, badge, headline].some((s) => /christmas|xmas/i.test(s ?? ""))) {
    return "christmas";
  }
  return null;
}

export default function AxelIntro({ onOpen, onActive, hasChat }: { hasChat: boolean; onOpen: () => void; onActive?: (on: boolean) => void }) {
  const path = usePathname() ?? "";
  const surface = useRef<HTMLCanvasElement>(null);
  const player = useRef<HTMLVideoElement>(null);
  const [holiday, setHoliday] = useState<Holiday | null>(null);
  const [show, setShow] = useState(false);
  const [detail, setDetail] = useState(1); // phones draw the holiday scenes with fewer pixels, to save memory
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
    return drawGenie(still, gear, done, STAGE[holiday ?? "axel"]);
  }, [leaving, show, holiday]);

  // Load the last picture early, so it is ready when the intro ends
  useEffect(() => {
    if (show) new Image().src = STAGE[holiday ?? "axel"].picture;
  }, [show, holiday]);

  useEffect(() => {
    setLeaving(false);
    setShow(false);
    setReady(false);
    if (!shouldPlay(path, hasChat)) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduced.matches) return;
    const controller = new AbortController();
    let active = true;
    const selection = currentHoliday(controller.signal).catch(() => null);
    const deadline = window.setTimeout(() => controller.abort(), 5000);
    const cancel = () => {
      active = false;
      controller.abort();
      setShow(false);
    };
    reduced.addEventListener("change", cancel);
    const timer = window.setTimeout(async () => {
      const kind = await selection;
      window.clearTimeout(deadline);
      if (active && !reduced.matches) {
        setHoliday(kind);
        setDetail(kind && window.innerWidth < 640 ? 0.75 : 1);
        setShow(true);
      }
    }, 650);
    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(deadline);
      window.clearTimeout(timer);
      reduced.removeEventListener("change", cancel);
    };
  }, [path, hasChat]);

  useEffect(() => {
    const canvas = surface.current;
    if (!show || !holiday || !canvas) return;
    let active = true;
    let frame = 0;
    const fallback = () => {
      if (active) setHoliday(null);
    };
    const timeout = window.setTimeout(fallback, 9000);
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShow(false);
    };
    document.addEventListener("keydown", escape);
    async function play(kind: Holiday, target: HTMLCanvasElement) {
      const { loadScene } = await import("./holidayScene");
      if (!active) return;
      const paint = await loadScene(kind, target);
      if (!active) return;
      window.clearTimeout(timeout);
      const start = performance.now();
      const tick = (now: number) => {
        const seconds = Math.min(5, (now - start) / 1000);
        paint(seconds);
        if (seconds < 5) frame = requestAnimationFrame(tick);
        else setLeaving(true);
      };
      tick(start);
      setReady(true);
      markPlayed();
    }
    void play(holiday, canvas).catch(fallback);
    return () => {
      active = false;
      window.clearTimeout(timeout);
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", escape);
    };
  }, [show, holiday]);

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
  }, [show, holiday]);

  if (!show || path !== "/") return null;
  const stage = STAGE[holiday ?? "axel"];
  return (
    <div
      style={{ opacity: ready ? 1 : 0 }}
      className={`fixed bottom-[calc(max(1rem,env(safe-area-inset-bottom))+3.5rem)] right-2 z-50 ${stage.size} motion-reduce:hidden sm:bottom-[calc(max(1.25rem,env(safe-area-inset-bottom))+3.5rem)] sm:right-3 ${leaving || !ready ? "pointer-events-none" : "cm-axel-arrive"}`}
    >
      <button disabled={leaving || !ready} type="button" onClick={onOpen} aria-label="Hi! I'm Axel 👋 How can I help you today? Open chat"
        className="block w-full rounded-3xl focus-visible:outline-brand">
        {!holiday && (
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
        )}
        <canvas
          ref={surface}
          width={stage.width * detail}
          height={stage.height * detail}
          aria-hidden="true"
          className={`block w-full ${holiday ? "" : "drop-shadow-lg"} ${stage.shape}`}
        />
      </button>
    </div>
  );
}
