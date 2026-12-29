// Project the live panel onto a narrowing trapezoid. The lower edge moves
// toward the gear ahead of the header, keeping the conversation continuous.
export function foldChat(panel: HTMLElement, gear: HTMLElement) {
  const { left, top, width: w, height: h } = panel.getBoundingClientRect();
  const target = gear.getBoundingClientRect();
  const x = target.left + target.width / 2 - left;
  const y = target.top + target.height / 2 - top;
  const ease = (t: number) => {
    const u = Math.min(1, Math.max(0, t));
    return u * u * (3 - 2 * u);
  };
  const frames = Array.from({ length: 41 }, (_, i) => {
    const t = i / 40;
    const upper = ease((t - 0.11) / 0.89);
    const lower = ease(t / 0.72);
    const scale = 1 - 0.98 * upper;
    const base = 1 - 0.98 * lower;
    const q = scale / base;
    const dx = x * upper;
    const dy = y * upper;
    const bx = x * lower;
    const by = h + (y - h) * lower;
    // Perspective divides the bottom coordinates by q after transformation.
    const matrix = [
      scale, 0, 0, 0,
      (bx * q - dx) / h, (by * q - dy) / h, 0, (q - 1) / h,
      0, 0, 1, 0,
      dx, dy, 0, 1,
    ];
    return {
      transform: "matrix3d(" + matrix.join(",") + ")",
      opacity: 1 - ease((t - 0.76) / 0.24),
    };
  });
  panel.style.transformOrigin = "0 0";
  return panel.animate(frames, { id: "axel-fold", duration: 640, fill: "forwards" });
}
