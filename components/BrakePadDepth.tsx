"use client";

import { useEffect, useRef, type RefObject } from "react";

// Frame numbers at 30 fps. Stay inside the clean shots, clear of both dissolves.
// Each sample is [frame, centre x, centre y, width, height] in % of the source.
// Portrait edits have their own camera move and crop.
const shots = [
  {
    image: "/hero/pad.webp", start: 252, peak: 313, end: 366,
    wide: [[252,48,52,39,56],[270,47,52,56,54],[285,48,51,71,54],
      [300,49,49.5,79,54],[330,50.5,49,88,58],[366,51,48,108,73]],
    phone: [[252,47,51,59,27],[270,46,51,77,23],[285,47,50,87,21],
      [300,48.5,50,91,19.5],[330,50,50,92,19],[366,50,50,105,24]],
  },
  {
    image: "/hero/shoe.webp", start: 123, peak: 149, end: 174,
    wide: [[123,54,54,54,44],[148,52,53,62,49],[174,50,52,68,55]],
    phone: [[123,50,54,170,43],[148,48,52,194,49],[174,47,51,212,54]],
  },
];

function smooth(t: number) {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

export function BrakePadDepth({ videos, phone }: {
  videos: RefObject<(HTMLVideoElement | null)[]>;
  phone: boolean;
}) {
  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = stage.current;
    if (!host) return;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let width = host.clientWidth;
    let height = host.clientHeight;
    const cleanup = shots.map((shot, index) => {
      const video = videos.current[index];
      const layer = host.children[index] as HTMLElement;
      const shade = layer.firstElementChild as HTMLElement;
      const cutout = layer.lastElementChild as HTMLElement;
      const pad = cutout.firstElementChild as HTMLElement;
      if (!video) return;
      const track = phone ? shot.phone : shot.wide;
      let raf = 0;
      let visible = false;
      layer.style.opacity = "0";
      const render = () => {
        const frame = video.currentTime * 30;
        if (motion.matches || frame <= shot.start || frame >= shot.end || video.ended) {
          if (visible) layer.style.opacity = "0";
          visible = false;
          return;
        }
        visible = true;
        const depth = smooth(frame < shot.peak
          ? (frame - shot.start) / (shot.peak - shot.start)
          : (shot.end - frame) / (shot.end - shot.peak));
        let i = 1;
        while (i < track.length - 1 && frame > track[i][0]) i++;
        const a = track[i - 1], b = track[i];
        const t = (frame - a[0]) / (b[0] - a[0]);
        const at = (n: number) => (a[n] + (b[n] - a[n]) * t) / 100;
        // Match the underlying object-cover video including its scale-105.
        const aspect = phone ? 9 / 16 : 16 / 9;
        const vw = Math.max(width, height * aspect) * 1.05;
        const vh = vw / aspect;
        const mix = (from: number, to: number) => from + (to - from) * depth;
        const scale = phone ? 1.09 : 1.29;
        const peakWidth = phone ? (index ? 1.94 : 0.91) : (index ? 0.62 : 0.83);
        const pw = vw * mix(at(3), peakWidth * scale);
        const ph = vh * mix(at(4), (index ? 0.49 : phone ? 0.2 : 0.56) * scale);
        const x = mix((at(1) - 0.5) * vw, width * (phone ? 0.09 : 0.24));
        const y = mix((at(2) - 0.5) * vh, (ph - height) / 2 - (phone ? 5 : 14));
        const tilt = depth * (phone ? 3 : 8);
        pad.style.transform = `translate3d(${x}px,${y}px,0) perspective(${Math.max(width, 900) * 1.6}px) rotateY(${tilt}deg) rotateX(${-tilt * 0.65}deg) rotateZ(${-tilt * 0.32}deg) scale(${pw / width},${ph / height})`;
        // Suppress the original badge before the two silhouettes diverge.
        layer.style.opacity = "1";
        shade.style.opacity = String(smooth(depth / 0.34));
        cutout.style.opacity = String(smooth(depth / 0.82));
      };
      // Only run at display cadence while the part is in view. A timeupdate
      // wakes the loop before the shot, and seeking updates even paused clips.
      const sync = () => {
        cancelAnimationFrame(raf);
        render();
        const f = video.currentTime * 30;
        if (!motion.matches && !video.paused && !video.ended &&
            f >= shot.start - 15 && f < shot.end) raf = requestAnimationFrame(sync);
      };
      const events = ["timeupdate", "playing", "pause", "seeked", "ended", "emptied"];
      events.forEach(name => video.addEventListener(name, sync));
      motion.addEventListener("change", sync);
      sync();
      return { render, stop() {
        cancelAnimationFrame(raf);
        events.forEach(name => video.removeEventListener(name, sync));
        motion.removeEventListener("change", sync);
      }};
    });
    const observer = new ResizeObserver(() => {
      width = host.clientWidth;
      height = host.clientHeight;
      cleanup.forEach(item => item?.render());
    });
    observer.observe(host);
    return () => {
      observer.disconnect();
      cleanup.forEach(item => item?.stop());
    };
  }, [phone, videos]);

  return (
    <div ref={stage} aria-hidden="true" className="absolute inset-x-0 bottom-0 -z-[5] motion-reduce:hidden"
      style={{ top: 0, clipPath: "inset(-16px 0 0)", pointerEvents: "none" }}>
      {shots.map(shot => (
        <div key={shot.image} className="absolute inset-0" style={{ opacity: 0 }}>
          <div className="absolute inset-0" style={{
            background: "radial-gradient(ellipse 58% 32% at 50% 50%, #080809 36%, transparent 96%)",
          }} />
          <div className="absolute inset-x-0 bottom-0 overflow-hidden" style={{
            top: -16,
            maskImage: phone
              ? "linear-gradient(#0009, #0003 9%, #0001 15%, #0004 24%)"
              : "linear-gradient(90deg, #0001 0%, #0001 47%, #0003 55%, #000 67%)",
          }}>
            <div className="absolute inset-x-0 bottom-0" style={{
              top: 16,
              background: `url(${shot.image}) center / 100% 100% no-repeat`,
              filter: phone ? "brightness(1.15) drop-shadow(0 8px 10px #0009)"
                : "brightness(1.5) drop-shadow(0 18px 18px #000d) drop-shadow(0 0 14px #e21b3066)",
            }} />
          </div>
        </div>
      ))}
    </div>
  );
}
