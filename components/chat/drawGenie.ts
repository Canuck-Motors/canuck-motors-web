export type Genie = { picture: string; bubble: number }; // the finished drawing, and how much of its height the greeting takes

const STRIPS = 30;
const LENGTH = 940;

// The finished drawing pours into Axel's gear, feet first.
// It is a ready-made picture cut into strips that are only moved and squeezed with CSS transforms.
// Do not go back to slicing a canvas here: iPhones lock up for several seconds on that.
export function drawGenie(still: HTMLCanvasElement, gear: HTMLElement, done: () => void, { picture, bubble }: Genie) {
  const rect = still.getBoundingClientRect();
  const w = rect.width;
  const h = rect.height;
  const box = document.createElement("div");
  box.setAttribute("aria-hidden", "true");
  box.dataset.genie = "";
  Object.assign(box.style, { position: "fixed", pointerEvents: "none", zIndex: "51", left: rect.left + "px", top: rect.top + "px", width: w + "px", height: h + "px" });

  const start0 = bubble * h;
  const tall = (h - start0) / STRIPS;
  const strips = Array.from({ length: STRIPS }, (_, i) => {
    const strip = document.createElement("div");
    const y = start0 + i * tall;
    Object.assign(strip.style, {
      position: "absolute", left: "0", top: "0", width: w + "px", height: tall + 0.3 + "px", // a little overlap hides the joins
      backgroundImage: `url("${picture}")`, backgroundSize: `${w}px ${h}px`, backgroundPosition: `0 ${-y}px`, backgroundRepeat: "no-repeat",
      transformOrigin: "0 0", transform: `translate(0px, ${y}px)`, willChange: "transform",
    });
    box.append(strip);
    return strip;
  });

  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  const ease = (v: number) => { const x = clamp(v); return x * x * (3 - 2 * x); };
  let start = 0;
  let frame = 0;
  let pulse: Animation | undefined;

  const paint = (now: number) => {
    if (!start) start = now;
    const time = (now - start) / LENGTH;
    if (time >= 1) return done();
    const target = gear.getBoundingClientRect();
    const tx = target.left + target.width / 2 - rect.left;
    const ty = target.top + target.height / 2 - rect.top;
    // Only the greeting is left on the original canvas; it floats up and fades
    const fade = ease(time / 0.23);
    still.style.opacity = String(1 - fade);
    still.style.transform = `translateY(${-9 * fade}px)`;

    // Where one level of the drawing is now: the lower it is, the earlier it leaves
    const level = (row: number) => {
      const y = row / h;
      const p = ease((time - 0.34 * (1 - clamp((y - 0.3) / 0.63))) / 0.66);
      const size = Math.max(0.01, (1 - p) ** 1.35);
      const middle = (w / 2) * (1 - p) + tx * p - w * 0.14 * Math.sin(Math.PI * p);
      return { size, x: middle - (size * w) / 2, y: row * (1 - p) + ty * p };
    };
    let a = level(start0);
    strips.forEach((strip, i) => {
      const b = level(start0 + (i + 1) * tall);
      const q = a.size / b.size;
      // Fits the strip exactly between its upper and lower edge, so neighbours always meet
      strip.style.transform = `matrix3d(${[
        a.size, 0, 0, 0,
        (b.x * q - a.x) / tall, (b.y * q - a.y) / tall, 0, (q - 1) / tall,
        0, 0, 1, 0,
        a.x, a.y, 0, 1,
      ].map((v) => v.toFixed(6)).join(",")})`;
      strip.style.opacity = b.size < 0.02 && a.size < 0.02 ? "0" : "1";
      a = b;
    });
    if (!pulse && time >= 0.68 && gear.animate) {
      pulse = gear.animate([
        { transform: "scale(1) rotate(0deg)" },
        { transform: "scale(1.17) rotate(-20deg)", offset: 0.64 },
        { transform: "scale(1) rotate(0deg)" },
      ], { duration: 310, easing: "ease-in-out" });
    }
    frame = requestAnimationFrame(paint);
  };

  let active = true;
  const image = new Image();
  const begin = () => {
    if (!active || frame) return;
    document.body.append(box);
    still.style.clipPath = `inset(0 0 ${(1 - bubble) * 100}% 0)`;
    frame = requestAnimationFrame(paint);
  };
  image.onload = begin;
  image.onerror = () => { if (active) done(); };
  image.src = picture; // already loaded while the intro was playing
  if (image.complete && image.naturalWidth) begin();
  const late = window.setTimeout(() => { if (active && !frame) done(); }, 1500);

  return () => {
    active = false;
    window.clearTimeout(late);
    cancelAnimationFrame(frame);
    pulse?.cancel();
    box.remove();
    still.style.clipPath = still.style.opacity = still.style.transform = "";
  };
}
