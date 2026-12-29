// The final frame has a transparent gap between the greeting and the antennae.
export function drawGenie(video: HTMLVideoElement, gear: HTMLElement, done: () => void) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const still = document.createElement("canvas");
  const capture = still.getContext("2d");
  if (!ctx || !capture || !video.videoWidth || !video.ended) {
    done();
    return;
  }
  still.width = video.videoWidth;
  still.height = video.videoHeight;
  capture.drawImage(video, 0, 0);

  const rect = video.getBoundingClientRect();
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const pad = 48;
  const left = rect.left - pad;
  const top = rect.top - 12;
  const w = rect.width;
  const h = rect.height;
  const width = w + pad * 2;
  const height = h + 110;
  canvas.width = Math.ceil(width * ratio);
  canvas.height = Math.ceil(height * ratio);
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, {
    position: "fixed", pointerEvents: "none", zIndex: "51",
    left: left + "px", top: top + "px", width: width + "px", height: height + "px",
    filter: "drop-shadow(0 6px 6px rgb(0 0 0 / 0.14))",
  });
  ctx.scale(ratio, ratio);
  document.body.append(canvas);
  video.style.visibility = "hidden";

  const split = Math.round(still.height * 0.275);
  const ease = (v: number) => {
    const x = Math.max(0, Math.min(1, v));
    return x * x * (3 - 2 * x);
  };
  const start = performance.now();
  let frame = 0;
  let pulse: Animation | undefined;
  const paint = (now: number) => {
    const time = Math.max(0, (now - start) / 940);
    if (time >= 1) return done();
    const target = gear.getBoundingClientRect();
    const tx = target.left + target.width / 2 - left;
    const ty = target.top + target.height / 2 - top;
    ctx.clearRect(0, 0, width, height);
    const fade = ease(time / 0.23);
    ctx.globalAlpha = 1 - fade;
    ctx.drawImage(still, 0, 0, still.width, split, pad, 12 - 9 * fade, w, h * split / still.height);
    ctx.globalAlpha = 1;

    // Pull the feet first. Shared pixel boundaries prevent seams between strips.
    let last = 0;
    for (let row = split; row <= still.height; row++) {
      const y = row / still.height;
      const depth = Math.max(0, Math.min(1, (y - 0.3) / 0.63));
      const p = ease((time - 0.34 * (1 - depth)) / 0.66);
      const bottom = Math.round(((12 + y * h) * (1 - p) + ty * p) * ratio) / ratio;
      const size = w * (1 - p) ** 1.35;
      if (row > split && bottom > last && size > 0.4) {
        const cx = (pad + w / 2) * (1 - p) + tx * p - w * 0.14 * Math.sin(Math.PI * p);
        ctx.drawImage(still, 0, row - 1, still.width, 1, cx - size / 2, last, size, bottom - last);
      }
      last = bottom;
    }
    if (!pulse && time >= 0.68 && gear.animate) {
      pulse = gear.animate([
        { transform: "scale(1) rotate(0deg)" },
        { transform: "scale(1.17) rotate(-20deg)", offset: 0.64 },
        { transform: "scale(1) rotate(0deg)" },
      ], { duration: 310, easing: "ease-in-out" });
    }
    frame = requestAnimationFrame(paint);
  }
  paint(start);
  return () => {
    cancelAnimationFrame(frame);
    pulse?.cancel();
    canvas.remove();
    video.style.visibility = "";
  };
}
