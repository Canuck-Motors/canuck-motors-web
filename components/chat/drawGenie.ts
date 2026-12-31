// The final frame has a transparent gap between the greeting and the antennae.
// `bubble` is how much of the height the greeting takes.
export function drawGenie(still: HTMLCanvasElement, gear: HTMLElement, done: () => void, bubble = 0.275) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return done();

  const rect = still.getBoundingClientRect();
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
  });
  ctx.scale(ratio, ratio);
  document.body.append(canvas);

  // Work from one small copy and at most about 150 strips a frame. Slicing the full-size drawing
  // row by row (over 1,000 a frame for Santa) made iPhones run out of memory and reload the page.
  const shot = document.createElement("canvas");
  shot.width = Math.min(still.width, Math.round(w * ratio));
  shot.height = Math.round((shot.width * still.height) / still.width);
  shot.getContext("2d")?.drawImage(still, 0, 0, shot.width, shot.height);
  still.style.visibility = "hidden";
  const step = Math.max(1, Math.ceil(shot.height / 190));
  const split = Math.round(shot.height * bubble);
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
    if (fade < 1) {
      ctx.globalAlpha = 1 - fade;
      ctx.drawImage(shot, 0, 0, shot.width, split, pad, 12 - 9 * fade, w, h * split / shot.height);
      ctx.globalAlpha = 1;
    }

    // Pull the feet first. Shared pixel boundaries prevent seams between strips.
    let last = 0;
    let from = split;
    for (let row = split; ; row = Math.min(shot.height, row + step)) {
      const y = row / shot.height;
      const depth = Math.max(0, Math.min(1, (y - 0.3) / 0.63));
      const p = ease((time - 0.34 * (1 - depth)) / 0.66);
      const bottom = Math.round(((12 + y * h) * (1 - p) + ty * p) * ratio) / ratio;
      const size = w * (1 - p) ** 1.35;
      if (row > split && bottom > last && size > 0.4) {
        const cx = (pad + w / 2) * (1 - p) + tx * p - w * 0.14 * Math.sin(Math.PI * p);
        ctx.drawImage(shot, 0, from, shot.width, row - from, cx - size / 2, last, size, bottom - last);
      }
      last = bottom;
      from = row;
      if (row >= shot.height) break;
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
    canvas.width = canvas.height = shot.width = shot.height = 0; // Safari keeps the memory otherwise
    still.style.visibility = "";
  };
}
