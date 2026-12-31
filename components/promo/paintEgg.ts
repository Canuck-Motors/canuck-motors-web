// A painted Easter egg, about 44 x 54 around 0,0. Used by the falling eggs and by the bunny's intro.
const DESIGNS = [["#ff8fb1", "#fff3a8", "zigzag"], ["#8ec5ff", "#ffffff", "dots"], ["#ffd45e", "#ff7a59", "stripes"], ["#b79bff", "#fff3a8", "zigzag"], ["#7fdca4", "#ffffff", "stripes"]] as const;
export const EGGS = DESIGNS.length;

export function paintEgg(c: CanvasRenderingContext2D, design: number) {
  const [shell, paint, pattern] = DESIGNS[design % EGGS];
  const egg = new Path2D("M0-27C-15-27-22-4-22 6-22 19-12 27 0 27S22 19 22 6C22-4 15-27 0-27Z");
  c.save();
  c.fillStyle = shell;
  c.fill(egg);
  c.clip(egg);
  c.strokeStyle = c.fillStyle = paint;
  c.lineWidth = 4.5;
  if (pattern === "zigzag") c.stroke(new Path2D("M-24 0-16-8-8 0 0-8 8 0 16-8 24 0M-24 12-16 4-8 12 0 4 8 12 16 4 24 12"));
  else if (pattern === "stripes") c.stroke(new Path2D("M-24-9Q0-3 24-9M-24 3Q0 9 24 3M-24 15Q0 21 24 15"));
  else for (const [x, y] of [[-10, -8], [5, -14], [12, -1], [-2, 3], [-14, 9], [9, 13], [-3, 18]]) { c.beginPath(); c.arc(x, y, 3.6, 0, 7); c.fill(); }
  const shine = c.createRadialGradient(-9, -13, 1, 0, 0, 32);
  shine.addColorStop(0, "rgba(255,255,255,.75)");
  shine.addColorStop(0.35, "rgba(255,255,255,0)");
  shine.addColorStop(1, "rgba(60,20,70,.35)");
  c.fillStyle = shine;
  c.fillRect(-32, -32, 64, 64);
  c.restore();
}
